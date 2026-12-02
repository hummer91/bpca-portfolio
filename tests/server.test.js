'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpca-portfolio-'));
process.env.REPORT_OUTPUT_DIR = outputDir;
process.env.MOCK_AI_DELAY_MS = '0';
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
    assert.match(report.headers.get('content-security-policy'), /connect-src 'none'/);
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
