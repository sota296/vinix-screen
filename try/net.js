/*
 * 1枚画面の通信（SPEC-006）。本人確認、保存待ちの列、つながらないときの再送。
 * 保存は「前はこう、次はこう」の形で送るので、同じものを2回送っても二重にはならない。
 */
window.Net = (() => {
  const C = window.VINIX, WAIT = [2000, 5000, 15000, 30000], BATCH = 10;
  /* 覚えるものは入口ごとに分ける（試し用の中身や送り残しが、本物に混ざらないように）。 */
  const KEY = 'vinix.' + C.door.slice(0, 8) + '.';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };
  let door = '', session = read('s', ''), dt = read('dt', ''), queue = read('q', []), ref = read('ref', {}), lists = read('newLists', {});
  let gen = 1, sending = 0, tries = 0, timer = 0, logging = null, starting = null, on = {};
  const inLine = () => typeof navigator !== 'undefined' && /Line\//.test(navigator.userAgent || '');
  const isApp = () => !inLine() && ((typeof navigator !== 'undefined' && navigator.standalone === true) || Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  const clearData = () => {
    gen++; logging = null;
    session = ''; write('s', null);
    dt = ''; write('dt', null);
    queue = []; write('q', null);
    ref = {}; write('ref', null);
    lists = {}; write('newLists', null);
    write('snap', null);
    write('hist', null);
    write('saw', null);
    write('listOrder', null);
    write('days', null);
    write('draft', null);
    write('told', null);
    clearTimeout(timer); tries = 0;
  };

  /* 入口の番号はリンクから受け取る。指紋が合わないものには何も送らない（にせのリンクに本人の印を渡さないため）。 */
  const params = () => {
    const q = new URLSearchParams(location.search), inner = q.get('liff.state');
    return inner ? new URLSearchParams(inner.replace(/^[^?]*\??/, '')) : q;
  };
  /* どのボタンから開いたか。tab：最初に出すタブ、add：書きこむ画面、place：場所を決める予定（e は予定の印） */
  const TABS = { memo: 'メモ', today: '今日', list: 'リスト', pay: '精算' };
  const goal = () => { const p = params(), v = p.get('p') || ''; return { key: ['p', 'e', 'f'].map((k) => p.get(k) || '').join(), tab: Object.hasOwn(TABS, v) ? TABS[v] : undefined, tidy: v === 'tidy', add: v === 'add', install: v === 'install', guide: v === 'guide' ? p.get('e') || '-' : '', place: v === 'place' && p.get('e') ? { e: p.get('e'), f: ['from', 'back'].includes(p.get('f')) ? p.get('f') : '', same: p.get('s') === '1' } : null }; };
  const installUrl = () => { const d = read('d', ''); return d ? `${location.origin || ''}${location.pathname || ''}?d=${encodeURIComponent(d)}&p=install` : ''; };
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
    if (!door) throw new Error('door');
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
    const g0 = gen;
    if (logging && logging.g === g0) return logging.p;
    const p = (async () => {
      await line();
      if (gen !== g0) throw new Error('stale');
      const token = window.liff.getIDToken(), old = !token || (window.liff.getDecodedIDToken()?.exp || 0) * 1000 < Date.now() + 5000;
      if (old) { reopen(); throw new Error('auth'); }
      let r;
      try { r = await post({ op: 'login', token }); } catch (e) { if (gen !== g0) throw new Error('stale'); throw e; }
      if (gen !== g0) throw new Error('stale');
      if (!r.ok) throw new Error(r.e);
      session = r.s; write('s', session);
      return r;
    })().finally(() => { if (logging && logging.p === p) logging = null; });
    logging = { g: g0, p };
    return p;
  }
  /* 本人の印は1時間で切れる。切れていたら、LINE の中で1回だけ開き直す。 */
  function reopen() {
    if (Date.now() - read('re', 0) < 60000) return;
    write('re', Date.now());
    if (window.liff.isInClient()) location.replace('https://liff.line.me/' + C.liff + '/try/?' + new URLSearchParams([['d', read('d', '')], ...['p', 'e', 'f', 's'].map((k) => [k, params().get(k)])].filter((q) => q[1])));
    else { if (window.liff.isLoggedIn()) window.liff.logout(); window.liff.login({ redirectUri: location.href }); }
  }

  /** アプリ型：端末の証明でセッションを取り直す。通信失敗や busy/error では dt を消さない。 */
  function resume() {
    const g0 = gen;
    if (logging && logging.g === g0) return logging.p;
    const p = (async () => {
      const sentDt = dt;
      if (!sentDt) { session = ''; write('s', null); throw new Error('auth'); }
      let r;
      try { r = await post({ op: 'resume', dt: sentDt }); } catch (e) { if (gen !== g0) throw new Error('stale'); throw e; }
      if (gen !== g0) throw new Error('stale');
      if (!r || !r.ok) {
        if (r && r.e === 'auth') {
          clearData(); on.stuck?.('auth'); throw new Error('auth');
        }
        throw new Error((r && r.e) || 'error');
      }
      session = r.s; write('s', session);
      return r;
    })().finally(() => { if (logging && logging.p === p) logging = null; });
    logging = { g: g0, p };
    return p;
  }
  const auth = () => (isApp() ? resume() : login());

  /** アプリ型：8桁の数字で端末をつなぐ。 */
  async function pair(code) {
    if (!door && starting) await starting;
    if (!door) throw new Error('door');
    const r = await post({ op: 'pair', code });
    if (r && r.dt) {
      if (!write('dt', r.dt) || read('dt', '') !== r.dt) {
        try { await post({ op: 'unpair', dt: r.dt }); } catch {}
        throw new Error('storage');
      }
      const hadDt = !!dt;
      gen++; logging = null; clearTimeout(timer); tries = 0;
      if (!hadDt) {
        queue = []; write('q', null);
        ref = {}; write('ref', null);
        lists = {}; write('newLists', null);
      }
      dt = r.dt;
      session = r.s || ''; write('s', session || null);
    }
    if (!r || !r.ok) {
      if (r && r.dt) return r;
      throw new Error((r && r.e) || 'error');
    }
    return r;
  }

  /** アプリ型：この端末の接続を切る。入口が成功を返したときだけ dt と中身を消す。 */
  async function unpair() {
    const g0 = gen, cur = dt;
    if (!cur) { clearData(); return; }
    let r;
    try { r = await post({ op: 'unpair', dt: cur }); } catch (e) { if (gen !== g0) throw new Error('stale'); throw e; }
    if (gen !== g0) throw new Error('stale');
    if (!r || r.ok !== true) throw new Error((r && r.e) || 'error');
    clearData();
  }

  /** 1つ頼む。本人確認が切れていたら、確かめ直して1回だけやり直す。 */
  async function ask(body) {
    const g0 = gen;
    try {
      if (!session) {
        const r = await auth();
        if (gen !== g0) throw new Error('stale');
        if (body.op === 'load') return r;
      }
      const s0 = session;
      let r = await post({ ...body, s: s0 });
      if (gen !== g0) throw new Error('stale');
      if (r && !r.ok && r.e === 'auth') {
        if (session === s0) { session = ''; write('s', null); }
        const l = await auth();
        if (gen !== g0) throw new Error('stale');
        r = body.op === 'load' ? l : await post({ ...body, s: session });
        if (gen !== g0) throw new Error('stale');
      }
      if (!r || r.ok !== true) throw new Error((r && r.e) || 'error');
      return r;
    } catch (e) {
      if (gen !== g0) throw new Error('stale');
      throw e;
    }
  }

  const saveQ = () => { write('q', queue.length ? queue : null); write('ref', ref); };
  const listId = (w) => lists[w] || w;
  const real = (o) => ('list' in o ? { ...o, list: listId(o.list) } : o);

  /** 列の先頭から、一度に送れるだけ。同じものへの2つめの変更は、前の答えを待つ。 */
  function head() {
    const k0 = queue[0].k;
    if (k0 !== 'change' && k0 !== 'pin' && k0 !== 'archive') return queue.slice(0, 1);
    const out = [], ids = new Set();
    for (const q of queue) {
      if (q.k !== k0 || ids.has(q.id) || out.length >= BATCH) break;
      ids.add(q.id); out.push(q);
    }
    return out;
  }

  async function send(part, g0) {
    const q = part[0];
    if (q.k === 'change') {
      const known = part.filter((p) => ref[p.id]);
      const r = known.length ? (await ask({ op: 'change', items: known.map((p) => ({ i: ref[p.id].i, l: ref[p.id].l, from: real(p.from), to: real(p.to), ...(p.y ? { y: 1 } : {}) })) })).r : [];
      return part.map((p) => { const n = known.indexOf(p); return { q: p, id: p.id, r: n < 0 ? { s: 'gone', n: null } : r[n] }; });
    }
    if (q.k === 'pin') {
      const known = part.filter((p) => ref[p.id]);
      const r = known.length ? (await ask({ op: 'pin', items: known.map((p) => ({ i: ref[p.id].i, pin: !!p.pin })) })).r : [];
      return part.map((p) => { const n = known.indexOf(p); return { q: p, id: p.id, r: n < 0 ? { s: 'gone', n: null } : r[n] }; });
    }
    if (q.k === 'archive') {
      const known = part.filter((p) => ref[p.id]);
      const r = known.length ? (await ask({ op: 'archive', items: known.map((p) => ({ i: ref[p.id].i, archive: !!p.archive })) })).r : [];
      return part.map((p) => { const n = known.indexOf(p); return { q: p, id: p.id, r: n < 0 ? { s: 'gone', n: null } : r[n] }; });
    }
    if (q.k === 'countdown') {
      const { id, rev, from, value } = q;
      const { r } = await ask({ op: 'countdown', id, rev, from, value });
      return [{ q, id, r }];
    }
    if (q.k === 'mklist') {
      const r = await ask({ op: 'mklist', name: q.name });
      if (gen !== g0) throw new Error('stale');
      if (r.list) { lists[q.temp] = r.list.i; write('newLists', lists); }
      return [{ q, list: r.list, problem: r.problem, r: { s: r.list ? 'ok' : 'refused' } }];
    }
    const body = q.k === 'add' ? { op: 'add', id: q.op, to: listId(q.to), due: q.due || undefined, titles: q.titles } : { op: 'pay', id: q.op, title: q.title, what: q.what };
    const r = (await ask(body)).r;
    return q.ids.map((id, n) => ({ q, id, r: r[n] }));
  }

  async function flush() {
    if (sending === gen || !queue.length || !door) return;
    const g0 = gen;
    sending = g0; clearTimeout(timer);
    try {
      while (queue.length) {
        if (gen !== g0) return;
        const part = head(), out = await send(part, g0);
        if (gen !== g0) return;
        tries = 0;
        out.forEach((o) => { if (o.id && o.r.n) ref[o.id] = { i: o.r.n.i, l: o.r.n.l }; });
        queue = queue.slice(part.length);
        /* うまくいかなかったものは、その続きの変更も送らない（前提が違うため）。固定(pin)・アーカイブ(archive)の失敗は他の操作を止めない */
        const lost = new Set(out.filter((o) => o.q.k !== 'pin' && o.q.k !== 'archive' && !['ok', 'same'].includes(o.r.s)).map((o) => o.id || o.q.temp));
        if (lost.size) queue = queue.filter((q) => !lost.has(q.id) && !(q.to && q.to.list && lost.has(q.to.list)));
        saveQ();
        on.result(out);
      }
      if (gen === g0) on.idle();
    } catch (e) {
      if (gen !== g0 || e.message === 'stale') return;
      if (e.message === 'bad') {
        const part = head(); queue = queue.slice(part.length); saveQ();
        on.result(part.flatMap((q) => (q.ids || [q.id]).map((id) => ({ q, id, r: { s: q.k === 'pin' || q.k === 'archive' ? 'unsupported' : 'failed', n: null } }))));
        timer = setTimeout(flush, 0);
      }
      else { on.stuck(e.message); if (!(isApp() && e.message === 'auth')) timer = setTimeout(flush, WAIT[Math.min(tries++, WAIT.length - 1)]); }
    } finally { if (sending === g0) sending = 0; }
  }

  return {
    read, write, ask, flush, goal, marked, line, inLine, isApp, pair, unpair, installUrl,
    gen: () => gen,
    hasDt: () => !!dt,
    start(h) {
      on = h;
      const p = findDoor().then((u) => { door = u; }).finally(() => { if (starting === p) starting = null; });
      starting = p;
      return p;
    },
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
