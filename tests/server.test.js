'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpca-portfolio-'));
process.env.REPORT_OUTPUT_DIR = outputDir;
process.env.MOCK_AI_DELAY_MS = '0';
process.env.MAX_CONCURRENT_REPORTS = '2';
const app = require('../server');

async function withServer(t) {
  const info = console.info;
  console.info = () => {};
  const server = app.listen(0);
  t.after(() => { console.info = info; server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}
test.after(() => fs.rmSync(outputDir, { recursive: true, force: true }));

test('브랜드 목록과 상세를 내려준다', async t => {
  const base = await withServer(t);
  const list = await (await fetch(`${base}/api/brands`)).json();
  assert.equal(list.length, 5);
  assert.ok(list.every(b => Number.isFinite(b.overall) && b.intake && b.portrait));

  const detail = await (await fetch(`${base}/api/brands/monoleaf`)).json();
  assert.equal(detail.name, '모노리프 티하우스');
  assert.equal(detail.intake.type, 'chat');
  assert.ok(detail.assessments.every(a => Number.isFinite(a.total)));
  assert.equal(detail.visual.palette.length, 4);
  assert.ok(detail.visual.description && detail.visual.moodKeywords.length >= 3);

  const page = await fetch(`${base}/brands/monoleaf`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /brand\.js/);
  assert.equal((await fetch(`${base}/brands/nope`)).status, 404);
});

test('모든 브랜드의 리포트를 SSE 로 생성하고 CSP 와 함께 내려준다', async t => {
  const base = await withServer(t);
  const list = await (await fetch(`${base}/api/brands`)).json();
  for (const brand of list) {
    const res = await fetch(`${base}/api/brands/${brand.id}/generate-report`, { method: 'POST', headers: { Accept: 'text/event-stream' } });
    assert.equal(res.headers.get('content-type'), 'text/event-stream');
    const events = (await res.text()).split('\n\n').filter(Boolean).map(chunk => JSON.parse(chunk.replace(/^data: /, '')));
    assert.deepEqual(events.map(e => e.step ?? e.type), ['load', 'ai', 'image', 'render', 'done'], brand.id);

    const report = await fetch(base + events.at(-1).url);
    assert.equal(report.status, 200);
    const csp = report.headers.get('content-security-policy');
    assert.match(csp, /connect-src 'none'/);
    assert.match(csp, /script-src 'self';/);
    assert.ok(!/script-src[^;]*unsafe-inline/.test(csp) && !/cdn\./.test(csp), csp);
    assert.equal(report.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(report.headers.get('x-powered-by'), null);
    const html = await report.text();
    assert.ok(html.includes(brand.name));
    const src = html.match(/<img src="([^"]+)"/)?.[1];
    assert.equal(src, brand.portrait, brand.id);
    const image = await fetch(base + src);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/webp');
  }
});

test('없는 브랜드와 경로 조작은 404', async t => {
  const base = await withServer(t);
  assert.equal((await fetch(`${base}/api/brands/nope/generate-report`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${base}/api/brands/nope`)).status, 404);
  assert.equal((await fetch(`${base}/reports/..%2F..%2Fpackage.json`)).status, 404);
});

test('서버 시작 때 예전 버전 리포트만 다시 만든다', async () => {
  const stale = path.join(outputDir, 'hwalja', 'report.html');
  fs.mkdirSync(path.dirname(stale), { recursive: true });
  fs.writeFileSync(stale, '<html><body>예전 렌더러가 만든 리포트 — 컬러 팔레트만 있음</body></html>');

  const refreshed = await app.locals.refreshStaleReports();
  assert.ok(refreshed.includes('hwalja'));
  const html = fs.readFileSync(stale, 'utf8');
  assert.match(html, /<meta name="report-version" content="[0-9a-f]{16}">/);
  assert.match(html, /<img src="\/images\/portraits\/hwalja\.webp"/);

  assert.deepEqual(await app.locals.refreshStaleReports(), []);
});

// ── AI 게이트웨이: 가짜 게이트웨이 서버로 데모 차단·응답 검증·동시 생성 한도를 재현한다 ──
const http = require('node:http');
const sampleJson = fs.readFileSync(path.join(__dirname, '..', 'data', 'ai-responses', 'monoleaf.json'), 'utf8');

async function fakeGateway(t, handler) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => { calls.push(req.url); handler(req, res, body); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const saved = { ...process.env };
  process.env.BPCA_AI_GATEWAY_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.BPCA_AI_GATEWAY_TOKEN = 'test-token';
  t.after(() => {
    for (const key of ['BPCA_AI_GATEWAY_URL', 'BPCA_AI_GATEWAY_TOKEN', 'DEMO_ALLOW_GATEWAY']) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
    server.closeAllConnections();
    server.close();
  });
  return calls;
}
const json = (res, data) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };

async function generate(base, id) {
  const res = await fetch(`${base}/api/brands/${id}/generate-report`, { method: 'POST', headers: { Accept: 'text/event-stream' } });
  if (res.status !== 200) return { status: res.status };
  const events = (await res.text()).split('\n\n').filter(Boolean).map(chunk => JSON.parse(chunk.replace(/^data: /, '')));
  return { status: 200, last: events.at(-1), html: fs.readFileSync(path.join(outputDir, id, 'report.html'), 'utf8') };
}

test('공개 데모는 게이트웨이 설정이 있어도 DEMO_ALLOW_GATEWAY 없이는 부르지 않는다', async t => {
  const base = await withServer(t);
  const calls = await fakeGateway(t, (req, res) => json(res, { text: sampleJson, agent: 'x', model: 'm', candidate: 'c' }));
  const result = await generate(base, 'saebyeok');
  assert.equal(result.last.type, 'done');
  assert.deepEqual(calls, []);
  assert.match(result.html, /AI 경로: local/);
});

test('게이트웨이가 200 과 깨진 본문을 주면 로컬로 내려가 리포트를 완성한다', async t => {
  const base = await withServer(t);
  const calls = await fakeGateway(t, (req, res) => json(res, { text: '죄송합니다, 지금은 답할 수 없어요.', agent: 'x', model: 'broken-model', candidate: 'c' }));
  process.env.DEMO_ALLOW_GATEWAY = '1';
  const result = await generate(base, 'hwalja');
  assert.equal(result.last.type, 'done');
  assert.deepEqual(calls, ['/v1/generate']);
  assert.match(result.html, /AI 경로: local/);
  assert.ok(!result.html.includes('broken-model'));
});

test('게이트웨이가 리포트 형식으로 답하면 그 결과와 모델 이름을 쓴다', async t => {
  const base = await withServer(t);
  await fakeGateway(t, (req, res) => json(res, { text: '```json\n' + sampleJson + '\n```', agent: 'claude', model: 'gateway-model', candidate: 'c', source: 'routed' }));
  process.env.DEMO_ALLOW_GATEWAY = '1';
  const result = await generate(base, 'kkoribyeol');
  assert.equal(result.last.type, 'done');
  assert.match(result.html, /AI 경로: gateway \/ gateway-model/);
});

test('동시 생성이 한도를 넘으면 429 로 거절하고, 끝나면 다시 받는다', async t => {
  const base = await withServer(t);
  const held = [];
  const valid = res => json(res, { text: '```json\n' + sampleJson + '\n```', agent: 'a', model: 'm', candidate: 'c' });
  let hold = true; // 처음 두 건은 게이트웨이에서 붙잡아 두고, 풀어 준 뒤에는 바로 답한다
  await fakeGateway(t, (req, res) => (hold ? held.push(res) : valid(res)));
  process.env.DEMO_ALLOW_GATEWAY = '1';
  const first = generate(base, 'monoleaf');
  const second = generate(base, 'oreumak');
  while (held.length < 2) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal((await generate(base, 'hwalja')).status, 429);
  hold = false;
  held.forEach(valid);
  assert.equal((await first).last.type, 'done');
  assert.equal((await second).last.type, 'done');
  assert.equal((await generate(base, 'hwalja')).status, 200);
});
