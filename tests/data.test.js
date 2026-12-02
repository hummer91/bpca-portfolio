'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBrands } = require('../lib/brand-store');
const { checkBrand } = require('../scripts/check-brand');

const brands = loadBrands();

test('가상 브랜드가 5개 있고 순서·id 가 겹치지 않는다', () => {
  assert.equal(brands.length, 5);
  assert.equal(new Set(brands.map(b => b.id)).size, 5);
  assert.deepEqual(brands.map(b => b.order), [1, 2, 3, 4, 5]);
  const assessmentIds = brands.flatMap(b => b.assessments.map(a => a.id));
  assert.equal(new Set(assessmentIds).size, assessmentIds.length);
});

for (const brand of brands) {
  test(`${brand.name}: 데이터 형식과 AI 응답이 검사를 통과한다`, () => {
    const { errors } = checkBrand(brand.id);
    assert.deepEqual(errors, []);
  });
}

test('AI 응답 파일은 등록된 브랜드 것만 있다', () => {
  const files = fs.readdirSync(path.join(__dirname, '..', 'data', 'ai-responses')).map(f => f.replace(/\.json$/, '')).sort();
  assert.deepEqual(files, brands.map(b => b.id).sort());
});
