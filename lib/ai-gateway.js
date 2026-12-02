'use strict';


const ROUTE_TIMEOUT_MS = 5_000;
const DEFAULT_GENERATE_TIMEOUT_MS = 120_000;
const QUEUE_ALLOWANCE_MS = 130_000;
const GENERATE_ERROR_CODES = new Set([
  'timeout', 'cli_failed', 'empty_output', 'too_long', 'queue_timeout',
  'input_too_large', 'executor-unverified',
]);

function settings(env, task) {
  const url = env.BPCA_AI_GATEWAY_URL?.trim();
  const token = env.BPCA_AI_GATEWAY_TOKEN?.trim();
  if (!url || !token) return { reason: 'disabled' };
  const offTasks = (env.BPCA_AI_GATEWAY_OFF_TASKS || '').split(',').map((kind) => kind.trim());
  if (offTasks.includes(task.kind)) return { reason: 'off-task' };
  return { url: url.replace(/\/+$/, ''), token };
}

async function post(config, path, payload, timeoutMs, fetch) {
  let response;
  let signal;
  try {
    signal = AbortSignal.timeout(timeoutMs);
    response = await fetch(`${config.url}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal,
    });
  } catch {
    return { reason: signal?.aborted ? 'timeout' : 'connection-failed' };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    if (response.ok) return { reason: signal.aborted ? 'timeout' : 'invalid-response' };
  }
  if (!response.ok) {
    if (payload.session && response.status === 404 && data?.error?.code === 'session-not-found') {
      return { reason: 'session-not-found' };
    }
    if (payload.session && response.status === 409 && data?.error?.code === 'session-conflict') {
      return { reason: 'session-conflict' };
    }
    return { reason: `http-${response.status}` };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { reason: 'invalid-response' };
  if (data.error) {
    const code = data.error.code;
    return { reason: GENERATE_ERROR_CODES.has(code) ? code : 'gateway-error' };
  }
  return { data };
}

function taskPayload({ kind, description, output }) {
  return { kind, description, output };
}

async function decide(config, { task, inputBytes, agents, fallback, timeoutMs }, fetch) {
  const { data, reason } = await post(config, '/v1/route', {
    task: taskPayload(task), inputBytes, agents, fallback, timeoutMs,
  }, ROUTE_TIMEOUT_MS, fetch);
  if (reason) return { reason };
  const { agent, model, effort, candidate, source, jev } = data;
  if (!candidate || !agent || !model || (agents && !agents.includes(agent))) {
    return { reason: 'invalid-response' };
  }
  return { data: { agent, model, effort, candidate, source, jev } };
}

function metadata(result, fallbackReason = null) {
  return {
    via: result ? 'gateway' : 'local',
    agent: result?.agent ?? null,
    model: result?.model ?? null,
    effort: result?.effort ?? null,
    candidate: result?.candidate ?? null,
    source: result?.source ?? null,
    jevReason: result?.jev?.reason ?? null,
    requestId: result?.requestId ?? null,
    fallbackReason,
    ms: 0,
  };
}

function logOutcome(task, ai, ms) {
  ai.ms = ms;
  console.info('[ai-gateway] ' + JSON.stringify({
    task: task.kind,
    via: ai.via,
    model: ai.model,
    source: ai.source,
    fallbackReason: ai.fallbackReason,
    ms,
  }));
}

async function route(input, { env = process.env, fetch = globalThis.fetch, now = Date.now } = {}) {
  const started = now();
  const config = settings(env, input.task);
  const { data, reason } = config.reason ? config : await decide(config, input, fetch);
  logOutcome(input.task, metadata(data, reason), now() - started);
  return data ?? null;
}

async function generateAtGateway(config, { task, prompt, timeoutMs, session, agents, candidate, validate }, fetch) {
  let selection;
  if (agents) {
    const routed = await decide(config, {
      task, inputBytes: Buffer.byteLength(prompt), agents, timeoutMs,
    }, fetch);
    if (routed.reason) return routed;
    selection = routed.data;
  }

  const { data, reason } = await post(config, '/v1/generate', {
    task: taskPayload(task),
    prompt,
    timeoutMs,
    session,
    candidate: selection?.candidate ?? candidate,
  }, (timeoutMs ?? DEFAULT_GENERATE_TIMEOUT_MS) + QUEUE_ALLOWANCE_MS, fetch);
  if (reason) return { reason };
  if (typeof data.text !== 'string' || !data.text.trim()) return { reason: 'empty-text' };

  if (validate) {
    try {
      const valid = await validate(data.text);
      if (valid === false || valid === null) return { reason: 'invalid-json' };
    } catch {
      return { reason: 'invalid-json' };
    }
  }

  // The generate endpoint reports a fixed candidate as pinned. Keep the earlier routing
  // decision when that candidate ran. A resumed session can have its own stored selection.
  if (selection && data.source === 'pinned' && data.candidate === selection.candidate) {
    return { data: { ...data, source: selection.source, jev: selection.jev } };
  }
  return { data };
}

async function generate(input, localInvoke, { env = process.env, fetch = globalThis.fetch, now = Date.now } = {}) {
  const { task, prompt } = input;
  const started = now();
  const config = settings(env, task);
  const { data, reason } = config.reason ? config : await generateAtGateway(config, input, fetch);
  const ai = metadata(data, reason);
  try {
    const text = data ? data.text : await localInvoke(prompt);
    return { text, ai };
  } finally {
    logOutcome(task, ai, now() - started);
  }
}

// Callers continue to select an injected opts.invoke before reaching this adapter.
function wrapInvoke(localInvoke, spec, deps) {
  return async (prompt, opts = {}) => {
    const { text, ai } = await generate({ ...spec, prompt }, () => localInvoke(prompt, opts), deps);
    opts.onAiMeta?.(ai);
    return text;
  };
}

function scoredBy(ai, { now = Date.now } = {}) {
  return {
    via: ai.via,
    agent: ai.agent ?? null,
    model: ai.via === 'local' ? null : (ai.model ?? null),
    effort: ai.effort ?? null,
    candidate: ai.candidate ?? null,
    source: ai.source ?? null,
    jev_reason: ai.jevReason ?? null,
    fallback_reason: ai.fallbackReason ?? null,
    at: new Date(now()).toISOString(),
  };
}

module.exports = { generate, route, wrapInvoke, scoredBy };
