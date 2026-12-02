'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadPrompt, buildPrompt } = require('../lib/prompt-loader');

const file = path.join(__dirname, '..', 'skills', 'report-comprehensive.md');

test('스킬 문서의 prompt 블록만 읽는다', () => {
  const prompt = loadPrompt(file);
  assert.match(prompt, /^당신은 브랜드 전략가입니다/);
  assert.ok(!prompt.includes('```'));
});

test('자리 표시자를 채우고, 빠진 값은 오류로 막는다', () => {
  const prompt = buildPrompt(loadPrompt(file), { BRAND_PROFILE: '{"a":1}', ASSESSMENTS: '[]' });
  assert.ok(prompt.includes('{"a":1}'));
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(prompt));
  assert.throws(() => buildPrompt('{{MISSING}}', {}), /missing prompt value: MISSING/);
});
