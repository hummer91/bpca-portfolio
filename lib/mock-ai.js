'use strict';

const fs = require('node:fs');
const path = require('node:path');

// 공개본에는 API 키가 없으므로, AI 호출 자리에 브랜드별로 미리 만들어 둔 응답을 돌려주는 가짜 모델을 둔다.
// 실제 모델처럼 ```json 펜스로 감싸 보내서 파싱 경로도 그대로 거치게 한다.
const RESPONSES_DIR = path.join(__dirname, '..', 'data', 'ai-responses');

async function mockInvoke(prompt, { brandId, delayMs = 0 } = {}) {
  if (!prompt.includes('<brand_profile>')) throw new Error('mock-ai: unexpected prompt');
  if (!/^[a-z0-9-]+$/.test(brandId ?? '')) throw new Error('mock-ai: brandId required');
  if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
  return '```json\n' + fs.readFileSync(path.join(RESPONSES_DIR, `${brandId}.json`), 'utf8') + '\n```';
}

module.exports = { mockInvoke };
