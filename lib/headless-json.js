'use strict';

// Match the existing headless consumers' JSON extraction before checking gateway results.
const FENCE = /```(?:json)?\s*([\s\S]*?)```/;
const OBJECT = /\{[\s\S]*\}/;

function parseJsonObject(text) {
  const match = text.match(OBJECT);
  return match ? JSON.parse(match[0]) : null;
}

function parseFencedOrObject(text) {
  const fence = text.match(FENCE);
  return fence ? JSON.parse(fence[1]) : parseJsonObject(text);
}

function parseFencedOrRaw(text) {
  try {
    const fence = text.match(FENCE);
    return JSON.parse((fence ? fence[1] : text).trim());
  } catch {
    return JSON.parse(text);
  }
}

module.exports = { parseJsonObject, parseFencedOrObject, parseFencedOrRaw };
