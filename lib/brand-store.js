'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { summarizeAssessments } = require('./score-summary');
const { portraitFile } = require('./mock-image');

// 운영 서비스의 brand_profiles·assessments 테이블 자리를 data/brands/*.json 이 대신한다.
// 파일 하나 = 브랜드 하나(페르소나, 수집 콘텐츠와 축별 점수, 인테이크 기록).
const BRANDS_DIR = path.join(__dirname, '..', 'data', 'brands');
const RESPONSES_DIR = path.join(__dirname, '..', 'data', 'ai-responses');

function loadBrands(dir = BRANDS_DIR) {
  return fs.readdirSync(dir)
    .filter(file => file.endsWith('.json'))
    .map(file => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))
    .sort((a, b) => a.order - b.order);
}

function brandCard(brand) {
  const summary = summarizeAssessments(brand.assessments);
  return {
    id: brand.id,
    name: brand.name,
    industry: brand.industry,
    tagline: brand.tagline,
    channels: brand.persona.channels,
    assessments: brand.assessments.length,
    intake: brand.intake?.type ?? null,
    overall: summary.overall,
    portrait: portraitUrl(brand.id),
  };
}

function portraitUrl(id) {
  const file = portraitFile(id);
  return file ? `/images/portraits/${file}` : null;
}

// 상세 화면의 "비주얼 아이덴티티"는 리포트용 AI 응답의 visual·palette 를 그대로 보여 준다.
function visualOf(id) {
  const file = path.join(RESPONSES_DIR, `${id}.json`);
  if (!fs.existsSync(file)) return null;
  const { visual, palette } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return visual ? { description: visual.portrait_description, moodKeywords: visual.mood_keywords, palette } : null;
}

function brandDetail(brand) {
  const summary = summarizeAssessments(brand.assessments);
  return {
    ...brandCard(brand),
    website: brand.website,
    persona: brand.persona,
    intake: brand.intake,
    visual: visualOf(brand.id),
    axes: summary.axes,
    assessments: summary.rows.map(({ result, ...row }) => ({ ...row, total: result.score })),
  };
}

module.exports = { loadBrands, brandCard, brandDetail };
