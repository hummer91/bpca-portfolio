'use strict';

// 서버 없이 모든 가상 브랜드의 리포트를 examples/reports/<id>.html 로 만든다.
const fs = require('node:fs');
const path = require('node:path');
const { loadBrands } = require('../lib/brand-store');
const { summarizeAssessments } = require('../lib/score-summary');
const { renderReport } = require('../lib/render-report');
const { portraitFile } = require('../lib/mock-image');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'examples', 'reports');
fs.mkdirSync(outDir, { recursive: true });

for (const brand of loadBrands()) {
  const content = JSON.parse(fs.readFileSync(path.join(root, 'data', 'ai-responses', `${brand.id}.json`), 'utf8'));
  const html = renderReport({
    brand,
    content,
    summary: summarizeAssessments(brand.assessments),
    scoredBy: { via: 'sample' },
    generatedAt: new Date('2026-12-01T00:00:00Z'),
    controlsSrc: '../../public/js/report-controls.js',
    portraitSrc: portraitFile(brand.id) ? `../../public/images/portraits/${portraitFile(brand.id)}` : null,
  });
  const out = path.join(outDir, `${brand.id}.html`);
  fs.writeFileSync(out, html);
  console.log(`wrote ${path.relative(root, out)}`);
}
