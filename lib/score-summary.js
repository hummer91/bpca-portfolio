'use strict';

const { CATEGORY_WEIGHTS, weightedScore } = require('./score-weights');
const { contentReportScore } = require('./report-scoring');

// 콘텐츠별 가중 점수를 구하고, 축별 평균으로 브랜드 전체 점수를 낸다.
// 점수는 AI 가 아니라 서버가 계산한다. AI 는 축별 점수와 근거만 낸다.
function summarizeAssessments(assessments) {
  const rows = assessments.map(item => ({ ...item, result: contentReportScore(item) }));
  const axes = {};
  for (const axis of Object.keys(CATEGORY_WEIGHTS)) {
    const values = rows.map(row => row.result.axes[axis]).filter(Number.isFinite);
    axes[axis] = values.length
      ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10
      : null;
  }
  return { overall: weightedScore(axes).score, axes, rows };
}

module.exports = { summarizeAssessments };
