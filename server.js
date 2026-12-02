'use strict';

// 데모 서버: 브랜드 목록 → 브랜드 상세(페르소나·인테이크 기록·수집 콘텐츠) → 리포트 생성(SSE 진행 표시)
// → CSP 가 걸린 리포트 열람. 운영 서버는 SQLite·인증·작업 큐를 쓰지만, 공개본은 data/ 의 가상 데이터와
// 가짜 AI 로 같은 흐름만 보여 준다.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const express = require('express');

const { wrapInvoke } = require('./lib/ai-gateway');
const { captureScoring } = require('./lib/report-scoring');
const { parseFencedOrObject } = require('./lib/headless-json');
const { loadPrompt, buildPrompt } = require('./lib/prompt-loader');
const { createReportSSE } = require('./lib/report-sse');
const { sendHtmlFile } = require('./lib/report-html-policy');
const { summarizeAssessments } = require('./lib/score-summary');
const { renderReport } = require('./lib/render-report');
const { loadBrands, brandCard, brandDetail } = require('./lib/brand-store');
const { mockInvoke } = require('./lib/mock-ai');
const { mockGeneratePortrait, portraitFile } = require('./lib/mock-image');

const PORT = Number(process.env.PORT) || 3000;
// 리버스 프록시(cloudflared) 뒤에서만 받도록 기본은 로컬 주소에만 연다.
const HOST = process.env.HOST || '127.0.0.1';
const MOCK_AI_DELAY_MS = Number(process.env.MOCK_AI_DELAY_MS ?? 800);
// systemd 가 StateDirectory= 로 준 폴더가 유일한 쓰기 위치다. 로컬 실행에서는 ./output 을 쓴다.
const OUTPUT_DIR = process.env.REPORT_OUTPUT_DIR || process.env.STATE_DIRECTORY || path.join(__dirname, 'output');
const PROMPT_FILE = path.join(__dirname, 'skills', 'report-comprehensive.md');
const PUBLIC_DIR = path.join(__dirname, 'public');

const brands = loadBrands();
const findBrand = id => brands.find(brand => brand.id === id);

// 동시에 돌 수 있는 리포트 생성 수. 공개 데모라 누가 버튼을 연달아 눌러도 서버가 버티게 한다.
const MAX_CONCURRENT_REPORTS = Number(process.env.MAX_CONCURRENT_REPORTS) || 3;
let runningReports = 0;

const REPORT_KEYS = ['brand_definition', 'persona', 'archetype_match', 'manifesto', 'palette', 'consistency', 'strategy'];
function isReportContent(content) {
  return Boolean(content) && typeof content === 'object'
    && REPORT_KEYS.every(key => content[key] != null)
    && Array.isArray(content.persona) && Array.isArray(content.palette);
}

// 게이트웨이(BPCA_AI_GATEWAY_URL/TOKEN)가 모델을 고르고, 응답이 리포트 형식이 아니거나 실패하면 로컬 실행기로 내려간다.
// 공개 데모는 방문자 요청으로 실제 모델 작업이 시작되면 안 되므로, DEMO_ALLOW_GATEWAY=1 을 명시하지 않으면
// 게이트웨이 설정을 보지 않고 항상 로컬(가짜 모델)로 실행한다.
const demoDeps = {
  get env() { return process.env.DEMO_ALLOW_GATEWAY === '1' ? process.env : {}; },
};
const invokeReport = wrapInvoke(
  (prompt, opts) => mockInvoke(prompt, { brandId: opts.brandId, delayMs: opts.delayMs ?? 0 }),
  {
    task: { kind: 'report.comprehensive', description: '종합 페르소나 진단 리포트', output: 'json' },
    validate: text => isReportContent(parseFencedOrObject(text)),
  },
  demoDeps,
);

const app = express();
app.disable('x-powered-by');
app.use(express.static(PUBLIC_DIR));

app.get('/api/brands', (req, res) => {
  res.json(brands.map(brand => ({ ...brandCard(brand), hasReport: reportExists(brand) })));
});

app.get('/api/brands/:id', (req, res) => {
  const brand = findBrand(req.params.id);
  if (!brand) return res.status(404).json({ error: 'brand not found' });
  return res.json({ ...brandDetail(brand), hasReport: reportExists(brand) });
});

app.get('/brands/:id', (req, res) => {
  if (!findBrand(req.params.id)) return res.status(404).send('브랜드를 찾을 수 없어요');
  return res.sendFile(path.join(PUBLIC_DIR, 'brand.html'));
});

app.post('/api/brands/:id/generate-report', async (req, res) => {
  const brand = findBrand(req.params.id);
  if (!brand) return res.status(404).json({ error: 'brand not found' });
  if (runningReports >= MAX_CONCURRENT_REPORTS) return res.status(429).json({ error: 'busy' });

  runningReports++;
  const stream = createReportSSE(req, res);
  try {
    await buildReport(brand, (step, message) => stream.send({ type: 'progress', step, message }), MOCK_AI_DELAY_MS);
    stream.end({ type: 'done', url: `/reports/${encodeURIComponent(brand.id)}` });
  } catch (error) {
    stream.end({ type: 'error', error: error.message });
  } finally {
    runningReports--;
  }
});

// 리포트 한 건 생성: 프롬프트 → AI 본문 → 포트레이트 이미지 → 점수 계산·렌더링 → 저장.
async function buildReport(brand, progress = () => {}, delayMs = 0) {
  const rows = brand.assessments;
  progress('load', `콘텐츠 평가 ${rows.length}건을 불러왔어요`);

  const prompt = buildPrompt(loadPrompt(PROMPT_FILE), {
    BRAND_PROFILE: JSON.stringify(brand.persona, null, 2),
    ASSESSMENTS: JSON.stringify(rows, null, 2),
  });
  progress('ai', 'AI가 리포트 본문을 쓰고 있어요');
  const { text, scored_by } = await captureScoring(onAiMeta => invokeReport(prompt, { onAiMeta, brandId: brand.id, delayMs }));
  const content = parseFencedOrObject(text);
  if (!isReportContent(content)) throw new Error('AI 응답이 리포트 형식이 아니에요');

  progress('image', '브랜드를 사람으로 그린 이미지를 만들고 있어요');
  const portraitSrc = content.visual?.image_prompt
    ? await mockGeneratePortrait({ brandId: brand.id, prompt: content.visual.image_prompt, delayMs })
    : null;

  progress('render', '점수를 계산하고 HTML을 만들고 있어요');
  const html = renderReport({
    brand, content, summary: summarizeAssessments(rows), scoredBy: scored_by, portraitSrc, version: reportVersion(brand),
  });
  fs.mkdirSync(path.join(OUTPUT_DIR, brand.id), { recursive: true });
  fs.writeFileSync(reportPath(brand), html);
}

// 리포트 파일은 쓰기 폴더에 남아서 새 버전을 배포해도 그대로다. 렌더러·데이터·이미지로 만든 버전 표시를
// 리포트에 넣어 두고, 서버가 시작할 때 버전이 다르거나 없는 리포트를 다시 만든다.
const RENDER_SOURCES = ['lib/render-report.js', 'lib/html-output.js', 'lib/score-weights.js', 'lib/score-summary.js']
  .map(file => fs.readFileSync(path.join(__dirname, file)));

function reportVersion(brand) {
  const hash = createHash('sha256');
  for (const source of RENDER_SOURCES) hash.update(source);
  hash.update(JSON.stringify(brand));
  hash.update(fs.readFileSync(path.join(__dirname, 'data', 'ai-responses', `${brand.id}.json`)));
  const portrait = portraitFile(brand.id);
  if (portrait) hash.update(fs.readFileSync(path.join(PUBLIC_DIR, 'images', 'portraits', portrait)));
  return hash.digest('hex').slice(0, 16);
}

function storedVersion(brand) {
  if (!reportExists(brand)) return null;
  const head = fs.readFileSync(reportPath(brand), 'utf8').slice(0, 2048);
  return head.match(/<meta name="report-version" content="([0-9a-f]+)">/)?.[1] ?? null;
}

async function refreshStaleReports() {
  const refreshed = [];
  for (const brand of brands) {
    if (!reportExists(brand) || storedVersion(brand) === reportVersion(brand)) continue;
    await buildReport(brand);
    refreshed.push(brand.id);
  }
  return refreshed;
}
app.locals.refreshStaleReports = refreshStaleReports;

// 파일 경로는 등록된 브랜드 ID 로만 만든다(요청 문자열을 경로에 그대로 쓰지 않는다).
app.get('/reports/:id', (req, res) => {
  const brand = findBrand(req.params.id);
  if (!brand || !reportExists(brand)) return res.status(404).send('리포트가 아직 없어요');
  return sendHtmlFile(res, reportPath(brand));
});

function reportPath(brand) {
  return path.join(OUTPUT_DIR, brand.id, 'report.html');
}

function reportExists(brand) {
  return fs.existsSync(reportPath(brand));
}

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`BPCA demo: http://${HOST}:${PORT}`);
    refreshStaleReports()
      .then(ids => ids.length && console.log(`예전 버전 리포트 다시 생성: ${ids.join(', ')}`))
      .catch(error => console.error(`리포트 갱신 실패: ${error.message}`));
  });
}

module.exports = app;
