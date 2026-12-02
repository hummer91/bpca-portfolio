import { el, CHANNELS, INTAKE_TYPES, grade, fixed, generateReport } from './common.js';

const PERSONA_LABELS = {
  brand_name: '브랜드명', industry: '업종', target_customer: '타깃 고객', core_personality: '핵심 성격',
  values: '가치관', tone_of_voice: '목소리 톤', relational_archetype: '관계 아키타입', human_traits: '인간적 특성',
  visual_identity: '시각 아이덴티티', key_messages: '핵심 메시지', channels: '운영 채널',
};
const AXES = [['tone', '톤', 40], ['message', '메시지', 35], ['visual', '비주얼', 25]];

const app = document.getElementById('app');
const id = decodeURIComponent(location.pathname.split('/').pop());
const brand = await fetch(`/api/brands/${encodeURIComponent(id)}`).then(res => (res.ok ? res.json() : null));
if (!brand) {
  app.append(el('p', { text: '브랜드를 찾을 수 없어요.' }));
} else {
  document.title = `${brand.name} — BPCA 데모`;
  app.append(header(brand), persona(brand), visual(brand), intake(brand.intake), contents(brand), report(brand));
}

function header(b) {
  return el('div', {},
    el('div', { class: 'head' },
      el('div', {},
        el('h1', { text: b.name }),
        el('p', { class: 'sub', text: b.tagline }),
        el('p', { class: 'meta', text: `${b.industry} · ${b.website.replace(/^https?:\/\//, '')} (가상 주소)` }),
      ),
      el('div', { class: 'score-box' },
        el('div', { class: 'score', text: fixed(b.overall) }),
        el('div', { class: 'grade', text: `${grade(b.overall)} · 콘텐츠 ${b.assessments.length}건 평균` }),
      ),
    ),
    el('div', { class: 'axes' }, AXES.map(([key, label, weight]) => el('div', { class: 'axis' },
      el('span', { class: 'label', text: `${label} (가중치 ${weight}%)` }),
      el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.max(0, Math.min(100, b.axes[key] ?? 0))}%` })),
      el('strong', { text: fixed(b.axes[key]) }),
    ))),
  );
}

function persona(b) {
  const value = v => (Array.isArray(v)
    ? el('div', {}, v.map(item => el('span', { class: 'chip', text: CHANNELS[item] ?? item })))
    : el('span', { text: v }));
  return el('section', {},
    el('h2', { text: '페르소나 정의 (인테이크에서 정리한 11개 항목)' }),
    el('dl', { class: 'persona' }, Object.entries(b.persona).flatMap(([key, v]) => [
      el('dt', { text: PERSONA_LABELS[key] ?? key }), el('dd', {}, value(v)),
    ])),
  );
}

function visual(b) {
  if (!b.visual) return null;
  return el('section', {},
    el('h2', { text: '비주얼 아이덴티티 — 사람으로 치면' }),
    el('div', { class: 'visual' },
      b.portrait ? el('figure', { class: 'portrait' },
        el('img', { src: b.portrait, alt: `${b.name}를 사람으로 그린 가상의 인물 일러스트`, width: '800', height: '1000', loading: 'lazy' }),
        el('figcaption', { text: 'AI로 생성한 가상의 인물 일러스트' }),
      ) : null,
      el('div', {},
        el('p', { class: 'lead', text: b.visual.description }),
        el('div', { class: 'moods' }, (b.visual.moodKeywords ?? []).map(word => el('span', { class: 'mood', text: word }))),
        el('div', { class: 'swatches' }, (b.visual.palette ?? []).map(color => el('div', { class: 'swatch' },
          el('span', { class: 'swatch-chip', style: `background:${/^#[0-9a-f]{6}$/i.test(color.hex) ? color.hex : '#ccc'}` }),
          el('strong', { text: color.name }),
          el('span', { class: 'grade', text: `${color.role} · ${color.hex}` }),
        ))),
      ),
    ),
  );
}

function intake(data) {
  if (!data) return null;
  const meta = el('div', { class: 'intake-meta' },
    el('span', { text: INTAKE_TYPES[data.type] ?? data.title }),
    el('span', { text: data.date }),
    el('span', { text: `${data.duration_min}분` }),
    el('span', { text: `참여: ${data.participants.join(', ')}` }),
  );
  let body;
  if (data.type === 'chat') {
    const owner = data.participants.at(-1);
    body = el('div', { class: 'chat' }, data.turns.map(turn => el('div', { class: `bubble${turn.speaker === owner ? ' owner' : ''}` },
      el('span', { class: 'who', text: turn.speaker }), el('span', { text: turn.text }))));
  } else {
    // 받아쓰기 원문을 통으로 보여 준다. 시간·화자만 색으로 구분한다.
    body = el('pre', { class: 'voice' }, data.raw.split('\n').filter(Boolean).flatMap(line => {
      const m = line.match(/^(\[\d\d:\d\d:\d\d\]) ([^:]+): (.*)$/);
      return m
        ? [el('span', { class: 'ts', text: m[1] }), ' ', el('span', { class: 'spk', text: `${m[2]}:` }), ` ${m[3]}\n`]
        : [`${line}\n`];
    }));
  }
  return el('section', {},
    el('h2', { text: `인테이크 기록 — ${data.title}` }),
    meta,
    el('p', { class: 'sub', style: 'margin-bottom:14px', text: data.note }),
    body,
  );
}

function contents(b) {
  return el('section', {},
    el('h2', { text: '수집 콘텐츠와 축별 점수' }),
    el('div', { class: 'contents' }, b.assessments.map(a => el('article', { class: 'card content-item' },
      el('div', { class: 'row1' },
        el('div', {},
          el('span', { class: 'chip', text: CHANNELS[a.channel] ?? a.channel }),
          el('span', { class: 'grade', text: a.published_at }),
        ),
        el('span', { class: 'total', text: fixed(a.total) }),
      ),
      el('h3', { text: a.title }),
      el('p', { class: 'excerpt', text: a.excerpt }),
      el('div', { class: 'scores' },
        el('span', {}, '톤 ', el('strong', { text: a.tone_score })),
        el('span', {}, '메시지 ', el('strong', { text: a.message_score })),
        el('span', {}, '비주얼 ', el('strong', { text: a.format_score })),
      ),
      el('dl', { class: 'notes' },
        el('dt', { text: '잘된 점' }), el('dd', { text: a.highlight }),
        el('dt', { text: '제안' }), el('dd', { text: a.suggestion }),
      ),
    ))),
  );
}

function report(b) {
  const log = el('ol', { class: 'log' });
  const reportUrl = `/reports/${encodeURIComponent(b.id)}`;
  const open = el('a', { class: 'btn ghost', href: reportUrl, target: '_blank', rel: 'noopener', text: '리포트 열기' });
  if (!b.hasReport) open.hidden = true;
  const button = el('button', { class: 'btn', type: 'button', text: b.hasReport ? '리포트 다시 생성' : '리포트 생성' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    log.replaceChildren();
    try {
      await generateReport(b.id, event => {
        if (event.type === 'progress') log.append(el('li', { text: event.message }));
        if (event.type === 'done') { log.append(el('li', { text: '완료' })); open.hidden = false; open.href = event.url; }
        if (event.type === 'error') log.append(el('li', { text: `실패: ${event.error}` }));
      });
    } catch (error) {
      log.append(el('li', { text: `실패: ${error.message}` }));
    } finally {
      button.disabled = false;
      button.textContent = '리포트 다시 생성';
    }
  });
  return el('section', {},
    el('h2', { text: '종합 진단 리포트' }),
    el('p', { class: 'sub', style: 'margin-bottom:14px', text: '페르소나와 콘텐츠 점수를 AI가 읽고 진단·전략 제언을 씁니다. 데모에서는 미리 만든 응답을 쓰고, 점수는 서버가 직접 계산합니다.' }),
    el('div', { class: 'report-box' }, button, open),
    log,
  );
}
