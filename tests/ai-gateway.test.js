'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generate, scoredBy } = require('../lib/ai-gateway');

const task = { kind: 'report.comprehensive', description: 'test', output: 'json' };
const quiet = () => { const info = console.info; console.info = () => {}; return () => { console.info = info; }; };

test('게이트웨이 설정이 없으면 로컬 실행기로 돌린다', async t => {
  t.after(quiet());
  const { text, ai } = await generate({ task, prompt: 'p' }, async () => 'local', { env: {} });
  assert.equal(text, 'local');
  assert.equal(ai.via, 'local');
  assert.equal(ai.fallbackReason, 'disabled');
});

test('게이트웨이가 답하면 그 결과와 모델 정보를 쓴다', async t => {
  t.after(quiet());
  const env = { BPCA_AI_GATEWAY_URL: 'https://gateway.example.test/', BPCA_AI_GATEWAY_TOKEN: 'test-token' };
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    return new Response(JSON.stringify({ text: 'remote', agent: 'claude', model: 'model-x', candidate: 'c1', source: 'routed' }));
  };
  const { text, ai } = await generate({ task, prompt: 'p' }, async () => 'local', { env, fetch });
  assert.equal(text, 'remote');
  assert.deepEqual(calls, [{ url: 'https://gateway.example.test/v1/generate', auth: 'Bearer test-token' }]);
  assert.equal(scoredBy(ai).model, 'model-x');
});

test('게이트웨이가 실패하면 이유를 남기고 로컬로 내려간다', async t => {
  t.after(quiet());
  const env = { BPCA_AI_GATEWAY_URL: 'https://gateway.example.test', BPCA_AI_GATEWAY_TOKEN: 'test-token' };
  const fetch = async () => new Response('{}', { status: 503 });
  const { text, ai } = await generate({ task, prompt: 'p' }, async () => 'local', { env, fetch });
  assert.equal(text, 'local');
  assert.equal(ai.fallbackReason, 'http-503');
});
