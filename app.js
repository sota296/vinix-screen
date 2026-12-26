/* 1枚画面の動き（SPEC-006）。すべての変更は op() を通り、先に画面を変えてから保存する。 */
(() => {
  const { note, M, V, S, G, E, ic, cnt, rest, TIDY, kindOf, chips, pickCal, gotRows, chain, hx, payText, kept, tells, sub, row, score, DIR, vx, streak, fin, live, late, find, name, day, dayOf, hm, md, dn, diff, yen } = View;
  const $ = (s) => document.querySelector(s), clone = (o) => JSON.parse(JSON.stringify(o));
  let again = null, told = Net.read('told', []), back, tId, lock = 0, pos = {}, redo = null, loadedAt = 0, reading = false, want = false;
  M.drafts = Net.read('draft', {});
  const keep = (k, v) => { v == null ? delete M.drafts[k] : M.drafts[k] = v; Net.write('draft', M.drafts); };
  const uid = () => 'n' + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

  /* ---- 中身 ---- */
  const fromServer = (n, id) => {
    const x = { id, t: n.t, where: n.w };
    if (n.p) x.plan = n.p; if (n.d) x.due = n.d; if (n.h) x.time = n.h; if (n.s) x.late = n.s; if (n.g) x.hint = n.g;
    if (n.c) x.done = n.c; if (n.k) x.kl = 1; if (n.r) x.rep = 1; if (n.x) x.bad = 1;
    if (n.w === 'pay') { x.what = n.n || ''; if (n.a) x.reg = n.a; if (n.y) Object.assign(x, n.y); }
    return x;
  };
  const PLACE = { home: '家', online: 'オンライン', none: '移動なし' };
  const evFrom = (e, n) => ({ id: e.id || 'ev' + n, same: e.same, t: e.t, d: dayOf(e.s), a: e.s, z: e.e, s: hm(e.s), e: hm(e.e), k: e.k || '', place: PLACE[e.k] || e.place || '', go: e.go ? hm(e.go) : '', from: e.from, back: e.back });
  /** れんぞく記録（端末に置く）。今日の分を戻したら、今日の印も消える。 */
  const mark = () => { if (!M.at || dayOf(M.at) !== M.T) return; const on = fin().length > 0; if (on === M.days.includes(M.T)) return; M.days = M.days.filter((d) => d !== M.T).concat(on ? [M.T] : []).slice(-400); Net.write('days', M.days); };
  const snap = () => { mark(); Net.write('hist', { T: M.T, h: M.hist.map((h) => ({ t: h.t, n: h.n, b: h.b, way: h.way, skip: h.skip, form: h.form, ms: h.ms, g: h.g })) }); Net.write('snap', { T: M.T, at: M.at, items: M.items, evs: M.evs, lists: M.lists, ask: M.ask }); };

  /* 日が過ぎて、日付なしに戻ったもの。リストで一度見たら、次に開いたときは出さない（LINE がすぐ読み直すことがあるので、10分は残す） */
  const saw = Net.read('saw', {}), backs = (r) => { M.back = (r.back || []).filter((b) => !(Date.now() - saw[b.i + b.d] > 6e5)).flatMap((b) => { const n = r.items.find((y) => y.i === b.i); return n ? [{ id: Net.localId(n), k: b.i + b.d }] : []; }); };
  const sawBacks = () => { if (M.tab !== 'リスト' || M.list) return; const l = M.back.filter((b) => !saw[b.k]); if (!l.length) return; l.forEach((b) => { saw[b.k] = Date.now(); }); Object.keys(saw).sort((a, b) => saw[b] - saw[a]).slice(60).forEach((k) => delete saw[k]); Net.write('saw', saw); };

  /** 全部読み直す。保存待ちがあるあいだは、終わってから読む。 */
  async function load() {
    if (reading || Net.size()) { want = true; if (Net.size()) Net.flush(); return; }
    reading = true; want = false; M.loading = true; M.T = dayOf(Date.now()); redraw();
    const evs = Net.ask({ op: 'events' }).then((r) => { if (r.ev) { M.evs = r.ev.map(evFrom); M.ask = r.ask; } return !!r.ev; }, () => false);
    try {
      const r = await Net.ask({ op: 'load' });
      if (Net.size()) want = true; // 読んでいるあいだに変えたものがある。古い中身で上書きしない
      else {
        const held = new Set(M.items.filter((x) => x.hold).map((x) => x.id));
        M.items = r.items.map((n) => { const x = fromServer(n, Net.localId(n)); if (x.done && held.has(x.id)) x.hold = true; return x; });
        M.lists = r.lists; backs(r); if (M.list && !M.lists.some((l) => l.i === M.list)) M.list = null;
        if (M.sel) { M.sel = new Set([...M.sel].filter(find)); }
        Net.keepRefs(new Set(M.items.map((x) => x.id).concat(M.hist.flatMap((h) => h.b.map((q) => q[0])))));
        M.T = r.today; M.at = r.now; M.offline = false; M.stop = ''; loadedAt = Date.now(); mark();
        if (r.noInbox || r.noPay) toast(`Google タスクに「${r.noInbox ? 'Inbox' : '精算'}」のリストが見つからないモ〜〜`, '', 12000);
      }
    } catch (e) { stuck(e.message); }
    M.loading = false; reading = false;
    if (M.sh?.i && !find(M.sh.i.split(',')[0])) hide();
    redraw(); evs.then((ok) => { snap(); redraw(); toPlace(ok ? 'この予定は、もう終わったか変わったみたいだモ〜〜' : 'つながらなくて、場所の画面を開けなかったモ〜〜'); });
    if (want) load();
  }
  const WHY = { auth: 'ご本人か確かめられなかったモ〜〜。LINE から開き直してほしいモ〜〜。', stopped: 'VINIX がいま止まっているモ〜〜。', door: 'LINE のメニューから開いてほしいモ〜〜。' };
  function stuck(why) { M.stop = WHY[why] || ''; M.offline = !M.stop && why !== 'busy'; M.waiting = Net.size(); redraw(); }

  /* ---- 描く ---- */
  /* 保存の答えなど、うしろで起きた変化を描く。指が触れているあいだは待つ（押したボタンが入れかわって、押せなくなるため）。 */
  let touching = false, later = false, shown = '', wide = '', bye = 0;
  const redraw = () => { if (touching || gliding || Fx.busy()) later = true; else if (!M.sh) draw(); };
  let tEnd; document.addEventListener('pointerdown', () => { clearTimeout(tEnd); touching = true; }, true); // すぐつかみ直したときに、前の指の「離した」で描き直さない
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { clearTimeout(tEnd); tEnd = setTimeout(() => { touching = false; if (later) { later = false; redraw(); } }, 420); }, true);
  /* LINE は開いてすぐ1回、画面を読み直すことがある。どこを見ていたかを覚えて、続きから出す。 */
  const goal = Net.goal(), UI = 'vinix.ui', keepUi = () => { try { sessionStorage.setItem(UI, JSON.stringify({ at: Date.now(), go: goal.key, tab: M.tab, span: M.span, tidy: M.tidy, mode: M.mode, list: M.list, sh: M.sh?.n === 'add' ? (M.sh.w === 'pay' ? 'pay' : 'add') : null })); } catch { /* 覚えられなくても動く */ } };
  const lastUi = () => { try { const u = JSON.parse(sessionStorage.getItem(UI)); return u && u.go === goal.key && Date.now() - u.at < 60000 ? u : null; } catch { return null; } };
  /** VINIX の一言を、先の3つまで足しておく。順番はくじ引きで、全部をひとまわりするまで同じものは出さない。 */
  function pick(go) {
    const all = kept().map((x) => x.id), pos = () => tells().filter((q) => q.n < M.ti).length; let bag = [];
    if (go && tells().some((q) => q.n > M.ti)) M.ti = tells().find((q) => q.n > M.ti).n;
    while (all.length && tells().length < (all.length > 1 ? pos() + 4 : 1)) {
      const last = M.tells.at(-1), ahead = M.tells.slice(M.ti); bag = all.filter((i) => !told.includes(i) && !ahead.includes(i));
      if (!bag.length) { told = []; bag = all.filter((i) => i !== last && !ahead.slice(1 - all.length).includes(i)); } if (!bag.length) bag = all.filter((i) => i !== last);
      M.tells.push(bag[Math.floor(Math.random() * bag.length)]);
    }
    const now = tells()[pos()] || tells().at(-1); if (!now) return; M.ti = now.n;
    told = told.filter((q) => q !== now.x.id).concat(now.x.id).slice(-200); Net.write('told', told);
  }
  /* 払って止まったところを、いまの一言にする。止まるまでは描き直さない。 */
  let gliding = 0; const step = (r) => (r.children[1] ? r.children[1].offsetLeft - r.children[0].offsetLeft : 1);
  const reel = () => { const r = $('.reel'); if (r) r.scrollLeft = Math.max(0, tells().findIndex((q) => q.n === M.ti)) * step(r); };
  const rested = () => {
    gliding = 0; const r = $('.reel'), q = r && tells()[Math.round(r.scrollLeft / step(r))];
    if (q && q.n !== M.ti) { M.ti = q.n; const n = r.children.length; pick(); const a = document.createElement('div'); a.innerHTML = V[M.tab](); [...a.querySelectorAll('.bub')].slice(n).forEach((e) => r.append(e)); shown = a.innerHTML; Fx.nod($('.tell .vx')); }
    if (later) { later = false; redraw(); }
  };
  let nums = {}; // 前に出していた数。変わったときだけ動かす
  function draw(t) {
    keepUi(); if (t) wide = '';
    if (M.tab === 'リスト' && !M.list && (t || !tells().some((q) => q.n === M.ti) || tells().at(-1).n === M.ti)) pick(t);
    const v = $('#view'), y = v.scrollTop, ae = document.activeElement, fk = v.contains(ae) && ae.dataset.a && `[data-a="${ae.dataset.a}"][data-v="${CSS.escape(ae.dataset.v || '')}"]`, qv = $('#q')?.value, o = $('details')?.open, typing = ae?.id === 'q';
    const html = V[M.tab](); if (html !== shown || t) { v.innerHTML = shown = html; reel(); } if (o && $('details')) $('details').open = true; v.scrollTop = t ? 0 : y;
    if (!t && $('#q')) { if (qv) { $('#q').value = qv; search(); } if (typing) $('#q').focus({ preventScroll: true }); }
    if (fk) v.querySelector(fk)?.focus({ preventScroll: true });
    sawBacks(); const n = rest(), bk = M.sel && M.tab === '整理';
    $('#bulk')?.remove(); $('nav').style.display = $('#add').style.display = bk ? 'none' : '';
    if (bk) {
      const i = E([...M.sel].join(','));
      $('#tabs').insertAdjacentHTML('beforeend', `<div id="bulk"><button data-a="sheet" data-v="date" data-i="${i}">日付</button><button data-a="sheet" data-v="pick" data-i="${i}">リストへ</button><button data-a="bdone" data-i="${i}">完了</button><button class="red" data-a="del" data-i="${i}">削除</button></div>`);
      if (!M.sel.size) $('#bulk').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    }
    const nav = $('nav'), tabs = ['今日', '整理', 'リスト', '精算'];
    if (!nav.firstChild) nav.innerHTML = '<b></b>' + ['today', 'tidy', 'list', 'yen'].map((i, k) => `<button data-a="tab" data-v="${tabs[k]}">${ic(i)}${tabs[k]}</button>`).join('');
    nav.style.setProperty('--at', tabs.indexOf(M.tab));
    nav.querySelectorAll('button').forEach((x) => (x.dataset.v === M.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
    const em = nav.querySelector('em');
    if (!n) em?.remove(); else if (!em) { nav.children[2].insertAdjacentHTML('beforeend', `<em aria-label="${n}件">${n}</em>`); Fx.pop(nav.querySelector('em')); } else if (em.textContent !== String(n)) { em.textContent = n; em.setAttribute('aria-label', n + '件'); Fx.pop(em); }
    v.querySelectorAll('.chk input').forEach((x) => { x.checked = !!find(x.dataset.v)?.done; });
    const cs = [...document.querySelectorAll('nav em,#view .seg span,#view .money [data-n]')], old = nums; nums = {};
    cs.forEach((e) => { const k = e.closest('nav') ? 'nav' : M.tab + [...e.closest('.seg,.money').querySelectorAll('span,[data-n]')].indexOf(e), x = nums[k] = +(e.dataset.n ?? e.textContent), o = old[k]; if (o === undefined || o === x) return; e.dataset.n ? Fx.roll(e, o, x, yen) : Fx.pop(e); });
    const g = v.querySelector('.gauge b'); if (g) { if (wide && wide !== g.style.width) Fx.bar(g, wide); wide = g.style.width; }
  }
  const hush = () => { clearTimeout(tId); $('#toast').hidden = true; };
  /* 絵と大きい1行目に結果、小さい2行目にどれのことか（View.note）。場所はどのタブでも同じ。 */
  const toast = (m, b, ms = 6000) => {
    const t = $('#toast'); t.innerHTML = `${note(m)}${b ? hx(b) : ''}`; t.hidden = false; Fx.rise(t); clearTimeout(tId); tId = setTimeout(hush, b === UN && M.tab === '整理' && M.mode === 'one' ? 4000 : ms);
  };
  const UN = '<button data-a="undo" data-v="0">元に戻す</button>', ALL = '<button data-a="undo" data-v="0" data-f="g">まとめて戻す</button>';

  const drawSheet = (stay) => {
    const [t, b] = S[M.sh.n](M.sh.i ? find(M.sh.i.split(',')[0]) : undefined, M.sh.i || ''), s = $('#sheet');
    s.innerHTML = `<header><i class="grip"></i><h2 id="sh" tabindex="-1">${E(t)}</h2><button class="x" data-a="hide" aria-label="閉じる">${ic('x')}</button></header>${b}${b.includes('class="foot"') ? '' : '<div style="height:calc(24px + env(safe-area-inset-bottom,0px))"></div>'}`;
    if (!stay) { s.style.transform = ''; s.style.animation = 'none'; s.offsetWidth; s.style.animation = ''; s.scrollTop = 0; $('#sh').focus({ preventScroll: true }); }
  }, reguide = () => { if (M.sh?.n === 'help') drawSheet(1); };
  const open = (n, i, w, quiet) => {
    let k; if (n.startsWith('trip:')) { [, k] = n.split(':'); i = n.slice(6 + k.length); n = 'trip'; }
    const x = i ? find(i.split(',')[0]) : undefined;
    if (i && !x) return draw();
    if (n === 'pay' && !i) { n = 'add'; w = 'pay'; }
    if (!M.sh) back = document.activeElement;
    const d = M.drafts.add, ok = (v) => v === 'inbox' || v === 'my' || M.lists.some((l) => l.i === v);
    M.sh = { n, i, k, text: d?.t || '', w: w || (M.tab === 'リスト' && M.list) || (ok(d?.w) ? d.w : 'inbox'), plan: d?.plan >= M.T ? d.plan : '', dl: d?.dl >= M.T ? d.dl : '', got: [], fix: null, pick: '', open: -1, f: x ? { ...x } : { dir: '', who: '', what: '', put: '', ...M.drafts.pay } };
    if (n === 'date' || n === 'ddate') { const o = i.includes(',') ? {} : x, dd = M.drafts['task' + i]?.due ?? o.due; M.sh.side = n === 'date' ? 'plan' : 'due'; M.sh.v0 = { plan: o.where === 'my' && o.plan >= M.T ? o.plan : '', due: dd >= M.T ? dd : '' }; M.sh.v = { ...M.sh.v0 }; }
    clearTimeout(bye); $('#shade').classList.remove('bye'); $('#shade').hidden = false; for (const s of ['#view', '#tabs']) $(s).inert = true;
    hush(); drawSheet(); Fx.mons(); $('#sheet').dataset.d = ''; $('#sheet').classList.remove('pick'); $('#sheet').classList.toggle('low', n === 'add'); if (n === 'add') words(); if ($('#amt')) form();
    /* ＋を押したら、そのまま書きはじめられるように、同時にキーボードを出す */
    if (n === 'add' && !quiet) field()?.focus({ preventScroll: true }); keepUi();
  };
  /** 知らせの［場所を決める］から来たとき、その予定の画面を開く。none：予定を読み終えても見つからないときに言うこと */
  const toPlace = async (none) => { const g = goal.place; if (!g || g.done) return; const x = await Net.marked(M.evs, g.e); if (g.done || (!x && !none)) return; g.done = 1; if (!x) return toast(none, '', 12000); if (M.sh) return; hush(); open(g.f ? `trip:${g.f}:${x.id}` : 'place', x.id); if (g.same && M.sh) { M.sh.same = 1; drawSheet(1); } };
  const hide = (e) => { const got = M.sh?.got?.length, sd = $('#shade'); if (got && e !== false) said(); sd.classList.add('bye'); clearTimeout(bye); bye = setTimeout(() => { sd.hidden = true; $('#sheet').innerHTML = ''; }, 210); M.sh = null; keepUi(); for (const s of ['#view', '#tabs']) $(s).inert = false; if (back?.isConnected) back.focus?.({ preventScroll: true }); };
  /** いま書く欄 */
  const field = () => $(M.sh.w === 'pay' ? '#who' : '#ad');
  /** 続けてやったひとまとまりの件数 */
  const lot = (g) => [...new Set(M.hist.filter((x) => x.g === g).map((x) => x.n.t))].join('、'), many = (g) => new Set(M.hist.filter((x) => x.g === g).flatMap((x) => x.b.map((q) => q[0]))).size;
  /** 追加を閉じたとき：まとめて知らせて、まとめて戻せる */
  const said = () => { Fx.check(); const h = M.hist[0]; if (h?.run === 'add') { const n = many(h.g); toast(n > 1 ? { i: 'plus', a: `${n}件を追加`, t: lot(h.g) } : h.n, n > 1 ? ALL : UN); } };
  const addKeep = () => { if (M.sh.fix) return; const t = $('#ad').value; keep('add', t ? { t, w: M.sh.w === 'pay' ? 'inbox' : M.sh.w, plan: M.sh.plan, dl: M.sh.dl } : null); };
  /* 「今日 牛乳を買う」「明日 …」：先頭の言葉と空白を、やる日として読む。札を押すと、書いたとおりの文字に戻る。 */
  const DAY = /^(今日|明日)[ \u3000\t]+(\S.*)$/;
  const line = () => { const s = $('#ad').value.trim().replace(/\s*\n\s*/g, ' '), m = !M.sh.raw && DAY.exec(s); return m ? { t: m[2], day: m[1], plan: m[1] === '今日' ? M.T : day(1) } : { t: s }; };
  /** 札と行き先の印を、いまの中身に合わせる。書く欄には触れない（キーボードを閉じないため）。 */
  let was = '';
  const words = () => {
    const s = M.sh; if (!$('#ad')) return;
    if (s.raw && !DAY.test($('#ad').value.trim())) s.raw = false;
    const pay = s.w === 'pay', a = line(), w = !pay && a.day ? 'my' : s.w, sw = $('#ak .sw'), ch = $('#ch'), html = pay ? was : chips(w, a.day ? a.plan : s.plan, s.dl), c = $('#cal');
    $('#sheet').classList.toggle('pick', !!s.pick); if (c.hidden === !!s.pick) { c.hidden = !s.pick; if (s.pick) Fx.page(c, 1); } c.innerHTML = s.pick ? pickCal(s, a.day ? a.plan : s.plan) : ''; Fx.mons();
    [...sw.querySelectorAll('button')].forEach((b, k) => { const on = b.dataset.v === kindOf(w); b.setAttribute('aria-pressed', on); if (on) sw.style.setProperty('--at', k); });
    if (html !== was || !ch.firstChild) { const x = ch.scrollLeft, k = ch.dataset.k; ch.innerHTML = was = html; ch.dataset.k = w + s.pick; ch.scrollLeft = k === ch.dataset.k ? x : 0; if (k !== ch.dataset.k) Fx.page(ch, 1); const on = !s.pick && ch.querySelector('[aria-pressed=true]:last-of-type'); if (on) ch.scrollLeft = 999; if (a.day && !s.pick) Fx.pop(ch.querySelector('[aria-pressed=true]')); }
    $('#fa').classList.toggle('fix', !!s.fix && !pay); $('#fp').classList.toggle('fix', !!s.fix && pay); $('#got').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === s.fix));
  };
  const bad = (m, f) => { if ($('#er')) { $('#er').textContent = m; if (m && f) Fx.shake($('#er')); } if (f && $(f)) $(f).focus(); };

  /** 精算：書いたことを覚えて、印を合わせる。ボタンの文は変えない。 */
  const form = () => {
    const f = M.sh.f; Object.assign(f, { who: $('#who').value, what: $('#what').value, put: $('#amt').value }); if (!M.sh.i && !M.sh.fix) keep('pay', { dir: f.dir, who: f.who, what: f.what, put: f.put });
    document.querySelectorAll('#sheet [data-a=dir]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === f.dir)); const d = $('#sheet .sw.dir'); d.style.setProperty('--at', f.dir === '支払い' ? 1 : 0); d.dataset.d = f.dir; $('#sheet').dataset.d = f.dir; $('#sheet .yen i').textContent = f.dir && f.put.trim() ? (f.dir === '請求' ? '+' : '−') : '';
    $('#sheet .un').setAttribute('aria-pressed', !f.put.trim());
    const g = $('#sheet .go[data-a=pay]'), sig = [f.dir, f.who, f.what, f.put].join('\n'); if (g) { M.sh.sig ??= sig; g.disabled = sig === M.sh.sig; } // 直していないうちは、保存は押せない
  };
  const fill = (f) => { Object.assign(M.sh.f, f); $('#who').value = f.who; $('#what').value = f.what; $('#amt').value = f.put; form(); };

  /* ---- 変える ---- */
  const st = (x) => (!x ? { deleted: true } : { deleted: false, list: x.where, title: x.t, due: x.plan || '', deadline: x.due || '', done: !!x.done, ...(x.where === 'pay' ? { what: x.what || '' } : {}) });
  /** 前と後のちがいだけを、保存の列に入れる形にする */
  const change = (id, a, b) => {
    const p = st(a), q = st(b), from = {}, to = {};
    (p.deleted !== q.deleted ? ['deleted'] : Object.keys(q)).forEach((k) => { if (p[k] !== q[k]) { from[k] = p[k]; to[k] = q[k]; } });
    /* 消すときは、名前・やる日・完了がこちらの知っているとおりかも確かめてもらう（Google や LINE で変わったものを消さない） */
    if (to.deleted) for (const k of ['title', 'due', 'done']) if (k !== 'title' || (p.title && p.title.trim() === p.title && p.title.length <= 500 && !/[\r\n]/.test(p.title))) from[k] = to[k] = p[k];
    return Object.keys(to).length ? [{ k: 'change', id, from, to, ...(b?.wish && to.due ? { y: 1 } : {}) }] : []; // y：一言から日を決めた印。日が過ぎたら元のリストへ戻る
  };
  const restore = (l) => l.forEach(([id, x]) => {
    const k = M.items.findIndex((y) => y.id === id);
    if (!x) { if (k >= 0) M.items.splice(k, 1); return; }
    const o = clone(x); delete o.hold;
    if (k >= 0) M.items[k] = o; else M.items.push(o);
  });
  const now = (ids) => ids.map((id) => { const x = M.items.find((y) => y.id === id); return [id, x ? clone(x) : null]; });
  const stopped = () => { if (!M.offline && !M.stop) return false; if (M.sh && $('#er')) bad('つながらなくて、入れられなかったモ〜〜。書いたものは残っています。'); else { if (M.sh) hide(); toast('つながらなくて、変えられなかったモ〜〜'); } draw(); return true; };
  /** ids: 変えるもの。fn: 画面の中身を変える。extra: 先に送るもの（追加・精算・新しいリスト） */
  const op = (msg, ids, fn, extra, where = 'right', stay = false) => {
    if (stopped()) return false;
    const b = now(ids), had = new Set(M.items.map((x) => x.id)), one = M.sh || (M.tab === '整理' && M.mode === 'one');
    fn();
    if (M.sel) M.sel = null; if (ids.length === 1) keep('task' + ids[0]);
    M.items.forEach((x) => had.has(x.id) || b.push([x.id, null]));
    const h = { n: msg, t: `${msg.t}　${msg.a}`, b, extra, way: where, ms: Date.now() }; M.redo = null;
    M.hist.unshift(h); M.hist.length = Math.min(M.hist.length, 60);
    if (M.sh && !stay) hide(false);
    Net.push([].concat(extra || []).concat(ids.flatMap((id, n) => change(id, b[n][1], M.items.find((x) => x.id === id)))));
    const next = extra && !ids.length ? () => {} : Fx.card(where); M.front = null; // 追加は、後ろの札を動かさない
    if (!b.length) M.hist.shift(); // 新しいリストだけのときは、戻すものがない
    snap(); draw(); if (!stay) toast(msg, b.length ? UN : ''); if (one && M.tab === '整理') { if (!stay) Fx.buzz(10); next(); if (where === 'right' && !extra) { if (!cnt(G[M.tidy]())) Fx.party(); } }
    if (one && !stay) lock = performance.now() + 450; // 画面が入れかわった直後は、二度押しを受けない
    return true;
  };
  /** 履歴の c 番目たちを、新しい順に戻して、Google にも送る */
  const roll = (c) => {
    const l = c.sort((a, b) => a - b).map((j) => M.hist[j]), all = [...new Set(l.flatMap((g) => g.b.map((q) => q[0])))], a = now(all);
    M.hist = M.hist.filter((g) => !l.includes(g)); l.forEach((g) => { restore(g.b); if (g.skip) M.skip = M.skip.filter((i) => i !== g.skip); });
    const z = now(all); Net.push(a.flatMap(([id, x], n) => change(id, x, z[n][1]))); snap(); return { l, a, z };
  };
  const title = (x) => (x.where === 'pay' && x.who ? [x.who, x.what].filter(Boolean).join('　') : x.t);
  const at = (x) => (x.where !== 'my' ? name(x.where) : x.plan ? dn(x.plan) : late(x) ? '遅れているもの' : '日付なし');
  /** 戻した結果を、3つに分けて言う：何をした・どれを・どこからどこへ。ab は [戻す前, 戻した後] */
  const told2 = (ab, skip) => {
    const n = ab.length, [x, y] = ab[0] || [], t = skip ? skip.t : ab.map(([p, q]) => title(q || p)).join('、'), all = (f) => ab.every(([p, q]) => p && q && f(p) === f(x) && f(q) === f(y)) && f(x) !== f(y), arrow = (f) => `<s>${E(f(x))}</s><i>→</i><b>${E(f(y))}</b>`;
    const say = (a, w = '') => ({ i: 'undo', a, t: (n > 1 ? n + '件　' : '') + t, w }); if (skip) return say('スキップをやめた');
    if (ab.every((q) => !q[1])) return say('追加をやめた'); if (ab.every((q) => !q[0])) return say('削除をやめた', n > 1 ? '' : `<b>${E(at(y))}</b>にあります`);
    const dl = (q) => (q.due ? '期限 ' + dn(q.due) : '期限なし');
    for (const f of [(q) => (q.done ? '完了' : '未完了'), at, dl, ...(n < 2 ? [(q) => (q.where === 'pay' ? [DIR[q.dir], q.amt == null ? '未定' : yen(q.amt)].join(' ') : q.t)] : [])]) if (all(f)) return say('元に戻した', arrow(f));
    return say('元に戻した');
  };
  const toast2 = (n, b) => toast(n, b, M.tab === '整理' && M.mode === 'one' ? 5000 : 8000);
  /** 戻したのを取り消す。次に何かを変えるまで、直前の1回だけ。 */
  const redoIt = () => {
    const r = M.redo; if (!r) return hush(); if (stopped()) return; M.redo = null; const b = now(r.a.map((q) => q[0])); restore(r.a); r.l.forEach((g) => { if (g.skip) M.skip.push(g.skip); });
    M.hist = r.l.concat(M.hist); M.front = null; Net.push(b.flatMap(([id, x], n) => change(id, x, r.a[n][1]))); snap(); if (M.sh) hide(); draw(); const y = r.a.length === 1 && r.a[0][1]; toast2({ i: 'undo', a: '戻すのをやめた', t: r.n.t, w: y && !y.done ? `<b>${E(at(y))}</b>のままです` : '' }, '');
  };
  /** k番目の操作を戻す。同じものをあとで変えていたら、それも一緒に、新しい順に戻す。 */
  const undo = (v, e) => {
    const k = +v || 0; if (!M.hist[k]) return; const h = M.hist[k], lot = e?.dataset.f === 'g' && h.g; // g：続けてやったひとまとまり
    const c = lot ? [...new Set(M.hist.flatMap((x, j) => (x.g === h.g ? chain(j) : [])))] : chain(k);
    if (c.length > 1 && !lot && e?.dataset.f !== 'all') { M.sh.open = M.sh.open === k ? -1 : k; const y = $('#sheet').scrollTop; drawSheet(1); $('#sheet').scrollTop = y; return; }
    if (stopped()) return;
    const seen = new Set([...document.querySelectorAll('#view [data-id]')].map((x) => x.dataset.id)), ids = h.skip ? [h.skip] : h.b.map((q) => q[0]), { l, a, z } = roll(c);
    const say = told2(a.map((q, n) => [q[1], z[n][1]]), h.skip && l.length < 2 ? find(h.skip) : null);
    const hn = h.n || { i: 'undo', a: h.t, t: '' }; M.redo = { n: l.length > 1 ? { ...hn, t: `${hn.t} など${l.length}つ` } : hn, l, a };
    /* 整理では、戻した札をいちばん前に出し、出ていった方から帰らせる */
    const at = M.tab === '整理' && M.mode === 'one' && [M.tidy, ...TIDY].find((k) => G[k]().some((x) => x.id === ids[0] && !x.done)); if (at) { M.tidy = at; M.front = ids[0]; }
    if (M.sh) hide(); draw(); if (at) Fx.back(h.way); else Fx.home(ids.filter((i) => !seen.has(i)).map((i) => $(`#view [data-id="${CSS.escape(i)}"]`)));
    again = l.length > 1 ? null : h.form; toast2(say, again ? '<button data-a="again">書き直す</button>' : '<button data-a="redo">戻さない</button>'); Fx.glow(ids.map((i) => $(`#view [data-id="${CSS.escape(i)}"]`)));
  };

  /* 保存の答え。うまくいかなかったものは、Google の今の中身に合わせて、わけを伝える。 */
  const SAY = { has_children: '中に小さなタスクがあるので、ここでは動かせないモ〜〜', klms: 'K-LMS の課題なので、そこは変えられないモ〜〜', repeat: 'くり返しのタスクなので、Google タスクで変えてほしいモ〜〜', recurrence: 'くり返しのタスクなので、Google タスクで変えてほしいモ〜〜', assigned: 'ほかの場所から来たタスクなので、動かせないモ〜〜', nolist: '入れる先のリストが見つからないモ〜〜' };
  function result(out) {
    const no = out.filter((o) => !['ok', 'same'].includes(o.r.s));
    out.forEach((o) => {
      if (o.list) { M.lists = M.lists.map((l) => (l.i === o.q.temp ? o.list : l)); M.items.forEach((x) => { if (x.where === o.q.temp) x.where = o.list.i; }); M.hist.forEach((h) => h.b.forEach((q) => { if (q[1]?.where === o.q.temp) q[1].where = o.list.i; })); if (M.list === o.q.temp) M.list = o.list.i; }
      if (!o.id || Net.pending(o.id)) return;
      const k = M.items.findIndex((x) => x.id === o.id);
      if (o.r.n) { const x = fromServer(o.r.n, o.id); if (k >= 0) { if (M.items[k].hold && x.done) x.hold = true; M.items[k] = x; } else M.items.push(x); } else if (k >= 0 && no.includes(o)) M.items.splice(k, 1);
    });
    M.offline = false; M.stop = '';
    if (no.length) {
      const o = no[0], w = o.r.s, ids = no.map((x) => x.id), h = M.hist.find((x) => x.b.some((q) => ids.includes(q[0])));
      M.redo = null; if (h) M.hist = M.hist.filter((x) => !x.b.some((q) => ids.includes(q[0])));
      const again = ['failed', 'partial'].includes(w), text = o.q.k === 'add' ? no.map((x) => x.q.titles[x.q.ids.indexOf(x.id)]).join('\n') : '';
      if (text && w !== 'unknown' && !M.drafts.add) keep('add', { t: text, w: o.q.to, plan: o.q.due || '' });
      if (o.q.k === 'pay' && w !== 'unknown') keep('pay', o.q.form);
      redo = again && o.q.k === 'change' ? { t: '変えた', c: no.map((x) => [x.id, x.q.to]) } : null;
      want = true;
      const er = (m, b, ms) => { const [p, ...q] = m.split('。'), who = no.map((x) => find(x.id)?.t || (x.q.titles ? x.q.titles[x.q.ids.indexOf(x.id)] : x.q.title || x.q.name)).filter(Boolean); toast({ i: 'bad', a: p, t: [who.length > 1 ? `${who[0]} ほか${who.length - 1}件` : who[0], q.join('。')].filter(Boolean).join('　') }, b, ms); };
      er(o.problem ? o.problem.replace(/🐮/g, '').replace(/\n/g, '') : SAY[o.r.why] || (w === 'conflict' ? 'ほかで変わっていたので、いまの中身に合わせたモ〜〜' : w === 'gone' ? 'もう Google タスクにないモ〜〜' : w === 'unknown' ? '入ったか確かめられなかったモ〜〜。一覧を見てほしいモ〜〜' : o.q.k === 'change' ? '保存できなくて、いまの中身に合わせたモ〜〜' : '入れられなかったモ〜〜。書いたものは残っています'), redo ? '<button data-a="retry">もう一度</button>' : o.q.k !== 'change' && w === 'failed' ? `<button data-a="sheet" data-v="${o.q.k === 'pay' ? 'pay' : 'add'}">もう一度</button>` : '', 20000);
      if (M.sh?.i && !find(M.sh.i.split(',')[0])) hide();
    }
    snap(); redraw();
  }
  const idle = () => { M.waiting = 0; if (want) load(); else redraw(); };

  /* 書きかけの名前や期限は、ほかのボタンを押したときも一緒に保存する */
  const take = (x) => { const d = M.drafts['task' + x.id]; if (!d || x.kl || x.rep) return; if (d.t.trim()) x.t = d.t.trim(); if (d.due && (d.due >= M.T || d.due === x.due)) x.due = d.due; else if (!d.due) delete x.due; };
  const nm = (a) => (a.length > 1 ? a.length + '件　' : '') + a.map((i) => M.drafts['task' + i]?.t.trim() || title(find(i))).join('、');
  const setPlan = (i, v, f = 'plan', wish) => {
    if (v && v < M.T) return bad('今日より前の日は選べないモ〜〜');
    const a = i.split(',').filter(find), d = v && (diff(v) < 2 ? dn(v) : md(v)); if (!a.length) return draw();
    op({ i: v ? { d: v } : 'none', a: !v ? '日付なし' : f === 'due' ? `期限 ${d}` : d, t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); if (wish) x.wish = 1; x.where = 'my'; if (v) x[f] = v; else delete x[f]; if (f === 'plan') delete x.late; delete x.done; delete x.hold; delete x.hint; }));
  };
  /** カレンダーで選んだ、やる日と期限をまとめて入れる。変えたほうだけを書きかえる */
  const setDays = (i, v, v0, wish) => {
    const a = i.split(',').filter(find), P = v.plan !== v0.plan, D = v.due !== v0.due, d = (k) => (diff(v[k]) < 2 ? dn(v[k]) : md(v[k])), n = nm(a); if (!a.length) return draw(); if (!D) return setPlan(i, v.plan, 'plan', wish);
    const end = v.due ? `期限 ${d('due')}` : '期限なし', on = P ? v.plan : v.due;
    op({ i: on ? { d: on } : 'none', a: !P ? end : v.plan ? d('plan') : '日付なし', x: P ? end : '', t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); if (wish && v.plan) x.wish = 1; if (v.due) x.due = v.due; else delete x.due; if (P) { delete x.late; if (v.plan) x.plan = v.plan; else delete x.plan; } if (P || v.due) x.where = 'my'; for (const k of ['done', 'hold', 'hint']) delete x[k]; }));
  };
  const toList = (x, w) => { x.where = w; for (const k of ['due', 'plan', 'late', 'hint', 'done', 'hold']) delete x[k]; if (!x.kl) delete x.time; };
  /* 完了した行は、この画面を離れるまでその場に残す（下の行がずれて、押しまちがえるのを防ぐ） */
  const settle = () => M.items.forEach((x) => { delete x.hold; });
  /** 今日の分が全部終わった。その日の1回目は大きく祝い、2回目からは紙吹雪だけ。 */
  const party = () => {
    if (score().left || M.sh) return;
    Fx.party();
    if (Net.read('fest', '') === M.T) return;
    Net.write('fest', M.T); hush();
    const f = document.createElement('div'), { n } = streak(), d = fin().length, more = rest(); f.id = 'fest'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-labelledby', 'ft');
    f.innerHTML = `<div class="fest"><h1 id="ft">今日の分、<br>ぜんぶ終わったモ〜〜！</h1>${vx('joy')}<div class="g2"><div class="stat s1"><small>終わった</small><b>${d}</b></div><div class="stat s2"><small>れんぞく</small><b>${n}</b></div></div>${more ? `<p>あと${more}件、整理するモ〜〜？</p>` : ''}</div>${more ? '<button class="btn go" data-a="festgo">整理する</button><button class="btn" data-a="fest">今日はおしまい</button>' : '<button class="btn go" data-a="fest">つづける</button>'}`;
    $('#phone').append(f); for (const s of ['#view', '#tabs']) $(s).inert = true; f.querySelectorAll('.stat b').forEach((b, k) => Fx.count(b, [d, n][k])); f.querySelector('button').focus({ preventScroll: true });
  };
  const finish = (a) => {
    a = a.filter(find); if (!a.length) return draw();
    const xs = a.map(find), left = score().left, pay = xs[0].where === 'pay', h0 = M.hist[0], m = h0?.run === true && !pay && !$('#toast').hidden && performance.now() - h0.at < 8000;
    if (!op({ i: 'ok', a: pay ? '精算ずみ' : xs.length > 1 ? `${xs.length}件完了` : '完了', t: xs.length > 1 ? xs.map(title).join('、') : nm(a) }, a, () => xs.forEach((x) => { if (a.length === 1) take(x); x.done = hm(Date.now()); if (M.mode !== 'one' || M.tab !== '整理') x.hold = true; }), undefined, 'right')) return;
    if (M.tab !== '整理' || M.mode !== 'one') { const r = a.map((i) => $(`#view [data-id="${CSS.escape(i)}"]`)), n = Fx.win(); r.forEach((e) => Fx.done(e, n)); }
    if (!pay && M.tab === '今日' && left && !score().left) setTimeout(party, 650);
    const h = M.hist[0]; h.run = !pay; h.at = performance.now();
    h.g = m ? h0.g : uid(); if (m) { snap(); toast({ i: 'ok', a: `${many(h.g)}件完了`, t: lot(h.g) }, ALL); }
  };

  /* ---- 予定の場所。地図で調べるので、答えを待ってから変える ---- */
  async function place(x, body, said) {
    if (stopped()) return;
    const s = M.sh, bs = [...$('#sheet').querySelectorAll('button:not(.x)')]; bs.forEach((b) => { b.disabled = true; }); bad('調べているモ〜〜');
    let r; try { r = await Net.ask({ op: 'place', e: x.id, ...body }); } catch (e) { r = { status: 'failed' }; }
    const here = M.sh === s; if (here) { bs.forEach((b) => { b.disabled = false; }); bad(''); }
    if (r.status === 'saved') {
      keep('place' + x.id); if (here) hide();
      const go = (r.travels || []).find((t) => t.way === 'go');
      toast({ i: 'pin', a: body.k === 'undecided' ? '場所は未定' : said(r.name), x: body.k !== 'undecided' && go ? `${hm(go.start)} 出発` : '', t: x.t, w: r.again && body.k === 'undecided' ? '前の日にもう一度聞きます' : r.later ? '移動は、1時間以内にカレンダーに入ります' : '' });
      return load();
    }
    if (!here) return r.status === 'failed' && toast('場所を保存できなかったモ〜〜');
    if (r.status === 'choose') { $('#opt').innerHTML = `<span class="lab">どれモ〜〜？</span><div style="display:grid;gap:10px">${r.options.map((o, n) => `<button class="btn" data-a="opt" data-v="${n}" data-i="${E(x.id)}">${E(o.name)}<small class="meta">${E(o.address)}</small></button>`).join('')}</div>`; s.said = said; s.body = body; return; }
    bad(r.status === 'notfound' ? 'その場所は見つからなかったモ〜〜。町の名前もつけてほしいモ〜〜' : r.status === 'old' ? 'この予定は、変わったか終わっているモ〜〜' : 'つながらなくて、入れられなかったモ〜〜。書いたものは残っています。');
  }

  /* 選んでいる印が、前の場所からすべって移る */
  const slide = (was, w = $('#sheet .sw') || $('#view .sw')) => { if (!w || was == null) return; const to = w.style.getPropertyValue('--at'); w.style.setProperty('--at', was); w.offsetWidth; w.style.setProperty('--at', to); };

  /** 行き先を変える。先に新しい欄へ移ってから、前の欄を隠す（キーボードを閉じないため）。 */
  const show = (v) => {
    const s = M.sh, typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName), from = s.w === 'pay'; s.w = v; const to = v === 'pay', a = $(to ? '#fp' : '#fa'), b = $(to ? '#fa' : '#fp');
    a.hidden = false; if (typing) field().focus({ preventScroll: true }); b.hidden = true; if (from !== to) Fx.page(a, to ? 1 : -1); bad(''); words(); keepUi();
  };
  /** 1件入ったあと：上に積んで、続けて書けるようにする。履歴には1件ずつ残し、続けて入れた分（同じ g）は、まとめても戻せる。 */
  const entered = (id, form0) => {
    const s = M.sh, h = M.hist[0]; s.at = performance.now(); Fx.sent($(s.w === 'pay' ? '#fp .send svg' : '#fa .send svg')); h.run = 'add'; h.g = s.g = s.g || uid(); h.form = s.fix ? null : form0;
    if (!s.fix) s.got.push(id); const li = s.got.indexOf(id); s.fix = null; s.raw = false; s.pick = s.dl = s.plan = '';
    if (s.w === 'pay') { fill({ dir: '', who: '', what: '', put: '' }); keep('pay'); } else { $('#ad').value = ''; keep('add'); } snap();
    $('#got').innerHTML = gotRows(); const e = $('#got').children[li]; $('#got').scrollTop = e.offsetTop - 40; Fx.got(e); bad(''); words(); if (document.activeElement !== field()) field().focus({ preventScroll: true });
  };

  const A = {
    fest() { $('#fest')?.remove(); for (const s of ['#view', '#tabs']) $(s).inert = false; },
    festgo() { A.fest(); M.tidy = TIDY.find((k) => cnt(G[k]())) || M.tidy; M.mode = 'one'; A.tab('整理'); },
    tab(v) { const same = M.tab === v; if (!same && M.tab === 'リスト') M.back = []; const o = ['今日', '整理', 'リスト', '精算'], dir = Math.sign(o.indexOf(v) - o.indexOf(M.tab)); pos[M.tab] = $('#view').scrollTop; M.tab = v; M.list = null; M.sel = null; settle(); draw(1); if (same) return; Fx.hop($('nav [aria-current] svg, nav [aria-pressed=true] svg')); $('#view').scrollTop = pos[v] || 0; Fx.page($('#view'), dir); Fx.pop($('nav [aria-current] svg')); },
    span(v) { if (M.span === v) return; M.span = v; settle(); const w = $('.sw'), was = w && getComputedStyle(w).getPropertyValue('--at'); draw(); slide(was); [...$('#view').children].slice([...$('#view').children].indexOf($('.sw')) + 1).forEach((e) => Fx.page(e, v === '今日' ? -1 : 1)); },
    tidy(v) { const y = $('.seg') && $('#view').scrollTop; M.tab = '整理'; M.tidy = v; M.sel = null; settle(); draw(1); if (y) $('#view').scrollTop = Math.min(y, $('.stk').offsetTop); },
    selall() { M.sel = new Set(G[M.tidy]().filter((x) => !x.done).map((x) => x.id)); draw(); },
    all() { M.all = true; draw(); }, mode() { settle(); M.mode = M.mode === 'one' ? 'list' : 'one'; M.sel = null; draw(); }, select() { M.sel = M.sel ? null : new Set(); draw(); },
    tick(v) { M.sel.has(v) ? M.sel.delete(v) : M.sel.add(v); draw(); }, bdone(v, e) { finish(e.dataset.i.split(',')); }, list(v) { settle(); M.list = v || null; draw(1); },
    guide(v) { Guide.go(v); drawSheet(); }, sheet(v, e) { if (v === 'help') { Guide.go(''); Guide.load(reguide); } open(e.id === 'add' && M.tab === '精算' ? 'pay' : v, e.dataset.i, e.dataset.w); if (M.sh && e.dataset.y) M.sh.y = 1; }, hide, undo,
    lap() { const q = new Set(G[M.tidy]().map((x) => x.id)); M.skip = M.skip.filter((i) => !q.has(i)); M.front = null; draw(); Fx.back('right'); },
    retry() { const h = redo; redo = null; if (!h) return; const c = h.c.filter(([id]) => find(id)); if (!c.length) return; op({ i: 'up', a: 'もう一度、保存', t: nm(c.map((q) => q[0])) }, c.map((q) => q[0]), () => c.forEach(([id, to]) => { const x = find(id); if (to.deleted) { M.items = M.items.filter((y) => y !== x); return; } if ('list' in to) x.where = to.list; if (to.title) x.t = to.title; if ('due' in to) { to.due ? x.plan = to.due : delete x.plan; } if ('deadline' in to) { to.deadline ? x.due = to.deadline : delete x.due; } if ('done' in to) { to.done ? x.done = hm(Date.now()) : delete x.done; } if ('what' in to) x.what = to.what; })); },
    done(v) {
      const x = find(v); if (!x) return draw();
      if (!x.done) { finish([v]); $(`.chk[data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); return; }
      const k = M.hist.findIndex((h) => h.run === true && h.b.length < 2 && h.b[0][0] === v); if (x.hold && k >= 0 && chain(k).length < 2) return undo(k);
      op({ i: 'undo', a: '未完了に戻した', t: x.t }, [v], () => { delete x.done; delete x.hold; });
    },
    plan(v, e) { if (e.getAttribute('aria-pressed') === 'true' && !M.drafts['task' + e.dataset.i]) return hide(); setPlan(e.dataset.i, v, e.dataset.f, e.dataset.y || M.sh?.y); },
    save(v, e) {
      const x = find(e.dataset.i), t = $('#tn').value.trim(), d = $('#td').value; if (!x) return hide();
      if (!t) return bad('名前を書いてモ〜〜', '#tn'); if (d && d < M.T && d !== x.due) return bad('期限は今日からあとの日にしてモ〜〜', '#td');
      if (t === x.t && d === (x.due || '')) { keep('task' + x.id); return hide(); }
      const mv = x.where !== 'my' && d; const du = d !== (x.due || ''), dt = d ? `期限 ${dn(d)}` : '期限なし'; op({ i: !du ? 'pen' : d ? { d } : 'none', a: t !== x.t ? '名前を変えた' : dt, x: [t !== x.t && du && dt, mv && 'タスクへ移動'].filter(Boolean).join('・'), t }, [x.id], () => { x.t = t; d ? x.due = d : delete x.due; if (mv) { x.where = 'my'; delete x.hint; } });
    },
    to(v, e) { const a = e.dataset.i.split(',').filter(find); if (a.length) op({ i: 'list', a: name(v), t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); toList(x, v); })); },
    del(v, e) { const a = e.dataset.i.split(',').filter(find); if (a.length) op({ i: 'del', a: '削除', t: nm(a) }, a, () => { M.items = M.items.filter((x) => !a.includes(x.id)); }, undefined, 'down'); },
    skip(v, e) {
      const i = e.dataset.i, x = find(i); if (!x) return draw(); hush();
      M.hist.unshift({ n: { i: 'r', a: 'スキップ', t: x.t }, t: `${x.t}　スキップ`, ms: Date.now(), b: [], way: 'left', skip: i }); M.hist.length = Math.min(M.hist.length, 60);
      M.front = null; M.skip = [...M.skip.filter((y) => y !== i), i]; const next = Fx.card('left'); snap(); draw(); next();
    },
    by(v) { M.by = M.by === v ? '' : v; draw(); Fx.pop($(`.tile[data-v="${v}"]`)); document.querySelectorAll('#view section').forEach((e) => Fx.page(e, 1)); },
    async copy(v, e) {
      const t = payText(v); let done = false; try { await navigator.clipboard.writeText(t); done = true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(a); a.select(); try { done = document.execCommand('copy'); } catch { /* 下で知らせる */ } a.remove(); }
      if (done && e) { const i = e.querySelector('svg'); if (i) { const o = e.innerHTML; e.innerHTML = ic('ok'); Fx.pop(e.firstChild); setTimeout(() => { if (e.isConnected) e.innerHTML = o; }, 1500); } Fx.buzz(10); }
      toast(done ? { i: 'copy', a: 'コピーした', t: `${v ? `${v}の` : ''}一覧` } : 'コピーできなかったモ〜〜', '', 3000);
    },
    /** 戻したあとの「編集する」：登録する前の画面を、書いた中身のまま開く */
    again() {
      const a = again; again = null; if (!a) return hush(); if (a.id || a.pay) return open(a.id ? 'task' : 'pay', a.id || a.pay);
      if (a.pay0) { keep('pay', a.pay0); return open('pay'); }
      keep('add', a); open('add', '', a.w);
    },
    redo: redoIt,
    mon(v) { const o = $('#sheet .ms [aria-pressed=true]')?.dataset.v || v; M.sh.mon = v; if (M.sh.n === 'add') words(); else { const e = $('#sheet .ms'), x = e.scrollLeft; drawSheet(1); $('#sheet .ms').scrollLeft = x; Fx.mons(); } if (o !== v) { Fx.page($('#sheet .dg'), v > o ? 3 : -3); Fx.buzz(6); } },
    /** 直していたものを消したとき、書く欄を空に戻す */
    clr() { const s = M.sh; s.fix = null; s.raw = false; s.pick = s.plan = s.dl = ''; if (s.w === 'pay') { fill({ dir: '', who: '', what: '', put: '' }); keep('pay'); } else { $('#ad').value = ''; keep('add'); } bad(''); words(); field().focus({ preventScroll: true }); },
    /** この画面で入れたものを、入れなかったことにする */
    rm(v) { const s = M.sh, k = M.hist.findIndex((h) => h.b.some((q) => q[0] === v && !q[1])); if (k < 0 || stopped()) return; M.redo = null; roll(chain(k)); s.got = s.got.filter((i) => i !== v); if (s.fix === v) A.clr(); $('#got').innerHTML = gotRows(); draw(); words(); Fx.buzz(8); },
    regot(v) {
      const x = find(v), s = M.sh; if (!x) return; s.pick = '';
      if (s.fix === v) { s.fix = null; s.dl = s.plan = ''; $('#ad').value = ''; if (s.w === 'pay') fill({ dir: '', who: '', what: '', put: '' }); return words(); }
      s.fix = v; if (x.where === 'pay') fill({ dir: x.dir, who: x.who, what: x.what || '', put: x.put ?? (x.amt == null ? '' : String(x.amt)) }); else { Object.assign(s, { plan: x.plan || '', dl: x.due || '', raw: true }); $('#ad').value = x.t; }
      show(x.where);
    },
    where(v) { const s = M.sh; s.pick = ''; if (s.fix && (v === 'pay') !== (s.w === 'pay')) { s.fix = null; $('#ad').value = ''; fill({ dir: '', who: '', what: '', put: '' }); s.plan = s.dl = ''; } if (v === 'list') v = kindOf(s.w) === 'list' ? s.w : s.last || View.memo() || M.lists[0].i; if (kindOf(v) === 'list') s.last = v; if (!['my', 'pay'].includes(v)) s.dl = s.plan = ''; show(v); addKeep(); },
    /* 日を選んだものはタスクになる。もう一度押すと、日付なしに戻る。 */
    aplan(v) { const s = M.sh; if (line().day) s.raw = true; const on = s.w === 'my' && s.plan === v; s.w = 'my'; s.plan = on ? '' : v; bad(''); addKeep(); words(); },
    pick(v) { const s = M.sh; s.pick = v; s.mon = ''; s.tmp = (v === 'dl' ? s.dl : line().day ? line().plan : s.plan) || ''; words(); },
    side(v) { M.sh.side = v; M.sh.mon = ''; drawSheet(1); Fx.mons(); }, fix() { const s = M.sh; setDays(s.i, s.v, s.v0, s.y); },
    day(v) { const s = M.sh; if (v && v < M.T) return bad('今日より前の日は選べないモ〜〜'); s.mon ||= $('#sheet .ms [aria-pressed=true]')?.dataset.v; s.v[s.side] = v; const x = $('#sheet .ms').scrollLeft; drawSheet(1); $('#sheet .ms').scrollLeft = x; Fx.pop($('#sheet .dg [aria-pressed=true]')); },
    strip(v) { const s = M.sh, k = s.pick; if (v && v !== 'ok') { s.mon ||= $('#cal .ms [aria-pressed=true]')?.dataset.v; s.tmp = v === 'none' ? '' : v; words(); return Fx.pop($('#cal .dg [aria-pressed=true]')); } s.pick = ''; if (v) { if (line().day && k === 'plan') s.raw = true; s[k] = s.tmp; if (s[k]) s.w = 'my'; } bad(''); addKeep(); words(); },
    add() {
      const s = M.sh; if (performance.now() - (s.at || -999) < 500 && !(s.w === 'pay' ? $('#who').value + $('#what').value + $('#amt').value : $('#ad').value).trim()) return; // ↑の二度押しで閉じない
      if (s.w === 'pay') return A.pay('', $('#fp .send'));
      const a = line(), dl = s.dl, w = a.day || dl ? 'my' : s.w, plan = a.day ? a.plan : w === 'my' ? s.plan : '';
      if (!a.t) return s.got.length ? hide() : bad('何を追加するか書いてモ〜〜', '#ad'); if (a.t.length > 500) return bad('長すぎるモ〜〜。500文字までにしてモ〜〜', '#ad');
      if ((plan && plan < M.T) || (dl && dl < M.T)) return bad('日にちは、今日からあとにしてモ〜〜');
      const to = plan ? dn(plan) : dl ? `期限 ${dn(dl)}` : name(w), id = s.fix || uid();
      const put = () => { const x = find(id) || {}; Object.assign(x, { t: a.t, where: w }); plan ? x.plan = plan : delete x.plan; dl ? x.due = dl : delete x.due; return x; };
      const send = s.fix ? null : [{ k: 'add', op: uid(), to: w, due: plan, titles: [a.t], ids: [id] }, ...(dl ? [{ k: 'change', id, from: { deadline: '' }, to: { deadline: dl } }] : [])];
      if (op({ i: plan || dl ? { d: plan || dl } : 'list', a: to, x: plan && dl ? `期限 ${dn(dl)}` : '', t: a.t }, s.fix ? [id] : [], () => { const x = put(); if (!s.fix) M.items.push(Object.assign(x, { id })); }, send, 'right', true)) entered(id, { t: a.t, w, plan, dl });
    },
    un() { const e = $('#amt'); e.value = ''; form(); },
    dir(v, e) { M.sh.f.dir = v; form(); bad(''); Fx.pop(e.querySelector('i')); Fx.buzz(10); },
    pay(v, e) {
      const fix = M.sh.fix, i = e.dataset.i || fix, x = i ? find(i) : null, who = $('#who').value.trim(), what = $('#what').value.trim(), dir = M.sh.f.dir, s0 = $('#amt').value.normalize('NFKC').replace(/[,、円¥\s]/g, ''), s = /^(未定|0+)$/.test(s0) ? '' : s0, m = /^(\d+)(?:[×xX*](\d+))?$/.exec(s);
      if (i && !x) return hide(); if (!i && !who && !what && !s && M.sh.got.length) return hide();
      if (!who) return bad('だれとの精算か書いてモ〜〜', '#who'); if (who.includes(' / ')) return bad('名前に「 / 」は使えないモ〜〜', '#who');
      if (!dir) { bad('「もらう」か「はらう」を選んでモ〜〜'); return Fx.shake($('#sheet .sw.dir')); }
      if (s && !m) return bad('いくらは数字で書いてモ〜〜', '#amt'); if (m && (+m[1] > 9999999 || +(m[2] || 1) > 999)) return bad('けたが多すぎないか、確かめてモ〜〜', '#amt');
      const t = `${who} / ${dir} / ${m ? (+m[1]).toLocaleString('en-US') + '円' + (m[2] ? '×' + +m[2] : '') : '未定'}`, o = { t, who, what, dir, amt: m ? m[1] * (m[2] || 1) : null, put: s };
      if (x && !fix && x.t === t && (x.what || '') === what) return hide();
      const stay = M.sh.n === 'add', id = fix || uid(); if (op({ i: 'yen', a: `${DIR[dir]} ${o.amt == null ? '未定' : yen(o.amt)}`, t: title({ where: 'pay', who, what }) }, x ? [x.id] : [], () => (x ? Object.assign(x, o) : M.items.push({ id, where: 'pay', reg: M.T, ...o })), x ? null : { k: 'pay', op: uid(), title: t, what, ids: [id], form: { dir, who, what, put: s } }, 'right', stay) && stay) entered(id, { pay0: { dir, who, what, put: s } });
    },
    mklist(v, e) {
      const w = $('#nl').value.normalize('NFKC').trim().replace(/\s+/g, ' '); if (!w) return bad('名前を書いてモ〜〜', '#nl');
      if (M.lists.some((l) => l.n === w) || ['inbox', '精算', 'タスク', 'マイタスク'].includes(w.toLowerCase())) return bad('その名前はもうあるモ〜〜', '#nl');
      const a = e.dataset.i ? e.dataset.i.split(',').filter(find) : [], temp = uid();
      op({ i: 'list', a: w, x: 'リストを作った', t: a.length ? nm(a) : '' }, a, () => { M.lists = [...M.lists, { i: temp, n: w }]; a.map(find).forEach((x) => { if (a.length === 1) take(x); toList(x, temp); }); }, { k: 'mklist', name: w, temp });
    },
    place(v, e) { const x = find(e.dataset.i); if (!x) return hide(); if (v) return place(x, { k: v }, (n) => PLACE[v] || n || '前と同じ場所'); const t = $('#pl').value.trim(); t ? place(x, { text: t }, (n) => n || t) : bad('場所の名前を書いてモ〜〜', '#pl'); },
    trip(v, e) { const x = find(e.dataset.i), f = M.sh.k, said = () => `${f === 'from' ? '行き' : '帰り'}を変えた`; if (!x) return hide(); if (v) return place(x, { f, k: v }, said); const t = $('#pl').value.trim(); t ? place(x, { f, text: t }, said) : bad('場所の名前を書いてモ〜〜', '#pl'); },
    opt(v, e) { const s = M.sh, x = find(e.dataset.i); if (x && s.body) place(x, { ...s.body, i: v }, s.said); },
    gt() { const url = 'https://tasks.google.com/'; window.liff?.isInClient?.() ? window.liff.openWindow({ url, external: true }) : window.open(url, '_blank', 'noopener'); },
    online() { M.offline = false; M.stop = ''; load(); }
  };

  document.addEventListener('click', (e) => { const b = e.target.matches('.hx>input') ? e.target.previousElementSibling : e.target.closest('[data-a]'); if (performance.now() < lock && b?.dataset.a !== 'undo') return; if (b) { if (!b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b); } else if (e.target.id === 'shade') hide(); });
  const search = () => {
    const q = $('#q').value.trim().toLowerCase(), a = q ? live().filter((x) => x.where !== 'pay' && x.t.toLowerCase().includes(q)) : [];
    $('#ls').hidden = !!q; $('#res').innerHTML = !q ? '' : a.length ? `<ul class="card">${a.map((x) => row(x, E(name(x.where)) + (sub(x) ? '、' + sub(x) : ''))).join('')}</ul>` : '<div class="card none">見つからないモ〜〜</div>';
  };
  /* キーボードが出たら、見えている所にぴったり合わせる。iPhone はページごと上へずらすことがあるので、ずれた分も追いかける。 */
  const vv = window.visualViewport, ph = $('#phone'); let tall = innerHeight;
  const fit = () => {
    if (!vv || vv.scale !== 1) return;
    tall = Math.max(tall, innerHeight);
    const kb = innerWidth < 520 && vv.height < tall - 80 && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
    ph.classList.toggle('kb', kb); ph.style.height = kb ? vv.height + 'px' : ''; ph.style.top = kb ? vv.offsetTop + 'px' : '';
    if (!kb) return void (scrollY && scrollTo(0, 0));
    const s = $('#sheet'), e = document.activeElement; if (!s.contains(e) || s.classList.contains('low')) return;
    const r = e.getBoundingClientRect(), q = s.getBoundingClientRect(), foot = s.querySelector('.foot')?.offsetHeight || 0;
    if (r.top < q.top + 74) s.scrollTop += r.top - q.top - 74; else if (r.bottom > q.bottom - foot - 12) s.scrollTop += r.bottom - q.bottom + foot + 12;
  };
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); addEventListener('orientationchange', () => { tall = 0; });
  for (const n of ['focusin', 'focusout']) document.addEventListener(n, () => { setTimeout(fit, 60); setTimeout(fit, 400); });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'q') return search(); const s = M.sh; if (!s) return;
    if (e.target.id === 'far') { const v = e.target.value; if (v) s.mon = v.slice(0, 7); if (v) s.n === 'add' ? A.strip(v) : A.day(v); return; }
    if (e.target.id === 'ad') { addKeep(); words(); }
    if (s.n === 'task' && $('#tn')) { const x = find(s.i), d = { t: $('#tn').value, due: $('#td').value }; if (x) keep('task' + x.id, d.t === x.t && d.due === (x.due || '') ? null : d); const g = $('#sheet [data-a=save]'); if (g && x) g.disabled = !M.drafts['task' + x.id]; }
    if (['who', 'what', 'amt'].includes(e.target.id)) form();
    if (s.n === 'place' && $('#pl')) keep('place' + s.i, $('#pl').value);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && M.sh) hide();
    /* 改行キーで1件入る。漢字の変換を決めるための改行は、数えない。 */
    if (e.key === 'Enter' && M.sh?.n === 'add' && ['ad', 'who', 'what', 'amt'].includes(e.target.id) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); const n = { who: '#what', what: '#amt' }[e.target.id]; n ? $(n).focus({ preventScroll: true }) : A.add(); }
  });
  document.addEventListener('paste', (e) => { const t = e.target.id === 'ad' && e.clipboardData?.getData('text'); if (t && /\n/.test(t)) { e.preventDefault(); e.target.setRangeText(t.trim().replace(/\s*\n\s*/g, ' '), e.target.selectionStart, e.target.selectionEnd, 'end'); e.target.dispatchEvent(new Event('input', { bubbles: true })); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { settle(); return; } Net.flush(); if (Date.now() - loadedAt > 60000 || M.T !== dayOf(Date.now())) load(); });
  window.addEventListener('online', () => { M.offline ? A.online() : Net.flush(); });

  /* ---- 始める：前の中身をすぐ出して、うしろで新しくする ---- */
  const s0 = Net.read('snap', null);
  if (s0) { Object.assign(M, { items: s0.items, evs: s0.evs, lists: s0.lists, ask: s0.ask, at: s0.at }); if (s0.T !== M.T) M.items = M.items.filter((x) => !x.done || Net.pending(x.id)); settle(); }
  const h0 = Net.read('hist', null); if (h0 && h0.T === M.T) M.hist = h0.h; // 開き直しても、その日のうちは戻せる
  M.days = Net.read('days', []);
  Fx.drag($('#sheet'), hide);
  Fx.swipe($('#view'), (e) => [e.querySelector('[data-a=skip]'), e.querySelector('[data-a=plan][data-f=plan]')]);
  $('#view').addEventListener('scroll', (e) => { if (e.target.className === 'reel') { clearTimeout(gliding); gliding = setTimeout(rested, 110); } }, true);
  /* 書いている途中にボタンを押しても、キーボードを閉じない（画面が上下に動かないように） */
const writing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && $('#sheet').contains(document.activeElement), low = (t) => t.closest('#sheet.low') && !t.closest('input,textarea,label,[data-a=hide]');
  Fx.months($('#sheet'), (v) => A.mon(v));
  $('#sheet').addEventListener('mousedown', (e) => { if (low(e.target) && writing()) e.preventDefault(); });
  /* iPhone では、ボタンに触れただけで書く欄から外れてキーボードが閉じる。指が離れたところで止めて、押したことだけを伝える。 */
  let tp = null; $('#sheet').addEventListener('touchstart', (e) => { const q = e.touches[0]; tp = e.touches.length === 1 && low(e.target) && writing() ? { x: q.clientX, y: q.clientY, t: e.target } : null; }, { passive: true });
  $('#sheet').addEventListener('touchend', (e) => { const p = tp, q = e.changedTouches[0]; tp = null; if (!p || !e.cancelable || Math.hypot(q.clientX - p.x, q.clientY - p.y) > 10) return; e.preventDefault(); const b = p.t.closest('button'); if (b && !b.disabled) b.click(); }, { passive: false });
  const u0 = lastUi(); if (u0) { Object.assign(M, { tab: u0.tab, span: u0.span, tidy: u0.tidy, mode: u0.mode, list: u0.list }); if (M.list && !M.lists.some((l) => l.i === M.list)) M.list = null; } else if (goal.tab) M.tab = goal.tab;
  draw(1); if (!u0 && goal.add) open('add'); if (goal.guide) { Guide.go(goal.guide); open('help'); } if (goal.place) { toast({ i: 'pin', a: '場所の画面を開いています' }, '', 60000); toPlace(); }
  if (u0?.sh) open(u0.sh, '', '', 1); else if (!u0) Fx.stagger(document.querySelectorAll('#view .row'));
  /* LINE からの最初の1回は、LINE が正しいアドレスで開き直す。それをすぐ済ませる（あとに回すと、使っている途中で画面が戻る）。 */
  const first = !window.VINIX.base && new URLSearchParams(location.search).has('liff.state') ? Net.line().catch(() => {}) : null;
  Net.start({ result, idle, stuck }).then(async () => {
    await first;
    if (Net.size()) { want = true; Net.flush(); } else await load();
    if (goal.guide) Guide.load(reguide); if (!window.VINIX.base) Net.line().catch(() => {});
  }).catch(() => { M.loading = false; stuck('door'); });
})();
