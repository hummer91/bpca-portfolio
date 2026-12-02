import { el, CHANNELS, INTAKE_TYPES, grade, fixed } from './common.js';

const list = document.getElementById('brands');

const brands = await fetch('/api/brands').then(res => res.json());
for (const brand of brands) {
  const detail = `/brands/${encodeURIComponent(brand.id)}`;
  list.append(el('article', { class: 'card brand-card' },
    el('div', { class: 'top' },
      brand.portrait ? el('img', { class: 'avatar', src: brand.portrait, alt: '', width: '56', height: '70', loading: 'lazy' }) : null,
      el('div', { style: 'flex:1' },
        el('h3', {}, el('a', { href: detail, text: brand.name, style: 'color:inherit;text-decoration:none' })),
        el('span', { class: 'grade', text: brand.industry }),
      ),
      el('div', { style: 'text-align:right' },
        el('div', { class: 'score', text: fixed(brand.overall) }),
        el('div', { class: 'grade', text: grade(brand.overall) }),
      ),
    ),
    el('p', { class: 'tagline', text: brand.tagline }),
    el('div', {},
      el('span', { class: 'chip', text: INTAKE_TYPES[brand.intake] ?? '인테이크 없음' }),
      el('span', { class: 'chip', text: `콘텐츠 ${brand.assessments}건` }),
      brand.channels.map(channel => el('span', { class: 'chip', text: CHANNELS[channel] ?? channel })),
    ),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', href: detail, text: '상세 보기' }),
      brand.hasReport ? el('a', { class: 'btn ghost', href: `/reports/${encodeURIComponent(brand.id)}`, target: '_blank', rel: 'noopener', text: '리포트 보기' }) : null,
    ),
  ));
}
