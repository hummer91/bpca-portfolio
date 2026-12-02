'use strict';

const CATEGORY_WEIGHTS = Object.freeze({ tone: 0.4, message: 0.35, visual: 0.25 });

function weightedScore(values) {
  const axes = {};
  let weightedTotal = 0;
  let usedWeight = 0;
  let clamped = false;

  for (const [axis, fraction] of Object.entries(CATEGORY_WEIGHTS)) {
    const input = values[axis];
    if (!Number.isFinite(input)) continue;

    const value = Math.min(100, Math.max(0, input));
    const weight = fraction * 100;
    axes[axis] = value;
    weightedTotal += value * weight;
    usedWeight += weight;
    clamped ||= value !== input;
  }

  const score = usedWeight === 0 ? null : Math.round(weightedTotal * 10 / usedWeight) / 10;
  return { score, clamped, axes };
}

module.exports = { CATEGORY_WEIGHTS, weightedScore };
