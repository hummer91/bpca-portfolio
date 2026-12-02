'use strict';

// 리포트 HTML 은 AI 가 쓴 글을 담는다. 글자는 렌더러가 모두 이스케이프하고(lib/html-output.js),
// 한 겹 더 막기 위해 리포트 페이지에 CSP·COOP 를 건다.
//
// 공개본 리포트는 이 저장소의 렌더러가 만든 것뿐이라 인라인 스크립트·이벤트 핸들러·외부 스크립트가 없다.
// 그래서 스크립트는 같은 출처 파일(/js/report-controls.js, PDF 버튼)만 허용한다.
// (운영판은 예전에 만든 리포트 약 200개가 인라인 스크립트·CDN 으로 화면을 그려서 그 둘을 허용하고 있다.
//  공개본은 그 호환 사정이 없으므로 더 좁혔다.)
//
// - connect-src·form-action 'none': 리포트 안에서 앱 API 로 요청·폼 전송을 못 한다.
// - COOP same-origin: 앱 페이지(COOP 없음)와 값이 달라 같은 출처라도 창 그룹이 분리된다.
//   리포트는 앱에서 rel="noopener" 새 탭으로 열려 opener 접근도 한 번 더 막힌다.
const REPORT_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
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
