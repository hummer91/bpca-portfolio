'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CATEGORY_WEIGHTS, weightedScore } = require('../lib/score-weights');
const { summarizeAssessments } = require('../lib/score-summary');

test('가중치 합은 1이다', () => {
  const sum = Object.values(CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.equal(Math.round(sum * 1000), 1000);
});

test('톤 40 · 메시지 35 · 비주얼 25 로 가중 평균한다', () => {
  assert.equal(weightedScore({ tone: 100, message: 0, visual: 0 }).score, 40);
  assert.equal(weightedScore({ tone: 80, message: 70, visual: 60 }).score, 71.5);
});

test('빠진 축은 남은 가중치로 다시 나눈다', () => {
  // 비주얼 없음: (80*40 + 60*35) / 75 = 70.67
  assert.equal(weightedScore({ tone: 80, message: 60 }).score, 70.7);
  assert.equal(weightedScore({}).score, null);
});

test('0~100 밖의 값은 잘라 내고 표시한다', () => {
  const result = weightedScore({ tone: 140, message: -5, visual: 50 });
  assert.equal(result.clamped, true);
  assert.deepEqual(result.axes, { tone: 100, message: 0, visual: 50 });
});

test('콘텐츠 평가를 축별 평균과 종합 점수로 요약한다', () => {
  const summary = summarizeAssessments([
    { tone_score: 90, message_score: 80, format_score: 70 },
    { tone_score: 70, message_score: 60, format_score: null },
  ]);
  assert.deepEqual(summary.axes, { tone: 80, message: 70, visual: 70 });
  assert.equal(summary.overall, 74);
  assert.equal(summary.rows[1].result.score, 65.3);
});
