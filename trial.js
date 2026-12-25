/* 試しのあいだだけ画面に足す：開く速さ、保存の速さ、キーボードの高さ、閉じた時刻を入口に送る。中身や名前は送らない。 */
(() => {
  const id = () => Net.read('d', ''), log = [], vv = window.visualViewport, full = vv.height, real = window.fetch;
  const mark = (s) => log.push(Math.round(performance.now()) + ' ' + s);
  const send = () => { if (!log.length || !id()) return; const n = new Date().toISOString().slice(11, 23) + ' | ' + log.splice(0).join(' | '); navigator.sendBeacon(`https://script.google.com/macros/s/${id()}/exec?s=1`, new Blob([JSON.stringify({ op: 'note', n })], { type: 'text/plain' })); };
  mark('start h' + Math.round(full) + ' w' + innerWidth + (Net.read('snap', null) ? ' snap' : ' first'));
  window.fetch = async (u, o) => {
    if (!/^https:\/\/script\.google\.com\//.test(u)) return real(u, o);
    const op = JSON.parse(o.body).op, t = performance.now();
    mark('>' + op);
    try { const r = await real(u, o); mark(`<${op} ${Math.round(performance.now() - t)}ms`); setTimeout(send, 1500); return r; } catch (e) { mark(`x${op} ${e.name}`); throw e; }
  };
  document.addEventListener('focusin', (e) => setTimeout(() => { const b = e.target.getBoundingClientRect(); mark(`key vv${Math.round(vv.height)}+${Math.round(vv.offsetTop)} box${Math.round(b.top)}-${Math.round(b.bottom)} in${innerHeight}`); send(); }, 700));
  ['pagehide', 'visibilitychange', 'pageshow'].forEach((k) => window.addEventListener(k, () => { mark(k + ' ' + document.visibilityState + ' wait' + Net.size()); if (document.visibilityState === 'hidden') send(); }, true));
  window.addEventListener('error', (e) => { mark('ERR ' + String(e.message).slice(0, 80)); send(); });
  setTimeout(send, 12000);
})();
