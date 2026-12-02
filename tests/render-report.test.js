'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderReport } = require('../lib/render-report');
const { summarizeAssessments } = require('../lib/score-summary');

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'ai-responses', 'monoleaf.json'), 'utf8'));
const summary = summarizeAssessments([{ channel: 'blog', title: '글', tone_score: 80, message_score: 80, format_score: 80 }]);

test('7개 섹션과 PDF 버튼을 그린다', () => {
  const html = renderReport({ brand: { name: '테스트', industry: '카페' }, content: sample, summary });
  for (const heading of ['브랜드 정의', '페르소나 6요소', '아키타입 매칭', '브랜드 선언문', '비주얼 아이덴티티', '일관성 진단', '전략 제언']) {
    assert.ok(html.includes(`<h2>${heading}</h2>`), heading);
  }
  assert.match(html, /class="pdf-export-btn"/);
  assert.match(html, /class="demo-notice"[^>]*>가상의 브랜드/);
  assert.match(html, /@media print/);
});

test('AI 가 쓴 글과 브랜드명을 이스케이프한다', () => {
  const content = structuredClone(sample);
  content.brand_definition.one_liner = '<img src=x onerror=alert(1)>';
  content.persona[0].summary = '"><script>alert(1)</script>';
  const html = renderReport({ brand: { name: '<script>x</script>', industry: '' }, content, summary });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('색상 값이 hex 가 아니면 CSS 에 넣지 않는다', () => {
  const content = structuredClone(sample);
  content.palette[0].hex = 'red; background: url(https://evil.example)';
  const html = renderReport({ brand: { name: 'b', industry: '' }, content, summary });
  assert.ok(!html.includes('evil.example'));
  assert.match(html, /--accent: #2F4F3A;/);
});

test('포트레이트가 있으면 이미지와 설명·무드 키워드를 함께 그리고, 경로는 이스케이프한다', () => {
  const html = renderReport({ brand: { name: '테스트', industry: '' }, content: sample, summary, portraitSrc: '/images/portraits/a.webp" onerror="x' });
  assert.match(html, /<img src="\/images\/portraits\/a\.webp&quot; onerror=&quot;x"/);
  assert.ok(html.includes('AI로 생성한 가상의 인물 일러스트'));
  assert.ok(html.includes(sample.visual.portrait_description));
  for (const word of sample.visual.mood_keywords) assert.ok(html.includes(`<span class="mood">${word}</span>`));
});

test('포트레이트가 없으면 이미지 없이 설명과 팔레트만 그린다', () => {
  const html = renderReport({ brand: { name: '테스트', industry: '' }, content: sample, summary });
  assert.ok(!html.includes('<img'));
  assert.match(html, /class="visual no-portrait"/);
  assert.match(html, /class="palette"/);
});
