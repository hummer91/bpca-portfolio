'use strict';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtmlText(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ENTITIES[character]);
}

// These escapes also apply to values placed inside quoted HTML attributes.
const escapeHtmlAttribute = escapeHtmlText;

function escapeHttpUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return '';
  const url = URL.parse(value);
  return url ? escapeHtmlAttribute(url.href) : '';
}

// Application-owned paths are built under a known root. Encode each file segment
// so spaces, quotes and path separators cannot change the surrounding attribute.
function escapeLocalAssetUrl(basePath, file) {
  if (typeof basePath !== 'string' || (basePath && !/^\/(?!\/)[\w/%().-]*$/.test(basePath))) return '';
  if (typeof file !== 'string' || /[\\\u0000-\u001f\u007f]/.test(file)) return '';
  const segments = file.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) return '';
  const encoded = segments.map(segment => encodeURIComponent(segment.toWellFormed())).join('/');
  return escapeHtmlAttribute(`${basePath.replace(/\/$/, '')}/${encoded}`);
}

function cssHexColor(value, fallback = '') {
  return typeof value === 'string' && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)
    ? value
    : fallback;
}

module.exports = { escapeHtmlText, escapeHtmlAttribute, escapeHttpUrl, escapeLocalAssetUrl, cssHexColor };
