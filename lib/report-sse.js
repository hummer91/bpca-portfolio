'use strict';

// 리포트 생성은 수십 초~수 분이 걸린다. 프록시(Cloudflare 등)가 응답 없는 연결을
// 끊지 않도록 진행 이벤트를 흘려보내고, 30초마다 SSE 주석 줄로 heartbeat 를 보낸다.
function createReportSSE(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(': heartbeat\n\n');
  }, 30000);
  const stopHeartbeat = () => clearInterval(heartbeat);
  // A parsed POST can finish its request body while the response is still streaming.
  req.once('close', () => { if (!req.complete) stopHeartbeat(); });
  res.once('close', stopHeartbeat);

  function send(event) {
    if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  function end(event) {
    stopHeartbeat();
    if (res.destroyed || res.writableEnded) return;
    send(event);
    res.end();
  }

  return { send, end };
}

module.exports = { createReportSSE };
