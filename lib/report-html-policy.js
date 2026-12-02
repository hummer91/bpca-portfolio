'use strict';

// 리포트 HTML 은 AI 가 쓴 글을 담는다. 글자는 렌더러가 모두 이스케이프하지만,
// 한 겹 더 막기 위해 리포트 페이지에서 앱으로 가는 길(fetch·XHR·비콘·폼·프레임·
// 플러그인·워커)을 CSP 로 닫고, 리포트가 연 앱 창을 조작하지 못하게 COOP 를 건다.
// 운영 리포트 일부가 Tailwind/jsdelivr CDN 과 인라인 스크립트로 화면을 그려서
// 스크립트 자체는 허용한다.
const REPORT_SCRIPT_SOURCES = [
  "'self'", "'unsafe-inline'",
  'https://cdn.tailwindcss.com', 'https://cdn.jsdelivr.net', 'https://fastly.jsdelivr.net',
];
const REPORT_CSP = [
  "default-src 'none'",
  `script-src ${REPORT_SCRIPT_SOURCES.join(' ')}`,
  "script-src-attr 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://fastly.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net https://fastly.jsdelivr.net",
  "img-src 'self' data: blob: http: https:",
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "worker-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

function setHtmlHeaders(res) {
  res.setHeader('Content-Security-Policy', REPORT_CSP);
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

function setStaticHeaders(res, filePath) {
  if (/\.(?:html?|xhtml)$/i.test(filePath)) setHtmlHeaders(res);
}

function sendHtmlFile(res, filePath) {
  setHtmlHeaders(res);
  return res.sendFile(filePath);
}

module.exports = { REPORT_CSP, sendHtmlFile, setStaticHeaders };
