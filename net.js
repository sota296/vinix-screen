/*
 * 1枚画面の通信（SPEC-006）。本人確認、保存待ちの列、つながらないときの再送。
 * 保存は「前はこう、次はこう」の形で送るので、同じものを2回送っても二重にはならない。
 */
window.Net = (() => {
  const C = window.VINIX, WAIT = [2000, 5000, 15000, 30000], BATCH = 10;
  /* 覚えるものは入口ごとに分ける（試し用の中身や送り残しが、本物に混ざらないように）。 */
  const KEY = 'vinix.' + C.door.slice(0, 8) + '.';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* 覚えられなくても動く */ } };
  let door = '', session = read('s', ''), queue = read('q', []), ref = read('ref', {}), lists = read('newLists', {});
  let sending = false, tries = 0, timer = 0, logging = null, on = {};

  /* 入口の番号はリンクから受け取る。指紋が合わないものには何も送らない（にせのリンクに本人の印を渡さないため）。 */
  const params = () => {
    const q = new URLSearchParams(location.search), inner = q.get('liff.state');
    return inner ? new URLSearchParams(inner.replace(/^[^?]*\??/, '')) : q;
  };
  /* どのボタンから開いたか。tab：最初に出すタブ、add：書きこむ画面、place：場所を決める予定（e は予定の印） */
  const TABS = { today: '今日', tidy: '整理', list: 'リスト', pay: '精算' };
  const goal = () => { const p = params(), v = p.get('p') || ''; return { key: ['p', 'e', 'f'].map((k) => p.get(k) || '').join(), tab: Object.hasOwn(TABS, v) ? TABS[v] : undefined, add: v === 'add', guide: v === 'guide' ? p.get('e') || '-' : '', place: v === 'place' && p.get('e') ? { e: p.get('e'), f: ['from', 'back'].includes(p.get('f')) ? p.get('f') : '', same: p.get('s') === '1' } : null }; };
  const marked = async (evs, e) => { for (const x of evs) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x.id)); if ([...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').startsWith(e)) return x; } return null; };
  async function findDoor() {
    for (const id of [params().get('d'), read('d', '')]) {
      if (!id || !/^[\w-]{10,200}$/.test(id)) continue;
      const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
      if ([...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('') !== C.door) continue;
      write('d', id);
      return C.base ? C.base + id : `https://script.google.com/macros/s/${id}/exec?s=1`;
    }
    throw new Error('door');
  }

  async function post(body, ms = 60000) {
    const text = JSON.stringify(body), stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
    try {
      const res = await fetch(door, { method: 'POST', body: text, headers: { 'Content-Type': 'text/plain' }, signal: stop.signal, keepalive: text.length < 60000, credentials: 'omit' });
      if (!res.ok) throw new Error('http');
      return await res.json();
    } finally { clearTimeout(t); }
  }

  let ready;
  const line = () => (ready = ready || new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://static.line-scdn.net/liff/edge/versions/2.32.1/sdk.js';
    s.onload = () => window.liff.init({ liffId: C.liff }).then(ok, no);
    s.onerror = no;
    document.head.append(s);
  }).catch((e) => { ready = null; throw e; }));

  /** 本人の印を LINE からもらって、入口で確かめてもらう。返事には中身も入っている。 */
  function login() {
    return (logging = logging || (async () => {
      await line();
      const token = window.liff.getIDToken(), old = !token || (window.liff.getDecodedIDToken()?.exp || 0) * 1000 < Date.now() + 5000;
      if (old) { reopen(); throw new Error('auth'); }
      const r = await post({ op: 'login', token });
      if (!r.ok) throw new Error(r.e);
      session = r.s; write('s', session);
      return r;
    })().finally(() => { logging = null; }));
  }
  /* 本人の印は1時間で切れる。切れていたら、LINE の中で1回だけ開き直す。 */
  function reopen() {
    if (Date.now() - read('re', 0) < 60000) return;
    write('re', Date.now());
    if (window.liff.isInClient()) location.replace('https://liff.line.me/' + C.liff + '?' + new URLSearchParams([['d', read('d', '')], ...['p', 'e', 'f', 's'].map((k) => [k, params().get(k)])].filter((q) => q[1])));
    else { if (window.liff.isLoggedIn()) window.liff.logout(); window.liff.login({ redirectUri: location.href }); }
  }

  /** 1つ頼む。本人確認が切れていたら、確かめ直して1回だけやり直す。 */
  async function ask(body) {
    if (!session) { const r = await login(); if (body.op === 'load') return r; }
    let r = await post({ ...body, s: session });
    if (!r.ok && r.e === 'auth') {
      session = ''; write('s', null);
      const l = await login();
      r = body.op === 'load' ? l : await post({ ...body, s: session });
    }
    if (!r.ok) throw new Error(r.e);
    return r;
  }

  const saveQ = () => { write('q', queue.length ? queue : null); write('ref', ref); };
  const listId = (w) => lists[w] || w;
  const real = (o) => ('list' in o ? { ...o, list: listId(o.list) } : o);

  /** 列の先頭から、一度に送れるだけ。同じものへの2つめの変更は、前の答えを待つ。 */
  function head() {
    if (queue[0].k !== 'change') return queue.slice(0, 1);
    const out = [], ids = new Set();
    for (const q of queue) {
      if (q.k !== 'change' || ids.has(q.id) || out.length >= BATCH) break;
      ids.add(q.id); out.push(q);
    }
    return out;
  }

  async function send(part) {
    const q = part[0];
    if (q.k === 'change') {
      const known = part.filter((p) => ref[p.id]);
      const r = known.length ? (await ask({ op: 'change', items: known.map((p) => ({ i: ref[p.id].i, l: ref[p.id].l, from: real(p.from), to: real(p.to), ...(p.y ? { y: 1 } : {}) })) })).r : [];
      return part.map((p) => { const n = known.indexOf(p); return { q: p, id: p.id, r: n < 0 ? { s: 'gone', n: null } : r[n] }; });
    }
    if (q.k === 'mklist') {
      const r = await ask({ op: 'mklist', name: q.name });
      if (r.list) { lists[q.temp] = r.list.i; write('newLists', lists); }
      return [{ q, list: r.list, problem: r.problem, r: { s: r.list ? 'ok' : 'refused' } }];
    }
    const body = q.k === 'add' ? { op: 'add', id: q.op, to: listId(q.to), due: q.due || undefined, titles: q.titles } : { op: 'pay', id: q.op, title: q.title, what: q.what };
    const r = (await ask(body)).r;
    return q.ids.map((id, n) => ({ q, id, r: r[n] }));
  }

  async function flush() {
    if (sending || !queue.length || !door) return;
    sending = true; clearTimeout(timer);
    try {
      while (queue.length) {
        const part = head(), out = await send(part);
        tries = 0;
        out.forEach((o) => { if (o.id && o.r.n) ref[o.id] = { i: o.r.n.i, l: o.r.n.l }; });
        queue = queue.slice(part.length);
        /* うまくいかなかったものは、その続きの変更も送らない（前提が違うため） */
        const lost = new Set(out.filter((o) => !['ok', 'same'].includes(o.r.s)).map((o) => o.id || o.q.temp));
        if (lost.size) queue = queue.filter((q) => !lost.has(q.id) && !(q.to && q.to.list && lost.has(q.to.list)));
        saveQ();
        on.result(out);
      }
      on.idle();
    } catch (e) {
      if (e.message === 'bad') { const part = head(); queue = queue.slice(part.length); saveQ(); on.result(part.flatMap((q) => (q.ids || [q.id]).map((id) => ({ q, id, r: { s: 'failed', n: null } })))); timer = setTimeout(flush, 0); }
      else { on.stuck(e.message); timer = setTimeout(flush, WAIT[Math.min(tries++, WAIT.length - 1)]); }
    } finally { sending = false; }
  }

  return {
    read, write, ask, flush, goal, marked, line,
    start: async (h) => { on = h; door = await findDoor(); },
    push(entries) { queue = queue.concat(entries); saveQ(); flush(); },
    pending: (id) => queue.some((q) => q.id === id || (q.ids || []).includes(id)),
    size: () => queue.length,
    /* 読み直した中身に、画面の中だけの番号を合わせる */
    localId(n) {
      const id = Object.keys(ref).find((k) => ref[k].i === n.i) || n.i;
      ref[id] = { i: n.i, l: n.l };
      return id;
    },
    keepRefs(ids) { ref = Object.fromEntries(Object.entries(ref).filter(([k]) => ids.has(k))); saveQ(); },
    listId
  };
})();
