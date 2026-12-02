'use strict';

const fs = require('node:fs');
const path = require('node:path');

// 운영 서비스는 리포트 생성 중에 이미지 모델(gemini-2.5-flash-image)로 "사람으로 치면" 포트레이트를 만든다.
// 공개본에는 키가 없으므로, 같은 프롬프트로 미리 생성해 둔 이미지(public/images/portraits)를 돌려준다.
// 다시 만들 때는 scripts/generate-portraits.sh.
const PORTRAITS_DIR = path.join(__dirname, '..', 'public', 'images', 'portraits');

function portraitFile(brandId) {
  for (const ext of ['webp', 'png']) {
    const file = `${brandId}.${ext}`;
    if (fs.existsSync(path.join(PORTRAITS_DIR, file))) return file;
  }
  return null;
}

async function mockGeneratePortrait({ brandId, prompt, delayMs = 0 }) {
  if (!/^[a-z0-9-]+$/.test(brandId ?? '')) throw new Error('mock-image: brandId required');
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('mock-image: prompt required');
  if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
  const file = portraitFile(brandId);
  if (!file) throw new Error(`mock-image: ${brandId} 포트레이트가 없어요`);
  return `/images/portraits/${file}`;
}

module.exports = { mockGeneratePortrait, portraitFile };
