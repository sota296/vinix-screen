/* 試しのあいだだけ画面に足す：開く速さ、保存の速さ、キーボードの高さ、閉じた時刻を入口に送る。中身や名前は送らない。 */
(() => {
  /* お正月版を先に見てもらうため、試し用の画面だけ今から 1/7 まで着せておく（本番は 1/1〜1/7 だけ） */
  if (Date.now() < Date.parse('2027-01-08T00:00:00+09:00')) View.M.season = 'newyear';
  const id = () => Net.read('d', ''), log = [], vv = window.visualViewport, full = vv.height, real = window.fetch;
  const mark = (s) => log.push(Math.round(performance.now()) + ' ' + s);
  const send = () => { if (!log.length || !id()) return; const n = new Date().toISOString().slice(11, 23) + ' | ' + log.splice(0).join(' | '); navigator.sendBeacon(`https://script.google.com/macros/s/${id()}/exec?s=1`, new Blob([JSON.stringify({ op: 'note', n })], { type: 'text/plain' })); };
  mark('start h' + Math.round(full) + ' w' + innerWidth + (Net.read('snap', null) ? ' snap' : ' first'));
  /* 試し用の入口（版1）は鍵を渡していないので、「消す」がいつも失敗する。入口を入れ直さずに試せるよう、消えたことにする。本物の入口では起きない。 */
  const patch = (b, a) => {
    const gone = new Set(Net.read('trialgone', []));
    if (b.op === 'change' && a.r) b.items.forEach((it, k) => { if (it.to.deleted && a.r[k].s === 'failed') { gone.add(it.i); a.r[k] = { s: 'ok', n: null }; } else if (it.to.deleted === false) gone.delete(it.i); });
    if (a.items) a.items = a.items.filter((n) => !gone.has(n.i));
    Net.write('trialgone', [...gone].slice(-200)); return a;
  };
  /* &p=tidy&ids=sample で開くと、日付のない見本3件を「1件ずつ」で試せる。足りなければ足し、全部終わったら次の3件へ。 */
  const sampleMode = (() => { const ids = Net.goal?.().tidyIds; return ids?.length === 1 && ids[0] === 'sample'; })();
  const SAMPLES = ['【試し用】図書館に本を返す', '【試し用】歯医者の予約をする', '【試し用】クリーニングを取りに行く', '【試し用】電池を買い足す', '【試し用】傘の骨を直す', '【試し用】実家に電話する', '【試し用】写真を整理する', '【試し用】パスポートの期限を見る', '【試し用】防災グッズを見直す'];
  const undated = (n) => n && !n.c && !n.p && !n.d && !n.x && !n.z && (n.w === 'my' || n.w === 'inbox');
  const fillSample = async (u, b, a) => {
    if (!sampleMode || !a?.ok || !Array.isArray(a.items)) return;
    if (!View.M.tidyOpen || View.M.tidyIds?.length !== 1 || View.M.tidyIds[0] !== 'sample') return;
    const byId = new Map(a.items.map((n) => [Net.localId(n), n]));
    const saved = Net.read('trialsample', []);
    const done = new Set(Net.read('batchDone', {})[Array.isArray(saved) ? saved.join(',') : '']?.ids || []);
    const left = Array.isArray(saved) ? saved.filter((k) => { const n = byId.get(k); return n && !n.c && n.w !== 'mail' && !done.has(k); }) : [];
    let ids = left.length ? saved : [];
    if (!ids.length) {
      const used = new Set(Net.read('trialused', []));
      const pick = a.items.filter((n) => undated(n) && !used.has(Net.localId(n))).slice(0, 3).map((n) => Net.localId(n));
      const need = 3 - pick.length, sess = a.s || b.s;
      if (need > 0 && sess) {
        const start = Net.read('trialsampleN', 0) || 0;
        const titles = Array.from({ length: need }, (_, k) => SAMPLES[(start + k) % SAMPLES.length]);
        Net.write('trialsampleN', (start + need) % SAMPLES.length);
        try {
          const r = await real(u, { method: 'POST', body: JSON.stringify({ op: 'add', s: sess, id: 'trialsample-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), to: 'my', titles }), headers: { 'Content-Type': 'text/plain' }, credentials: 'omit' });
          const res = await r.json();
          if (res?.ok && Array.isArray(res.r)) {
            for (const e of res.r) {
              if (e?.s === 'ok' && e.n) {
                if (!a.items.some((x) => x.i === e.n.i)) a.items.push(e.n);
                pick.push(Net.localId(e.n));
              }
            }
          }
        } catch {}
      }
      if (pick.length < 3) {
        for (const n of a.items) {
          if (pick.length >= 3) break;
          const k = Net.localId(n);
          if (undated(n) && !pick.includes(k) && !(Array.isArray(saved) && saved.includes(k))) pick.push(k);
        }
      }
      ids = pick.slice(0, 3);
      if (ids.length) {
        const bd = Object.assign({}, Net.read('batchDone', {}) || {});
        if (bd[ids.join(',')]) { delete bd[ids.join(',')]; Net.write('batchDone', bd); }
        Net.write('trialsample', ids);
        Net.write('trialused', [...new Set([...used, ...ids])].slice(-200));
      }
    }
    if (ids.length) window.openTidySheet?.(undefined, ids);
  };
  window.fetch = async (u, o) => {
    if (!/^https:\/\/script\.google\.com\//.test(u)) return real(u, o);
    const op = JSON.parse(o.body).op, t = performance.now();
    mark('>' + op);
    try {
      const r = await real(u, o);
      mark(`<${op} ${Math.round(performance.now() - t)}ms`);
      setTimeout(send, 1500);
      if (!['change', 'load', 'login'].includes(op)) return r;
      const b = JSON.parse(o.body), a = patch(b, await r.json());
      if (op === 'load' || op === 'login') await fillSample(u, b, a);
      return new Response(JSON.stringify(a));
    } catch (e) { mark(`x${op} ${e.name}`); throw e; }
  };
  document.addEventListener('focusin', (e) => setTimeout(() => { const b = e.target.getBoundingClientRect(); mark(`key vv${Math.round(vv.height)}+${Math.round(vv.offsetTop)} box${Math.round(b.top)}-${Math.round(b.bottom)} in${innerHeight}`); send(); }, 700));
  ['pagehide', 'visibilitychange', 'pageshow'].forEach((k) => window.addEventListener(k, () => { mark(k + ' ' + document.visibilityState + ' wait' + Net.size()); if (document.visibilityState === 'hidden') send(); }, true));
  window.addEventListener('error', (e) => { mark('ERR ' + String(e.message).slice(0, 80)); send(); });
  setTimeout(send, 12000);
})();
