'use strict';

// 가상 브랜드 데이터 검사: node scripts/check-brand.js <브랜드 id> [...]
// data/brands/<id>.json 과 data/ai-responses/<id>.json 의 형식·값 범위·점수를 확인한다.
const fs = require('node:fs');
const path = require('node:path');
const { summarizeAssessments } = require('../lib/score-summary');
const { grade } = require('../lib/render-report');
const { portraitFile } = require('../lib/mock-image');

const ROOT = path.join(__dirname, '..');
const PERSONA_FIELDS = ['brand_name', 'industry', 'target_customer', 'core_personality', 'values', 'tone_of_voice',
  'relational_archetype', 'human_traits', 'visual_identity', 'key_messages', 'channels'];
const PERSONA_KEYS = ['core_personality', 'values', 'tone_of_voice', 'relational_archetype', 'human_traits', 'visual_identity'];
const ARCHETYPES = ['innocent', 'sage', 'explorer', 'outlaw', 'magician', 'hero', 'lover', 'jester', 'everyman', 'caregiver', 'ruler', 'creator'];
const CHANNELS = ['blog', 'instagram', 'threads', 'facebook', 'website'];

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrastWithWhite = hex => 1.05 / (luminance(hex) + 0.05);

function checkBrand(id) {
  const errors = [];
  const fail = msg => errors.push(msg);
  const str = (v, where) => (typeof v === 'string' && v.trim() ? true : fail(`${where}: 빈 문자열`));
  const list = (v, where, min = 1) => (Array.isArray(v) && v.length >= min ? true : fail(`${where}: 배열 ${min}개 이상`));
  const exampleUrl = (v, where) => {
    try { if (!new URL(v).hostname.endsWith('example.com')) fail(`${where}: example.com 주소만`); } catch { fail(`${where}: URL 아님`); }
  };

  const brand = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'brands', `${id}.json`), 'utf8'));
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ai-responses', `${id}.json`), 'utf8'));

  if (brand.id !== id) fail('id 가 파일 이름과 다름');
  if (!Number.isInteger(brand.order)) fail('order 정수 아님');
  ['name', 'industry', 'tagline'].forEach(k => str(brand[k], k));
  exampleUrl(brand.website, 'website');

  const p = brand.persona ?? {};
  const keys = Object.keys(p);
  if (keys.join() !== PERSONA_FIELDS.join()) fail(`persona 키는 순서대로 ${PERSONA_FIELDS.join(', ')}`);
  ['values', 'human_traits', 'key_messages', 'channels'].forEach(k => list(p[k], `persona.${k}`));
  (p.channels ?? []).forEach(c => CHANNELS.includes(c) || fail(`persona.channels: ${c} 는 ${CHANNELS.join('/')} 중 하나`));

  list(brand.assessments, 'assessments', 5);
  const ids = new Set();
  for (const [i, a] of (brand.assessments ?? []).entries()) {
    const w = `assessments[${i}]`;
    if (!Number.isInteger(a.id) || Math.floor(a.id / 100) !== brand.order) fail(`${w}.id 는 ${brand.order}01~${brand.order}99`);
    if (ids.has(a.id)) fail(`${w}.id 중복`);
    ids.add(a.id);
    if (!(p.channels ?? []).includes(a.channel)) fail(`${w}.channel 이 persona.channels 에 없음`);
    exampleUrl(a.url, `${w}.url`);
    if (!/^2026-\d\d-\d\d$/.test(a.published_at ?? '')) fail(`${w}.published_at 은 2026-MM-DD`);
    ['title', 'excerpt', 'highlight', 'suggestion'].forEach(k => str(a[k], `${w}.${k}`));
    ['tone_score', 'message_score', 'format_score'].forEach(k => {
      if (!Number.isInteger(a[k]) || a[k] < 0 || a[k] > 100) fail(`${w}.${k} 는 0~100 정수`);
    });
  }

  const intake = brand.intake ?? {};
  ['title', 'date', 'note'].forEach(k => str(intake[k], `intake.${k}`));
  if (!Number.isInteger(intake.duration_min)) fail('intake.duration_min 정수 아님');
  list(intake.participants, 'intake.participants', 2);
  if (intake.type === 'chat') {
    list(intake.turns, 'intake.turns', 12);
    (intake.turns ?? []).forEach((t, i) => {
      if (!intake.participants?.includes(t.speaker)) fail(`intake.turns[${i}].speaker 가 participants 에 없음`);
      str(t.text, `intake.turns[${i}].text`);
    });
  } else if (intake.type === 'voice') {
    const lines = String(intake.raw ?? '').split('\n').filter(Boolean);
    if (lines.length < 30) fail('intake.raw 는 30줄 이상');
    lines.forEach((line, i) => {
      const m = line.match(/^\[(\d\d):(\d\d):(\d\d)\] ([^:]+): \S/);
      if (!m) return fail(`intake.raw ${i + 1}번째 줄 형식: [hh:mm:ss] 화자: 내용`);
      if (!intake.participants?.includes(m[4])) fail(`intake.raw ${i + 1}번째 줄 화자 '${m[4]}' 가 participants 에 없음`);
    });
  } else {
    fail('intake.type 은 chat 또는 voice');
  }

  const r = report;
  str(r.brand_definition?.one_liner, 'report.brand_definition.one_liner');
  str(r.brand_definition?.persona_concept, 'report.brand_definition.persona_concept');
  if ((r.persona ?? []).map(x => x.key).join() !== PERSONA_KEYS.join()) fail(`report.persona key 는 순서대로 ${PERSONA_KEYS.join(', ')}`);
  (r.persona ?? []).forEach((x, i) => ['title_ko', 'title_en', 'summary', 'evidence'].forEach(k => str(x[k], `report.persona[${i}].${k}`)));
  for (const rank of ['primary', 'secondary']) {
    const a = r.archetype_match?.[rank] ?? {};
    if (!ARCHETYPES.includes(a.key)) fail(`report.archetype_match.${rank}.key 는 ${ARCHETYPES.join('/')}`);
    if (!Number.isInteger(a.score) || a.score < 0 || a.score > 100) fail(`report.archetype_match.${rank}.score`);
    ['label_ko', 'label_en', 'reason'].forEach(k => str(a[k], `report.archetype_match.${rank}.${k}`));
  }
  ['theme', 'headline', 'promise'].forEach(k => str(r.manifesto?.[k], `report.manifesto.${k}`));
  if ((r.palette ?? []).length !== 4) fail('report.palette 는 4개');
  (r.palette ?? []).forEach((c, i) => {
    if (!/^#[0-9A-Fa-f]{6}$/.test(c.hex ?? '')) fail(`report.palette[${i}].hex 는 #RRGGBB`);
    ['role', 'name'].forEach(k => str(c[k], `report.palette[${i}].${k}`));
  });
  const primary = r.palette?.[0]?.hex;
  if (/^#[0-9A-Fa-f]{6}$/.test(primary ?? '') && contrastWithWhite(primary) < 4.5) {
    fail(`report.palette[0] 은 흰 글자와 대비 4.5 이상이어야 함(현재 ${contrastWithWhite(primary).toFixed(2)})`);
  }
  str(r.consistency?.summary, 'report.consistency.summary');
  const s = r.strategy ?? {};
  str(s.diagnosis, 'strategy.diagnosis');
  str(s.closing, 'strategy.closing');
  list(s.keep, 'strategy.keep', 2);
  list(s.improve, 'strategy.improve', 2);
  list(s.channels, 'strategy.channels', 2);
  (s.channels ?? []).forEach((c, i) => (p.channels ?? []).includes(c.channel) || fail(`strategy.channels[${i}].channel 이 persona.channels 에 없음`));
  ['week', 'month', 'quarter'].forEach(k => list(s.action_plan?.[k], `strategy.action_plan.${k}`));
  str(r.visual?.portrait_description, 'report.visual.portrait_description');
  str(r.visual?.image_prompt, 'report.visual.image_prompt');
  list(r.visual?.mood_keywords, 'report.visual.mood_keywords', 3);
  if (!portraitFile(id)) fail(`public/images/portraits/${id}.webp 가 없음 (scripts/generate-portraits.sh ${id})`);

  const summary = summarizeAssessments(brand.assessments ?? []);
  return { errors, summary };
}

if (require.main === module) {
  const ids = process.argv.slice(2);
  if (!ids.length) {
    console.error('사용법: node scripts/check-brand.js <id> [...]');
    process.exit(2);
  }
  let bad = 0;
  for (const id of ids) {
    try {
      const { errors, summary } = checkBrand(id);
      const head = `${id}: 종합 ${summary.overall} (${grade(summary.overall)}) · 톤 ${summary.axes.tone} · 메시지 ${summary.axes.message} · 비주얼 ${summary.axes.visual}`;
      if (errors.length) { bad++; console.log(`✗ ${head}`); errors.forEach(e => console.log(`    - ${e}`)); } else { console.log(`✓ ${head}`); }
    } catch (error) {
      bad++;
      console.log(`✗ ${id}: ${error.message}`);
    }
  }
  process.exit(bad ? 1 : 0);
}

module.exports = { checkBrand };
