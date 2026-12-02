'use strict';

const fs = require('node:fs');

// 프롬프트 원문은 skills/*.md 의 ```prompt 블록 한 곳에만 둔다.
// 서버의 배치 실행과 에이전트 세션이 같은 파일을 읽어서, 두 경로의 기준이 갈라지지 않는다.
const PROMPT_FENCE = /```prompt\r?\n([\s\S]*?)\r?\n```/;

function loadPrompt(file) {
  const match = fs.readFileSync(file, 'utf8').match(PROMPT_FENCE);
  if (!match) throw new Error(`prompt block not found: ${file}`);
  return match[1];
}

function buildPrompt(template, values) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`missing prompt value: ${key}`);
    return String(values[key]);
  });
}

module.exports = { loadPrompt, buildPrompt };
