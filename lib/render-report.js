'use strict';

// 종합 페르소나 진단 리포트 렌더러 (공개본용으로 간추려 새로 작성).
// AI 가 쓴 글은 모두 escapeHtmlText 를 거치고, 색상 값은 cssHexColor 로 검사한 뒤에만 CSS 에 넣는다.
const { escapeHtmlText: t, cssHexColor } = require('./html-output');
const { CATEGORY_WEIGHTS } = require('./score-weights');

const AXIS_LABELS = { tone: '톤', message: '메시지', visual: '비주얼' };
const CHANNEL_LABELS = { blog: '블로그', instagram: '인스타그램', threads: '스레드', facebook: '페이스북', website: '웹사이트', ad: '광고' };

const arr = value => (Array.isArray(value) ? value : []);
const each = (items, render) => arr(items).map(render).join('');
const channelLabel = key => CHANNEL_LABELS[key] ?? key;
const fixed = value => (Number.isFinite(value) ? value.toFixed(1) : '-');

function grade(score) {
  if (!Number.isFinite(score)) return '평가 불가';
  if (score >= 85) return '매우 일관적';
  if (score >= 70) return '대체로 일관적';
  if (score >= 55) return '부분 개선 필요';
  return '재정비 필요';
}

function bar(label, value, note = '') {
  const width = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return `<div class="bar">
    <span class="bar-label">${t(label)}${note ? ` <small>${t(note)}</small>` : ''}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${width}%"></span></span>
    <span class="bar-value">${Number.isFinite(value) ? t(value) : '-'}</span>
  </div>`;
}

function section(no, title, body) {
  return `<section class="section"><p class="eyebrow">${t(String(no).padStart(2, '0'))}</p><h2>${t(title)}</h2>${body}</section>`;
}

function renderReport({ brand, content, summary, scoredBy, portraitSrc = null, version = null, generatedAt = new Date(), controlsSrc = '/js/report-controls.js' }) {
  const c = content ?? {};
  const accent = cssHexColor(arr(c.palette)[0]?.hex, '#2F4F3A');
  const date = generatedAt.toISOString().slice(0, 10);
  const strategy = c.strategy ?? {};
  const plan = strategy.action_plan ?? {};

  const persona = `<div class="grid">${each(c.persona, item => `
    <article class="card">
      <p class="card-en">${t(item.title_en)}</p>
      <h3>${t(item.title_ko)}</h3>
      <p>${t(item.summary)}</p>
      <p class="evidence">근거 · ${t(item.evidence)}</p>
    </article>`)}</div>`;

  const archetypes = ['primary', 'secondary'].map(rank => c.archetype_match?.[rank]).filter(Boolean);
  const archetype = `<div class="grid two">${each(archetypes, (item, index) => `
    <article class="card">
      <p class="card-en">${index === 0 ? '주 아키타입' : '보조 아키타입'} · ${t(item.label_en)}</p>
      <h3>${t(item.label_ko)}</h3>
      ${bar('매칭도', item.score)}
      <p>${t(item.reason)}</p>
    </article>`)}</div>`;

  const manifesto = `<blockquote class="manifesto">
    <p class="card-en">${t(c.manifesto?.theme)}</p>
    <p class="headline">${t(c.manifesto?.headline)}</p>
    <p>${t(c.manifesto?.promise)}</p>
  </blockquote>`;

  const palette = `<div class="palette">${each(c.palette, item => `
    <div class="swatch">
      <span class="chip" style="background:${cssHexColor(item.hex, '#cccccc')}"></span>
      <strong>${t(item.name)}</strong><span>${t(item.role)} · ${t(cssHexColor(item.hex, '확인 필요'))}</span>
    </div>`)}</div>`;

  // 비주얼 아이덴티티: "사람으로 치면" 포트레이트(이미지 모델 생성) + 설명 + 무드 키워드 + 팔레트
  const visual = c.visual ?? {};
  const portrait = portraitSrc ? `
    <figure class="portrait">
      <img src="${t(portraitSrc)}" alt="${t(brand.name)}를 사람으로 그린 가상의 인물 일러스트" width="800" height="1000">
      <figcaption>AI로 생성한 가상의 인물 일러스트</figcaption>
    </figure>` : '';
  const visualIdentity = `
    <div class="visual${portrait ? '' : ' no-portrait'}">
      ${portrait}
      <div class="visual-text">
        <p class="card-en">사람으로 치면</p>
        <p class="lead">${t(visual.portrait_description)}</p>
        <div class="moods">${each(visual.mood_keywords, word => `<span class="mood">${t(word)}</span>`)}</div>
        ${palette}
      </div>
    </div>`;

  const axisBars = Object.entries(CATEGORY_WEIGHTS)
    .map(([axis, weight]) => bar(AXIS_LABELS[axis], summary.axes[axis], `가중치 ${Math.round(weight * 100)}%`))
    .join('');
  const rows = each(summary.rows, row => `
    <tr>
      <td>${t(channelLabel(row.channel))}</td>
      <td>${t(row.title)}</td>
      <td class="num">${t(row.result.axes.tone ?? '-')}</td>
      <td class="num">${t(row.result.axes.message ?? '-')}</td>
      <td class="num">${t(row.result.axes.visual ?? '-')}</td>
      <td class="num strong">${t(fixed(row.result.score))}</td>
      <td>${t(row.suggestion)}</td>
    </tr>`);
  const consistency = `
    <div class="score-hero">
      <div><p class="score">${t(fixed(summary.overall))}</p><p class="grade">${t(grade(summary.overall))}</p></div>
      <div class="bars">${axisBars}</div>
    </div>
    <p>${t(c.consistency?.summary)}</p>
    <div class="table-wrap"><table>
      <thead><tr><th>채널</th><th>콘텐츠</th><th class="num">톤</th><th class="num">메시지</th><th class="num">비주얼</th><th class="num">종합</th><th>제안</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;

  const strategyHtml = `
    <p class="lead">${t(strategy.diagnosis)}</p>
    <h3>유지할 강점 (Keep)</h3>
    <ul class="plain">${each(strategy.keep, item => `<li><strong>${t(item.title)}</strong> — ${t(item.how)}</li>`)}</ul>
    <h3>개선 우선순위 (Improve)</h3>
    <div class="grid two">${each(strategy.improve, item => `
      <article class="card">
        <h4>${t(item.issue)}</h4>
        <dl><dt>원인</dt><dd>${t(item.cause)}</dd><dt>액션</dt><dd>${t(item.action)}</dd><dt>기대 효과</dt><dd>${t(item.effect)}</dd></dl>
      </article>`)}</div>
    <h3>채널별 실행 가이드</h3>
    <ul class="plain">${each(strategy.channels, item => `<li><strong>${t(channelLabel(item.channel))}</strong> — ${t(item.guide)}</li>`)}</ul>
    <h3>액션 플랜</h3>
    <div class="grid three">${[['1주', plan.week], ['1개월', plan.month], ['3개월', plan.quarter]].map(([label, items]) => `
      <article class="card"><p class="card-en">${t(label)}</p><ul class="plain">${each(items, item => `<li>${t(item)}</li>`)}</ul></article>`).join('')}</div>
    <p class="closing">${t(strategy.closing)}</p>`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${version ? `<meta name="report-version" content="${t(version)}">\n` : ''}<title>${t(brand.name)} — 브랜드 페르소나 진단 리포트</title>
<style>
  :root { --accent: ${accent}; --ink: #1f1f1f; --muted: #6b6b6b; --line: #e6e2da; --paper: #fbfaf7; }
  * { box-sizing: border-box; }
  body { margin: 0; word-break: keep-all; overflow-wrap: anywhere; background: var(--paper); color: var(--ink); font: 15px/1.7 -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }
  .report { max-width: 960px; margin: 0 auto; padding: 56px 32px 80px; }
  .demo-notice { margin: 0 0 28px; padding: 10px 14px; border: 1px dashed var(--accent); border-radius: 8px; color: var(--accent); font-size: 13px; font-weight: 600; }
  header { border-bottom: 2px solid var(--ink); padding-bottom: 28px; margin-bottom: 16px; }
  header .type { letter-spacing: .18em; font-size: 12px; color: var(--accent); font-weight: 700; margin: 0; }
  header h1 { font-size: 40px; margin: 8px 0 4px; line-height: 1.2; }
  header .one-liner { font-size: 18px; margin: 12px 0 4px; }
  header .meta { color: var(--muted); font-size: 13px; margin: 0; }
  .section { padding: 40px 0; border-bottom: 1px solid var(--line); }
  .eyebrow { margin: 0; color: var(--accent); font-weight: 700; font-size: 13px; }
  h2 { margin: 4px 0 20px; font-size: 26px; }
  h3 { margin: 28px 0 12px; font-size: 17px; }
  h4 { margin: 0 0 8px; font-size: 15px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .grid.two { grid-template-columns: repeat(2, 1fr); }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 18px 20px; break-inside: avoid; }
  .card h3 { margin: 2px 0 8px; }
  .card p { margin: 0 0 8px; }
  .card-en { font-size: 12px; color: var(--muted); letter-spacing: .04em; margin: 0; }
  .evidence { font-size: 12.5px; color: var(--muted); }
  .manifesto { margin: 0; padding: 28px 32px; background: var(--accent); color: #fff; border-radius: 12px; }
  .manifesto .card-en { color: rgba(255,255,255,.75); }
  .manifesto .headline { font-size: 26px; font-weight: 700; margin: 6px 0 10px; }
  .visual { display: grid; grid-template-columns: 300px 1fr; gap: 32px; align-items: start; }
  .visual.no-portrait { grid-template-columns: 1fr; }
  .portrait { margin: 0; }
  .portrait img { display: block; width: 100%; height: auto; border-radius: 12px; border: 1px solid var(--line); }
  .portrait figcaption { margin-top: 6px; font-size: 12px; color: var(--muted); }
  .visual-text .lead { margin: 4px 0 14px; }
  .moods { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 22px; }
  .mood { padding: 3px 12px; border-radius: 99px; border: 1px solid var(--accent); color: var(--accent); font-size: 13px; }
  .palette { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
  .swatch { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
  .swatch .chip { height: 72px; border-radius: 10px; border: 1px solid var(--line); margin-bottom: 6px; }
  .swatch span:last-child { color: var(--muted); }
  .score-hero { display: grid; grid-template-columns: 180px 1fr; gap: 28px; align-items: center; margin-bottom: 18px; }
  .score { font-size: 56px; font-weight: 800; line-height: 1; margin: 0; color: var(--accent); }
  .grade { margin: 6px 0 0; font-weight: 600; }
  .bar { display: grid; grid-template-columns: 150px 1fr 44px; align-items: center; gap: 12px; margin: 6px 0; }
  .bar small { color: var(--muted); font-weight: 400; }
  .bar-track { height: 10px; background: var(--line); border-radius: 99px; overflow: hidden; }
  .bar-fill { display: block; height: 100%; background: var(--accent); border-radius: 99px; }
  .bar-value { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; background: #fff; }
  th, td { padding: 10px 12px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
  th { font-size: 12px; color: var(--muted); font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .strong { font-weight: 700; }
  .lead { font-size: 17px; }
  .plain { margin: 0; padding-left: 18px; }
  .plain li { margin: 4px 0; }
  dl { margin: 0; display: grid; grid-template-columns: 72px 1fr; gap: 4px 10px; font-size: 14px; }
  dt { color: var(--muted); }
  dd { margin: 0; }
  .closing { margin-top: 28px; padding: 18px 22px; border-left: 3px solid var(--accent); background: #fff; }
  footer { padding-top: 28px; color: var(--muted); font-size: 12.5px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .pdf-export-btn { padding: 12px 24px; border: 0; border-radius: 8px; background: var(--ink); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
  .pdf-export-btn:hover { background: var(--accent); }
  @media (max-width: 720px) { .visual { grid-template-columns: 1fr; } .grid, .grid.two, .palette { grid-template-columns: 1fr 1fr; } .score-hero { grid-template-columns: 1fr; } .bar { grid-template-columns: 110px 1fr 40px; } }
  @media print {
    @page { size: A4; margin: 14mm; }
    body { background: #fff; font-size: 12.5px; }
    .report { padding: 0; max-width: none; }
    .pdf-export-btn { display: none; }
    .section { break-inside: avoid-page; padding: 24px 0; }
    .manifesto, .bar-track, .bar-fill, .swatch .chip { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<main class="report">
  <p class="demo-notice">가상의 브랜드와 샘플 데이터로 만든 데모 리포트입니다. 실제 고객 리포트가 아닙니다.</p>
  <header>
    <p class="type">BRAND PERSONA REPORT</p>
    <h1>${t(brand.name)}</h1>
    <p class="one-liner">${t(c.brand_definition?.one_liner)}</p>
    <p class="meta">${t(brand.industry)} · 분석일 ${t(date)} · 평가 콘텐츠 ${t(arr(summary.rows).length)}건</p>
  </header>
  ${section(1, '브랜드 정의', `<p class="lead">${t(c.brand_definition?.persona_concept)}</p>`)}
  ${section(2, '페르소나 6요소', persona)}
  ${section(3, '아키타입 매칭', archetype)}
  ${section(4, '브랜드 선언문', manifesto)}
  ${section(5, '비주얼 아이덴티티', visualIdentity)}
  ${section(6, '일관성 진단', consistency)}
  ${section(7, '전략 제언', strategyHtml)}
  <footer>
    <span>점수 = 톤 40% + 메시지 35% + 비주얼 25% (서버 계산) · AI 경로: ${t(scoredBy?.via ?? 'sample')}${scoredBy?.model ? ` / ${t(scoredBy.model)}` : ''}</span>
    <button class="pdf-export-btn" type="button">PDF 다운로드</button>
  </footer>
</main>
<script src="${t(controlsSrc)}" defer></script>
</body>
</html>
`;
}

module.exports = { renderReport, grade };
