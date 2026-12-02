'use strict';

const { scoredBy } = require('./ai-gateway');
const { weightedScore } = require('./score-weights');

async function captureScoring(runAnalysis, geminiModel) {
  let aiMeta = geminiModel === undefined
    ? { via: 'local' }
    : { via: 'gemini', agent: 'gemini', model: geminiModel, source: 'request' };
  const text = await runAnalysis(ai => { aiMeta = ai; });
  return { text, scored_by: scoredBy(aiMeta) };
}

function contentReportScore(content) {
  return weightedScore({
    tone: content.tone_score,
    message: content.message_score,
    visual: content.format_score,
  });
}

module.exports = { captureScoring, contentReportScore };
