// 화면 공용 함수. 데이터는 모두 textContent 로만 넣는다(브랜드 데이터 속 글자가 HTML 로 해석되지 않게).
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) if (child != null) node.append(child);
  return node;
}

export const CHANNELS = { blog: '블로그', instagram: '인스타그램', threads: '스레드', facebook: '페이스북', website: '웹사이트' };
export const INTAKE_TYPES = { chat: '웹 챗 인테이크', voice: '음성 녹음 받아쓰기' };

// 리포트 렌더러(lib/render-report.js)와 같은 기준
export function grade(score) {
  if (!Number.isFinite(score)) return '평가 불가';
  if (score >= 85) return '매우 일관적';
  if (score >= 70) return '대체로 일관적';
  if (score >= 55) return '부분 개선 필요';
  return '재정비 필요';
}

export const fixed = value => (Number.isFinite(value) ? value.toFixed(1) : '-');

// POST 응답을 SSE 형식(data: {...}\n\n)으로 읽는다. EventSource 는 GET 만 되므로 fetch 스트림을 쓴다.
export async function generateReport(id, onEvent) {
  const res = await fetch(`/api/brands/${encodeURIComponent(id)}/generate-report`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
  });
  if (res.status === 429) throw new Error('지금 생성 요청이 많아요. 잠시 뒤 다시 시도해 주세요.');
  if (!res.ok || !res.body) throw new Error(`요청 실패 (${res.status})`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const line = buffer.slice(0, end).split('\n').find(row => row.startsWith('data: '));
      buffer = buffer.slice(end + 2);
      if (line) onEvent(JSON.parse(line.slice(6))); // 주석 줄(heartbeat)은 건너뛴다
    }
  }
}
