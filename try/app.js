/* 1枚画面の動き（SPEC-006）。すべての変更は op() を通り、先に画面を変えてから保存する。 */
(() => {
  const { note, M, V, S, G, E, ic, cnt, rest, dueBadge, TIDY, tidyParts, kindOf, chips, pickCal, gotRows, chain, hx, payText, kept, tells, sub, row, score, DIR, vx, streak, fin, live, late, find, name, day, dayOf, hm, md, dn, diff, yen } = View;
  const $ = (s) => document.querySelector(s), clone = (o) => JSON.parse(JSON.stringify(o));
  let told = Net.read('told', []), back, tidyBackEl, tId, loadedAt = 0, reading = 0, want = false;
  M.readMail = new Set(Net.read('readMail', []));
  M.readNotices = new Set(Net.read('readNotices', []));
  M.drafts = Net.read('draft', {}); M.inst = !!Net.read('inst', 0);
  M.flt ||= { open: '', on: false, span: '', from: '', to: '', list: '', st: '' };
  const keep = (k, v) => { v == null ? delete M.drafts[k] : M.drafts[k] = v; Net.write('draft', M.drafts); };
  const migrateCountdownDraft = () => {
    const old = M.drafts.countdown;
    if (!old || M.drafts.add) return;
    const t = old.name ?? old.t ?? '', cdDate = old.date ?? old.cdDate ?? '';
    delete M.drafts.countdown;
    if (t || (cdDate && cdDate >= M.T)) M.drafts.add = { w: 'countdown', t, ...(cdDate >= M.T ? { cdDate } : {}) };
    Net.write('draft', M.drafts);
  };
  const popCdRetry = () => {
    const list = M.drafts.cdRetry;
    if (!list?.length) return null;
    const [first, ...rest] = list;
    keep('cdRetry', rest.length ? rest : null);
    return first;
  };
  migrateCountdownDraft();
  const uid = () => 'n' + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

  /* ---- 中身 ---- */
  const fromServer = (n, id) => {
    const x = { id, t: n.t, where: n.w };
    if (n.noCount) x.noCount = true;
    if (n.p) x.plan = n.p; if (n.d) x.due = n.d; if (n.h) x.time = n.h; if (n.s) x.late = n.s; if (n.g) x.hint = n.g;
    if (n.c) x.done = n.c; if (n.k) x.kl = 1; if (n.r) x.rep = 1; if (n.x) x.bad = 1;
    if (n.m) x.at = n.m; if (n.f) x.pin = 1; if (n.z === 1 || n.z === true) x.arch = 1;
    if (n.w === 'mail') Object.assign(x, { sender: n.sender, url: n.url, read: n.read });
    if (n.w === 'pay') { x.what = n.n || ''; if (n.a) x.reg = n.a; if (n.y) Object.assign(x, n.y); }
    return x;
  };
  const PLACE = { home: '家', online: 'オンライン', none: '移動なし' };
  const evFrom = (e, n) => ({ id: e.id || 'ev' + n, same: e.same, t: e.t, d: dayOf(e.s), a: e.s, z: e.e, s: hm(e.s), e: hm(e.e), k: e.k || '', place: PLACE[e.k] || e.place || '', go: e.go ? hm(e.go) : '', from: e.from, back: e.back });
  /** れんぞく記録（端末に置く）。今日の分を戻したら、今日の印も消える。 */
  const mark = () => { if (!M.at || dayOf(M.at) !== M.T) return; const on = fin().length > 0; if (on === M.days.includes(M.T)) return; M.days = M.days.filter((d) => d !== M.T).concat(on ? [M.T] : []).slice(-400); Net.write('days', M.days); };
  const snap = () => { mark(); Net.write('hist', { T: M.T, h: M.hist.map((h) => ({ t: h.t, n: h.n, b: h.b, way: h.way, skip: h.skip, form: h.form, ms: h.ms, g: h.g })) }); Net.write('snap', { T: M.T, at: M.at, countdowns: M.countdowns, items: M.items, notices: M.notices, evs: M.evs, lists: M.lists, ask: M.ask, streak: M.streak }); };

  /* 日が過ぎて、日付なしに戻ったもの。リストで一度見たら、次に開いたときは出さない（LINE がすぐ読み直すことがあるので、10分は残す） */
  const saw = Net.read('saw', {}), backs = (r) => { M.back = (r.back || []).filter((b) => !(Date.now() - saw[b.i + b.d] > 6e5)).flatMap((b) => { const n = r.items.find((y) => y.i === b.i); return n ? [{ id: Net.localId(n), k: b.i + b.d }] : []; }); };
  const sawBacks = () => { if (M.tab !== 'リスト' || M.list) return; const l = M.back.filter((b) => !saw[b.k]); if (!l.length) return; l.forEach((b) => { saw[b.k] = Date.now(); }); Object.keys(saw).sort((a, b) => saw[b] - saw[a]).slice(60).forEach((k) => delete saw[k]); Net.write('saw', saw); };

  const validNotices = (xs) => Array.isArray(xs) ? xs.filter(x => x?.id != null && typeof x.title === 'string' &&
    typeof x.url === 'string' && (x.url.startsWith('https://claude.ai/') || x.url.startsWith('claude://'))) : [];
  // 控えを書き終える前に閉じても、送る題名から精算額を復元できる。
  function payment(title) {
    const m = /^(.+) \/ (請求|支払い) \/ (?:未定|([\d,]+)円(?:×(\d+))?)$/.exec(title);
    if (!m) return {};
    const unit = m[3]?.replace(/,/g, '');
    return { who: m[1], dir: m[2], amt: unit ? Number(unit) * Number(m[4] || 1) : null,
      put: unit ? unit + (m[4] ? '×' + m[4] : '') : '' };
  }

  // 新しい行のうち操作した項目だけを上書き。読み込み対象から外れた行は控えから補う。
  function overlay(previous, today) {
    const entries = Net.entries?.();
    if (!entries?.length) return;
    const old = new Map(previous.map(x => [x.id, x]));
    const items = new Map(M.items.map(x => [x.id, x]));
    for (const q of entries) {
      if (q.k === 'mklist') {
        if (!M.lists.some(l => l.i === q.temp)) M.lists.push({ i: q.temp, n: q.name });
      } else if (q.k === 'countdown') {
        M.countdowns = M.countdowns.filter(x => x.id !== q.id);
        if (q.value) M.countdowns.push({ id: q.id, rev: q.rev, ...q.value });
      } else if (q.k === 'add' || q.k === 'pay') {
        q.ids.forEach((id, n) => {
          const x = q.k === 'pay' ? { where: 'pay', reg: old.get(id)?.reg || today, t: q.title, what: q.what, ...payment(q.title), ...q.form }
            : { where: Net.listId(q.to), t: q.titles[n], ...(q.due ? { plan: q.due } : {}) };
          items.set(id, { ...old.get(id), id, ...x });
        });
      } else {
        const prev = old.get(q.id);
        const x = items.get(q.id) || (prev && { ...prev });
        if (!x) continue;
        items.set(q.id, x);
        if (q.k === 'pin') { if (q.pin) x.pin = 1; else delete x.pin; continue; }
        if (q.k === 'archive') { if (q.archive) x.arch = 1; else delete x.arch; continue; }
        const t = q.to;
        if (t.deleted) { items.delete(q.id); continue; }
        if (t.list) x.where = Net.listId(t.list);
        if ('title' in t) {
          x.t = t.title;
          if (x.where === 'pay') Object.assign(x, payment(t.title));
        }
        if ('what' in t) x.what = t.what;
        if ('due' in t) { if (t.due) x.plan = t.due; else delete x.plan; delete x.late; }
        if ('deadline' in t) { if (t.deadline) x.due = t.deadline; else delete x.due; }
        if ('done' in t) {
          if (t.done) { x.done = prev?.done || x.done || '済み'; if (prev?.hold) x.hold = true; }
          else { delete x.done; delete x.hold; }
        }
        if (t.list || t.done || t.due || t.deadline) delete x.arch;
        if (q.y) x.wish = 1;
      }
    }
    M.items = [...items.values()];
  }

  const applyLoad = (r) => {
    const previous = M.items;
    const held = new Set(M.items.filter((x) => x.hold).map((x) => x.id));
    M.items = r.items.map((n) => { const x = fromServer(n, Net.localId(n)); if (x.done && held.has(x.id)) x.hold = true; return x; });
    M.yaguraLink = r.yaguraLink?.startsWith('https://sota296.github.io/yagura/#') ? r.yaguraLink : '';
    M.notices = validNotices(r.notices);
    M.countdowns = r.countdowns || []; M.lists = r.lists; backs(r); overlay(previous, r.today);
    if (M.list && !M.lists.some((l) => l.i === M.list)) M.list = null;
    if (M.flt.list && !M.lists.some((l) => l.i === M.flt.list)) M.flt.list = '';
    if (M.sel) { M.sel = new Set([...M.sel].filter(find)); }
    if (M.memoSel) { M.memoSel = new Set([...M.memoSel].filter(find)); }
    Net.keepRefs(new Set(M.items.map((x) => x.id).concat(M.hist.flatMap((h) => h.b.map((q) => q[0])))));
    M.T = r.today; M.at = r.now; M.streak = r.streak || null; M.offline = false; M.stop = ''; loadedAt = Date.now(); mark(); Stats.dirty(); Stats.refreshGreet();
    if (M.sh?.n === 'notices') A.notices();
    if (M.sh?.n === 'mailbox') { draw(); drawSheet(1); }
    if (r.noInbox || r.noPay) toast(`Google タスクに「${r.noInbox ? 'Inbox' : '精算'}」のリストが見つからないモ〜〜`, '', 12000);
  };
  let eventRead = 0;
  const loadEvents = async () => {
    const g0 = Net.gen(), seq = ++eventRead;
    const r = await Net.ask({ op: 'events' }).catch(() => null);
    if (M.pair || Net.gen() !== g0 || seq !== eventRead) return false;
    const valid = Array.isArray(r?.ev);
    // 簡易版の予定には照合できる印がない。回答中の予定は前回の表示を残す。
    const jobs = M.drafts.places || [];
    const fresh = valid && r.ask;
    if (valid && (fresh || !jobs.length)) {
      const evs = r.ev.map(evFrom);
      // 読み取れなかった回答中の予定には、再入力の入口だけ残す。照合には使わない。
      const missing = M.evs.filter(x => jobs.some(j => j.id === x.id && j.end > Date.now()) &&
        !evs.some(e => e.id === x.id));
      M.evs = evs.concat(missing);
      M.ask = r.ask;
    }
    ops.checkPlaces(fresh, new Set(fresh ? r.ev.map(e => e.id) : []));
    snap();
    redraw();
    return valid;
  };

  /** 全部読み直す。保存待ちがあるあいだは、終わってから読む。 */
  let saved = 0;
  async function load() {
    if (M.install || M.pair) return;
    const g0 = Net.gen();
    if (Net.size()) Net.flush();
    if (reading === g0) { want = true; return; }
    const before = saved;
    reading = g0; want = false; M.loading = true; M.T = dayOf(Date.now()); redraw();
    const evs = loadEvents();
    try {
      const r = await Net.ask({ op: 'load' });
      if (Net.gen() !== g0) return;
      if (before !== saved) want = true; // 読んでいる間に列から外れた操作は重ねられない
      else if (!M.pair) { applyLoad(r); Stats.prefetch?.(); } // 記録のグラフの分を先に取る
    } catch (e) {
      if (Net.gen() !== g0) return;
      stuck(e.message);
    } finally {
      if (reading === g0) { M.loading = false; reading = 0; }
    }
    if (Net.gen() !== g0) return;
    if (M.sh?.i && !find(M.sh.i.split(',')[0])) hide();
    if (!M.pair) redraw();
    evs.then((ok) => { if (M.pair || Net.gen() !== g0) return; snap(); redraw(); toPlace(ok ? 'この予定は、もう終わったか変わったみたいだモ〜〜' : 'つながらなくて、場所の画面を開けなかったモ〜〜'); });
    if (want && !M.pair) load();
  }
  const WHY = { auth: 'ご本人か確かめられなかったモ〜〜。LINE から開き直してほしいモ〜〜。', stopped: 'VINIX がいま止まっているモ〜〜。', door: 'LINE のメニューから開いてほしいモ〜〜。' };
  const wipeMemory = () => {
    M.yaguraLink = '';
    M.countdowns = []; M.items = []; M.evs = []; M.lists = []; M.hist = []; M.days = []; M.back = []; M.drafts = {};
    M.sel = null; M.list = null; M.at = 0; M.streak = null; M.redo = null; M.waiting = 0;
    M.notices = []; M.ask = false; M.tells = []; M.ti = 0; M.skip = []; M.open.clear(); M.openLists?.clear(); M.pinOpen = false; M.memoView = 'メモ'; M.memoSel = null; M.memoQ = ''; M.tidySeen = []; M.peek = null; M.tidyOpen = false; M.tidyIds = null; M.tidyDone = []; told = [];
    M.flt = { open: '', on: false, span: '', from: '', to: '', list: '', st: '' };
    Object.keys(saw).forEach((k) => delete saw[k]);
    ops.wipe();
  };
  const enterPair = () => { if (M.tidyOpen) closeTidySheet(); wipeMemory(); reading = 0; want = false; M.pair = true; M.stop = ''; M.offline = false; M.loading = false; if (M.sh) hide(false); hush(); draw(1); };
  function stuck(why) {
    if (why === 'stale') return;
    if (why === 'auth') M.yaguraLink = '';
    if (M.app && why === 'auth') { if (!Net.hasDt()) enterPair(); return; } M.stop = WHY[why] || ''; M.offline = !M.stop && why !== 'busy'; M.waiting = Net.size(); redraw(); }

  /* ---- 描く ---- */
  /* 保存の答えなど、うしろで起きた変化を描く。指が触れているあいだは待つ（押したボタンが入れかわって、押せなくなるため）。 */
  let touching = false, later = false, shown = '', wide = '', bye = 0;
  let activeStrip, stripHeld = false, stripTimer;
  const redraw = () => {
    if (touching || gliding || (activeStrip && activeStrip === $('.countdown-strip')) || Fx.busy() || M.sh) later = true;
    else draw();
  };
  const resumeDraw = () => { if (later) { later = false; redraw(); } };
  // iPhone はスクロール開始時に pointercancel を送る。指が離れた後も慣性が止まるまで待つ。
  const trackStrip = (e) => {
    const strip = e.target.closest?.('.countdown-strip');
    if (!strip) return;
    if (e.type === 'touchstart') stripHeld = true;
    else if (e.type === 'scroll') {
      if (e.target !== strip) return;
      if (strip !== activeStrip) stripHeld = false;
    } else {
      if (strip !== activeStrip) return;
      if (e.type !== 'touchmove') stripHeld = e.targetTouches.length > 0;
    }
    activeStrip = strip;
    clearTimeout(stripTimer);
    // 終了通知が届かなくても、最後の動きから30秒で保留を解除する。
    stripTimer = setTimeout(() => {
      activeStrip = null;
      stripHeld = false;
      resumeDraw();
    }, stripHeld ? 30000 : 180);
  };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'scroll']) {
    document.addEventListener(type, trackStrip, { capture: true, passive: true });
  }
  let tEnd; document.addEventListener('pointerdown', () => { clearTimeout(tEnd); touching = true; }, true); // すぐつかみ直したときに、前の指の「離した」で描き直さない
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { clearTimeout(tEnd); tEnd = setTimeout(() => { touching = false; resumeDraw(); }, 420); }, true);
  /* LINE は開いてすぐ1回、画面を読み直すことがある。どこを見ていたかを覚えて、続きから出す。 */
  const goal = Net.goal(), UI = 'vinix.ui', keepUi = () => { try { sessionStorage.setItem(UI, JSON.stringify({ at: Date.now(), go: goal.key, tab: M.tab, span: M.span, tidy: M.tidy, tidyOpen: !!M.tidyOpen, mode: M.mode, list: M.list, cd: M.sh?.n === 'add' && M.sh.w === 'countdown', sh: M.sh?.n === 'add' ? (M.sh.w === 'pay' ? 'pay' : 'add') : null })); } catch { /* 覚えられなくても動く */ } };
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
  let nums = {}, tidyShownH = '', tidyShownB = '', tidyBye = 0; // 前に出していた数。変わったときだけ動かす
  const syncInert = () => {
    const sh = $('#tidy-sh'), st = Stats.isOpen();
    for (const s of ['#view', '#memo-find', '#tabs']) { const el = $(s); if (el) el.inert = !!(M.sh || M.tidyOpen || st); }
    if (sh) sh.inert = !M.tidyOpen || !!M.sh || st;
  };
  function openTidySheet(cat, ids) {
    clearTimeout(tidyBye);
    if (Array.isArray(ids) && ids.length) {
      M.tidyIds = ids; M.mode = 'one'; M.peak = ids.length;
      M.tidyDone = (Net.read('batchDone', {})[ids.join(',')]?.ids || []).filter((i) => ids.includes(i));
    } else {
      M.tidyIds = null; M.tidyDone = [];
    }
    if (cat && TIDY.includes(cat)) M.tidy = cat;
    else if (!TIDY.includes(M.tidy)) M.tidy = TIDY[0];
    if (!cat && !cnt(G[M.tidy]())) { const alt = TIDY.find((k) => cnt(G[k]())); if (alt) M.tidy = alt; }
    if (!M.tidyOpen) { tidyBackEl = document.activeElement; hush(); }
    M.tidyOpen = true; M.sel = null; M.peek = null; settle();
    const sh = $('#tidy-sh'), s = $('#tidy-s');
    if (s) { s.classList.remove('dragging'); s.style.transform = ''; }
    if (sh) sh.classList.add('on');
    syncInert(); draw(1);
    const tb = $('#tidy-body'); if (tb) tb.scrollTop = 0;
  }
  function closeTidySheet() {
    if (!M.tidyOpen) return;
    M.tidyOpen = false; M.sel = null; M.peek = null; M.tidyIds = null; M.tidyDone = []; settle();
    const sh = $('#tidy-sh'), s = $('#tidy-s');
    if (s) { s.classList.remove('dragging'); s.style.transform = ''; }
    if (sh) sh.classList.remove('on');
    syncInert(); draw();
    clearTimeout(tidyBye);
    tidyBye = setTimeout(() => {
      if (M.tidyOpen) return;
      const th = $('#tidy-head'), tb = $('#tidy-body');
      if (th) th.innerHTML = '';
      if (tb) tb.innerHTML = '';
      tidyShownH = tidyShownB = '';
    }, 390);
    if (tidyBackEl?.isConnected) tidyBackEl.focus?.({ preventScroll: true });
    tidyBackEl = null;
  }
  window.openTidySheet = openTidySheet;
  window.closeTidySheet = closeTidySheet;
  function draw(t) {
    const mf = $('#memo-find');
    if (M.install || M.pair) {
      $('#tabs').style.display = 'none';
      if (mf) { mf.hidden = true; mf.innerHTML = ''; mf.classList?.remove?.('selecting'); if (mf.dataset) mf.dataset.mode = ''; }
      const v = $('#view'), html = M.install ? V.install() : V.pair();
      if (html !== shown || t) { v.innerHTML = shown = html; if (M.pair) $('#code')?.focus({ preventScroll: true }); }
      return;
    }
    $('#tabs').style.display = '';
    const addBtn = $('#add'); if (addBtn) addBtn.hidden = !!(M.tab === 'メモ' && M.memoSel);
    keepUi(); if (t) { wide = ''; memoY = null; }
    const qv = $('#q') ? $('#q').value : (M.tab === 'メモ' ? M.memoQ : '');
    if (M.tab === 'メモ' && $('#q')) M.memoQ = qv;
    if (mf) {
      if (M.tab === 'メモ') {
        mf.hidden = false;
        mf.classList?.toggle?.('selecting', !!M.memoSel);
        if (M.memoSel) {
          mf.innerHTML = View.memoBulkHtml();
          if (mf.dataset) mf.dataset.mode = 'bulk';
        } else if (!mf.firstChild || t || mf.dataset?.mode !== 'memo') {
          mf.innerHTML = View.qwrapHtml(0);
          if (mf.dataset) mf.dataset.mode = 'memo';
        }
      } else if (M.tab === 'リスト' && !M.list) {
        mf.hidden = false;
        mf.classList?.remove?.('selecting');
        if (!mf.firstChild || t || mf.dataset?.mode !== 'list') {
          mf.innerHTML = View.qwrapHtml(1);
          if (mf.dataset) mf.dataset.mode = 'list';
        }
      } else if (M.tab === '今日') {
        const button = View.tidyButton();
        mf.hidden = !button;
        mf.classList?.remove?.('selecting');
        if (mf.innerHTML !== button) mf.innerHTML = button;
        if (mf.dataset) mf.dataset.mode = 'tidy';
      } else { mf.hidden = true; mf.innerHTML = ''; mf.classList?.remove?.('selecting'); if (mf.dataset) mf.dataset.mode = ''; }
    }
    if (M.tab === 'リスト' && !M.list && (t || !tells().some((q) => q.n === M.ti) || tells().at(-1).n === M.ti)) pick(t);
    const v = $('#view'), y = v.scrollTop, ae = document.activeElement, fk = v.contains(ae) && ae.dataset.a && `[data-a="${ae.dataset.a}"][data-v="${CSS.escape(ae.dataset.v || '')}"]`, o = $('details')?.open, typing = ae?.id === 'q';
    const html = V[M.tab]();
    if (html !== shown || t) {
      const left = $('.countdown-strip')?.scrollLeft;
      v.innerHTML = shown = html;
      const strip = left && $('.countdown-strip');
      if (strip) strip.scrollLeft = left;
      reel();
      if (M.finishing?.size) Fx.completed?.(v, M.finishing);
    }
    if (o && $('details')) $('details').open = true; v.scrollTop = t ? (M.tab === 'メモ' ? v.scrollHeight : 0) : y;
    if (!t && ($('#q') || (M.tab === 'メモ' && M.memoSel))) { if ($('#q') && qv) $('#q').value = qv; syncFlt(); if (qv || View.fltActive()) search(); if (typing && $('#q')) $('#q').focus({ preventScroll: true }); }
    if (fk) v.querySelector(fk)?.focus({ preventScroll: true });
    sawBacks();
    const th = $('#tidy-head'), tb = $('#tidy-body'), tbulk = $('#tidy-bulk');
    if (M.tidyOpen && th && tb) {
      const ty = tb.scrollTop, p = tidyParts();
      if (p.head !== tidyShownH || t) th.innerHTML = tidyShownH = p.head;
      if (p.body !== tidyShownB || t) {
        tb.innerHTML = tidyShownB = p.body;
        if (M.finishing?.size) Fx.completed?.(tb, M.finishing);
      }
      tb.scrollTop = t ? 0 : ty;
      tb.querySelectorAll('.chk input').forEach((x) => { x.checked = !!find(x.dataset.v)?.done; });
    }
    const bk = M.sel && M.tidyOpen;
    if (tbulk) {
      if (bk) {
        const i = E([...M.sel].join(','));
        tbulk.innerHTML = `<div id="bulk"><button data-a="sheet" data-v="date" data-i="${i}">日付</button><button data-a="sheet" data-v="pick" data-i="${i}">リストへ</button><button data-a="bdone" data-i="${i}">完了</button><button class="red" data-a="del" data-i="${i}">削除</button></div>`;
        if (!M.sel.size) tbulk.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        tbulk.hidden = false;
      } else { tbulk.innerHTML = ''; tbulk.hidden = true; }
    }
    const nav = $('nav'), tabs = ['メモ', '今日', 'リスト', '精算'];
    if (!nav.firstChild) nav.innerHTML = '<b></b>' + ['memo', 'today', 'list', 'yen'].map((i, k) => hx(`<button data-a="tab" data-v="${tabs[k]}">${ic(i)}${i === 'memo' ? 'Inbox' : tabs[k]}</button>`)).join('');
    nav.style.setProperty('--at', tabs.indexOf(M.tab));
    nav.querySelectorAll('button').forEach((x) => {
      x.dataset.v === M.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current');
      if (x.dataset.v === '今日' || x.dataset.v === 'メモ') {
        const n = x.dataset.v === '今日' ? dueBadge?.() || 0 : cnt(G['メモ']());
        let em = x.querySelector?.('em');
        if (n > 0) {
          if (!em) { em = document.createElement('em'); x.append(em); }
          em.textContent = String(n);
        } else if (em) em.remove();
      }
    });
    v.querySelectorAll('.chk input').forEach((x) => { x.checked = !!find(x.dataset.v)?.done; });
    const cs = [...document.querySelectorAll((M.tidyOpen ? '#tidy-head .seg span,' : '') + '#view .money-net [data-n]')], old = nums; nums = {};
    cs.forEach((e) => { const k = e.closest('#tidy-head') ? 'tidy' + [...e.closest('.seg').querySelectorAll('span')].indexOf(e) : M.tab + [...e.closest('.money-net').querySelectorAll('[data-n]')].indexOf(e), x = nums[k] = +(e.dataset.n ?? e.textContent), o = old[k]; if (o === undefined || o === x) return; e.dataset.n ? Fx.roll(e, o, x, (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + yen(Math.abs(n))) : Fx.pop(e); });
    const g = th?.querySelector('.gauge b'); if (g) { if (wide && wide !== g.style.width) Fx.bar(g, wide); wide = g.style.width; }
  }
  const tray = $('#toast'), pendingToasts = [];
  // 検索・候補・一括操作の面が伸びても、知らせの登場時の移動24pxと隙間4pxを確保する。
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([entry]) => {
      tray.style.setProperty('--find-height', entry.target.offsetHeight + 'px');
    }).observe($('#memo-find'));
  }
  let currentToast, dragToast;
  const resetToast = () => {
    clearTimeout(tId);
    currentToast = dragToast = null;
    tray.style.transition = tray.style.translate = '';
  };
  const hush = () => { pendingToasts.length = 0; resetToast(); tray.hidden = true; };
  const canUndoToast = (item, k) => {
    if (k < 0) return false;
    const group = item.group && item.history.g;
    return M.hist.every((h, j) => {
      if (j !== k && !(group && h.g === group)) return true;
      return chain(j).every(i => i === j || (group && M.hist[i].g === group));
    });
  };
  const showToast = () => {
    resetToast();
    while (pendingToasts.length) {
      const item = pendingToasts.pop();
      const { history, redo, html, ms, end } = item;
      if (end && end <= Date.now()) continue;
      if (redo && redo !== M.redo) continue;
      const k = M.hist.indexOf(history);
      if (history && k < 0) continue;
      // 後から同じ対象を変更した場合は、履歴画面でまとめて戻す。
      const safe = !history || canUndoToast(item, k);
      tray.innerHTML = safe ? html.replace('data-a="undo" data-v="0"', 'data-a="undo" data-v="' + k + '"') : item.note;
      tray.hidden = false;
      currentToast = item;
      const timed = Number.isFinite(ms) && ms > 0;
      item.until = timed ? Date.now() + ms : 0;
      Fx.rise(tray);
      if (timed) tId = setTimeout(showToast, ms);
      return;
    }
    tray.hidden = true;
  };
  const dropToast = (key) => {
    if (!key) return;
    for (let i = pendingToasts.length - 1; i >= 0; i--) {
      if (pendingToasts[i].key === key) pendingToasts.splice(i, 1);
    }
    if (currentToast?.key === key) showToast();
  };
  const toast = (m, b, ms = 6000) => {
    const acts = Array.isArray(b) ? `<div class="t-acts">${b.filter(Boolean).map(hx).join('')}</div>` : (b ? hx(b) : '');
    const history = acts.includes('data-a="undo"') ? M.hist[0] : null;
    const redo = /data-a="(redo|again)"/.test(acts) ? M.redo : null;
    const key = m?.key || '';
    if (key) {
      for (let i = pendingToasts.length - 1; i >= 0; i--) {
        if (pendingToasts[i].key === key) pendingToasts.splice(i, 1);
      }
      if (currentToast?.key === key) currentToast = null;
    }
    if (currentToast) {
      if (!Number.isFinite(currentToast.ms) || currentToast.ms <= 0) pendingToasts.push(currentToast);
      else {
        currentToast.ms = currentToast.until - Date.now();
        if (currentToast.ms > 0) pendingToasts.push(currentToast);
      }
    }
    // 連続完了のまとめ表示は、同じ組の個別表示を置き換える。
    if (b === ALL && history?.g) {
      for (let i = pendingToasts.length - 1; i >= 0; i--) {
        if (pendingToasts[i].history?.g === history.g) pendingToasts.splice(i, 1);
      }
    }
    if (b === UN && M.tidyOpen && M.mode === 'one') ms = 4000;
    const body = note(m) + (m.event ? `<button class="place-open" data-a="sheet" data-v="place" data-i="${E(m.event)}" aria-label="${E(m.t)}"></button>` : '');
    pendingToasts.push({ note: body, html: body + acts, history, redo, group: b === ALL, ms, key, end: m?.end || 0 });
    showToast();
  };
  tray.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    dragToast = { y: e.touches[0].clientY, at: e.timeStamp, moved: false };
    tray.style.transition = '';
  });
  tray.addEventListener('touchmove', e => {
    if (!dragToast) return;
    const dy = Math.max(0, e.touches[0].clientY - dragToast.y);
    if (dy > 5) dragToast.moved = true;
    if (dragToast.moved) {
      const tidy = $('#memo-find .leftover');
      if (tidy) tray.getAnimations?.().forEach(a => a.finish());
      tray.style.translate = '0 ' + (tidy ? Math.min(dy, 24) : dy) + 'px';
    }
  });
  const releaseToast = e => {
    const drag = dragToast;
    dragToast = null;
    if (!drag) return;
    const dy = e.changedTouches[0].clientY - drag.y;
    if (drag.moved || dy > 5) e.preventDefault();
    if (e.type === 'touchend' && (dy >= 36 || (dy >= 10 && dy >= .5 * (e.timeStamp - drag.at)))) return showToast();
    tray.style.transition = 'translate .16s ease-out';
    tray.style.translate = '';
  };
  tray.addEventListener('touchend', releaseToast, { passive: false });
  tray.addEventListener('touchcancel', releaseToast);
  const UN = '<button data-a="undo" data-v="0">元に戻す</button>', ALL = '<button data-a="undo" data-v="0" data-f="g">まとめて戻す</button>';

  /* キーボードが出たら、見えている所にぴったり合わせる。精算では低くなる分はシートを下げず、閉じる状態からは先に上げてページ飛びを防ぐ。 */
  const vv = window.visualViewport, ph = $('#phone'); let tall = innerHeight, kbFloor = 0, kbPre = 0, kbT;
  const kbMem = Net.read('kb', {});
  const kbOri = () => (innerWidth < innerHeight ? 'p' : 'l');
  const kbKind = (e) => (e?.id === 'amt' ? 'amt' : 'text');
  const payInput = (e) => !!(M.sh && e && ['who', 'what', 'amt'].includes(e.id) && $('#sheet')?.contains(e));
  const payTarget = (t) => { const el = t?.closest?.('input#who,input#what,input#amt,.yen label'); return el ? (el.tagName === 'INPUT' ? el : el.querySelector('#amt')) : null; };
  const kbEst = (e) => {
    tall = Math.max(tall, innerHeight);
    const m = kbMem[kbOri()] || {}, k = kbKind(e), raw = m[k] || m[k === 'amt' ? 'text' : 'amt'] || Math.round(Math.min(340, Math.max(220, tall * 0.36)));
    return Math.min(raw, Math.max(0, tall - 200));
  };
  const setGap = (px) => { const s = $('#sheet'); if (s) px > 0 ? s.style.setProperty('--kb-gap', px + 'px') : s.style.removeProperty('--kb-gap'); };
  const resetKb = () => { clearTimeout(kbT); kbPre = kbFloor = 0; setGap(0); ph.classList.remove('kb'); ph.style.height = ph.style.top = ''; };
  const preLift = (e) => {
    if (!vv || vv.scale !== 1 || innerWidth >= 520 || !payInput(e)) return;
    tall = Math.max(tall, innerHeight);
    if (vv.height < tall - 80) return;
    const lift = kbEst(e); if (!lift) return;
    kbPre = kbFloor = lift;
    ph.classList.add('kb'); ph.style.height = vv.height + 'px'; ph.style.top = (vv.offsetTop || 0) + 'px'; setGap(lift);
    clearTimeout(kbT); kbT = setTimeout(() => { if (kbPre) { kbPre = kbFloor = 0; fit(); } }, 600);
  };
  const fit = () => {
    if (!vv || vv.scale !== 1) return;
    tall = Math.max(tall, innerHeight);
    const ae = document.activeElement, openKb = innerWidth < 520 && vv.height < tall - 80 && /^(INPUT|TEXTAREA)$/.test(ae?.tagName);
    if (openKb) { clearTimeout(kbT); kbPre = 0; }
    const kb = openKb || (kbPre > 0 && innerWidth < 520 && payInput(ae));
    ph.classList.toggle('kb', kb); ph.style.height = kb ? vv.height + 'px' : ''; ph.style.top = kb ? vv.offsetTop + 'px' : '';
    if (!kb) { kbPre = kbFloor = 0; clearTimeout(kbT); setGap(0); return void (scrollY && scrollTo(0, 0)); }
    if (payInput(ae)) {
      const actual = Math.max(0, Math.round(tall - vv.height));
      if (openKb && actual >= 80 && actual <= tall * 0.7) {
        const o = kbOri(), k = kbKind(ae); kbMem[o] = kbMem[o] || {};
        if (kbMem[o][k] !== actual) { kbMem[o][k] = actual; Net.write('kb', kbMem); }
      }
      kbFloor = Math.max(kbFloor, actual);
      setGap(Math.max(0, kbFloor - actual));
    } else { kbFloor = 0; setGap(0); }
    const s = $('#sheet'); if (!s.contains(ae) || s.classList.contains('low') || ae.closest('header')) return;
    const r = ae.getBoundingClientRect(), q = s.getBoundingClientRect(), foot = s.querySelector('.foot')?.offsetHeight || 0, qb = s.clientHeight ? q.top + s.clientHeight : q.bottom;
    if (r.top < q.top + 74) s.scrollTop += r.top - q.top - 74; else if (r.bottom > qb - foot - 12) s.scrollTop += r.bottom - qb + foot + 12;
  };

  const popAnchor = (n) => n === 'mailbox' ? '.tools .envelope' : n === 'notices' ? '.tools .bell' : n === 'more' ? '.tools [data-v="more"]' : '';
  const placeMenu = () => {
    const selector = popAnchor(M.sh?.n);
    if (!selector) return;
    const button = $(selector);
    if (!button) return;
    const shade = $('#shade'), frame = shade.getBoundingClientRect(), r = button.getBoundingClientRect();
    shade.style.setProperty('--menu-right', Math.max(16, frame.right - r.right) + 'px');
    shade.style.setProperty('--menu-top', r.bottom - frame.top + 6 + 'px');
    shade.style.setProperty('--menu-center', r.width / 2 + 'px');
    back = button;
  };
  addEventListener('resize', placeMenu);
  const drawSheet = (stay) => {
    const [t, b] = S[M.sh.n](M.sh.i ? find(M.sh.i.split(',')[0]) : undefined, M.sh.i || ''), s = $('#sheet');
    const y = stay ? s.scrollTop : 0;
    const hd = t && typeof t === 'object' && t.input ? `<h2 id="sht" class="sr" tabindex="-1">編集</h2>${t.input}` : `<h2 id="sht" tabindex="-1">${E(t)}</h2>`;
    const menu = !!popAnchor(M.sh.n);
    $('#shade').classList.toggle('top-menu', menu);
    $('#shade').classList.toggle('notice-menu', M.sh.n === 'notices' || M.sh.n === 'mailbox');
    $('#shade').classList.toggle('mail-menu', M.sh.n === 'mailbox');
    if (menu) {
      placeMenu();
      s.innerHTML = `<h2 id="sht" tabindex="-1"${M.sh.notices?.length === 0 ? '' : ' class="sr"'}>${E(t)}</h2>${b}`;
    } else s.innerHTML = `<header><i class="grip"></i>${hd}<button class="x" data-a="hide" aria-label="閉じる">${ic('x')}</button></header>${b}${b.includes('class="foot') ? '' : '<div style="height:calc(24px + env(safe-area-inset-bottom,0px))"></div>'}`;
    if (stay) s.scrollTop = y;
    else { s.style.transform = ''; s.style.animation = 'none'; s.offsetWidth; s.style.animation = ''; s.scrollTop = 0; $('#sht').focus({ preventScroll: true }); }
  }, reguide = () => { if (M.sh?.n === 'help') drawSheet(1); };
  const open = (n, i, w, quiet, plus = false) => {
    let k; if (n.startsWith('trip:')) { [, k] = n.split(':'); i = n.slice(6 + k.length); n = 'trip'; }
    const x = i ? find(i.split(',')[0]) : undefined;
    if (i && !x) return draw();
    const job = n === 'place' ? M.drafts.places?.find(j => j.id === i) : null;
    if (job?.body?.f && !['busy', 'saved', 'later'].includes(job.state)) { n = 'trip'; k = job.body.f; }
    if (n === 'pay' && !i) { n = 'add'; w = 'pay'; }
    if (!M.sh) back = document.activeElement;
    const countdown = n === 'countdown' ? w : null;
    if (n === 'countdown') w = '';
    const memoAdd = n === 'add' && !w && M.tab === 'メモ';
    let retryFix = null;
    if (n === 'add') {
      migrateCountdownDraft();
      if (!M.drafts.add && M.drafts.cdRetry?.length && !memoAdd && (!w || w === 'countdown')) {
        const retry = popCdRetry();
        if (retry) {
          if (retry.id && M.countdowns.some(row => row.id === retry.id)) retryFix = retry;
          else keep('add', { w: 'countdown', t: retry.t, ...(retry.cdDate >= M.T ? { cdDate: retry.cdDate } : {}) });
        }
      }
    }
    const d = M.drafts.add, ok = (v) => v === 'inbox' || v === 'my' || v === 'mutter' || v === 'countdown' || M.lists.some((l) => l.i === v), openL = M.tab === 'リスト' && !M.list && M.openLists?.size === 1 ? [...M.openLists][0] : '';
    M.sh = { n, i, k, text: retryFix ? retryFix.t : d?.t || '', w: retryFix ? 'countdown' : memoAdd ? 'inbox' : w || (M.tab === 'リスト' && (M.list || openL)) || (ok(d?.w) ? d.w : 'inbox'), plan: memoAdd ? '' : d?.plan >= M.T ? d.plan : '', dl: memoAdd ? '' : d?.dl >= M.T ? d.dl : '', got: [], cdRevs: {}, fix: retryFix ? retryFix.id : null, pick: '', open: -1, f: x ? { ...x } : { dir: '', who: '', what: '', put: '', ...M.drafts.pay } };
    if (plus && n === 'add' && !w && M.tab === '今日') {
      M.sh.todayPlus = true;
      if (!d && !retryFix) Object.assign(M.sh, { w: 'my', plan: M.T, autoToday: true });
      else M.sh.autoToday = d?.autoToday && M.sh.plan === M.T;
    }
    if (n === 'add') M.sh.cdDate = retryFix ? (retryFix.cdDate >= M.T ? retryFix.cdDate : '') : d?.cdDate >= M.T ? d.cdDate : '';
    if (n === 'countdown') M.sh.countdown = countdown || null;
    if (n === 'notices') M.sh.notices = M.notices; // 読み直しで行き先が入れ替わらないようにする
    if (n === 'task' && x) { M.sh.ed0 = View.taskInit(x); M.sh.ed = { ...M.sh.ed0 }; M.sh.cal = ''; }
    if (n === 'date' || n === 'ddate') { const o = i.includes(',') ? {} : x, dd = M.drafts['task' + i]?.due ?? o.due; M.sh.side = n === 'date' ? 'plan' : 'due'; M.sh.v0 = { plan: o.where === 'my' && o.plan >= M.T ? o.plan : '', due: dd >= M.T ? dd : '' }; M.sh.v = { ...M.sh.v0 }; }
    clearTimeout(bye); resetKb(); $('#shade').classList.remove('bye'); $('#shade').hidden = false; syncInert();
    hush(); drawSheet(); Fx.mons(); $('#sheet').dataset.d = ''; $('#sheet').classList.remove('pick'); $('#sheet').classList.toggle('low', n === 'add'); if (n === 'add') words(); if ($('#amt')) form();
    /* ＋を押したら、そのまま書きはじめられるように、同時にキーボードを出す */
    if (n === 'add' && !quiet) { const f = field(); if (payInput(f)) preLift(f); f?.focus({ preventScroll: true }); } keepUi();
  };
  /** 知らせの［場所を決める］から来たとき、その予定の画面を開く。none：予定を読み終えても見つからないときに言うこと */
  const toPlace = async (none) => {
    const g = goal.place;
    if (!g || g.done) return;
    if (ready) await ready;
    const x = await Net.marked(M.evs, g.e);
    if (g.done || (!x && !none)) return;
    g.done = 1;
    if (!x) return toast(none, '', 12000);
    if (M.sh) return;
    hush(); open(g.f ? `trip:${g.f}:${x.id}` : 'place', x.id);
    if (g.same && M.sh) { M.sh.same = 1; drawSheet(1); }
  };
  const hide = (e) => { ops.stopCode(); const got = M.sh?.got?.length, sd = $('#shade'); if (got && e !== false) said(); M.sh = null; if ($('#sheet').contains(document.activeElement)) document.activeElement.blur?.(); resetKb(); sd.classList.add('bye'); clearTimeout(bye); bye = setTimeout(() => { sd.hidden = true; $('#sheet').innerHTML = ''; }, 210); keepUi(); syncInert(); if (later) { later = false; redraw(); } if (back?.isConnected) back.focus?.({ preventScroll: true }); };
  /** いま書く欄 */
  const field = () => $(M.sh.w === 'pay' ? '#who' : '#ad');
  /** 続けてやったひとまとまりの件数 */
  const lot = (g) => [...new Set(M.hist.filter((x) => x.g === g).map((x) => x.n.t))].join('、'), many = (g) => new Set(M.hist.filter((x) => x.g === g).flatMap((x) => x.b.map((q) => q[0]))).size;
  /** 追加を閉じたとき：まとめて知らせて、まとめて戻せる */
  const said = () => {
    Fx.check();
    const s = M.sh, rows = s.got.map(id => M.countdowns.find(x => x.id === id)).filter(Boolean);
    if (rows.length) {
      const tasks = s.got.map(find).filter(Boolean);
      const n = rows.length + tasks.length, t = rows.map(x => x.name).concat(tasks.map(x => x.t)).join('、');
      const batch = { g: tasks.length ? s.g : null, rows: rows.map(x => [x.id, s.cdRevs?.[x.id] ?? x.rev]) };
      return toast({ i: 'plus', a: n > 1 ? n + '件を追加' : '追加した', t },
        `<button data-a="undoAdded" data-v="${E(JSON.stringify(batch))}">${n > 1 ? 'まとめて戻す' : '元に戻す'}</button>`);
    }
    const h = M.hist[0];
    if (h?.run === 'add' && h.g === s.g) {
      const n = many(h.g);
      toast(n > 1 ? { i: 'plus', a: `${n}件を追加`, t: lot(h.g) } : h.n, n > 1 ? ALL : UN);
    }
  };
  const addKeep = () => {
    const s = M.sh;
    if (s.fix) return;
    const t = $('#ad').value, hasDate = s.w === 'countdown' && s.cdDate;
    keep('add', t || hasDate ? {
      t, w: s.w === 'pay' ? 'inbox' : s.w, plan: s.plan, dl: s.dl, autoToday: s.autoToday,
      ...(s.cdDate ? { cdDate: s.cdDate } : {})
    } : null);
  };
  /* 「今日 牛乳を買う」「明日 …」：先頭の言葉と空白を、やる日として読む。札を押すと、書いたとおりの文字に戻る。 */
  const DAY = /^(今日|明日)[ \u3000\t]+(\S.*)$/;
  const line = () => { const s = $('#ad').value.trim().replace(/\s*\n\s*/g, ' '), m = M.sh.w !== 'mutter' && M.sh.w !== 'countdown' && !M.sh.raw && DAY.exec(s); return m ? { t: m[2], day: m[1], plan: m[1] === '今日' ? M.T : day(1) } : { t: s }; };
  /** 札と行き先の印を、いまの中身に合わせる。書く欄には触れない（キーボードを閉じないため）。 */
  let was = '';
  const words = () => {
    const s = M.sh; if (!$('#ad')) return;
    if (s.raw && !DAY.test($('#ad').value.trim())) s.raw = false;
    const cd = s.w === 'countdown', ad = $('#ad');
    if (ad.maxLength !== (cd ? 100 : 500)) {
      ad.maxLength = cd ? 100 : 500;
      ad.placeholder = cd ? '名前' : '牛乳を買う';
      ad.setAttribute('aria-label', cd ? '名前' : '追加すること');
    }
    const pay = s.w === 'pay', a = line(), plan = cd ? s.cdDate : a.day ? a.plan : s.plan, w = !pay && a.day ? 'my' : s.w, sw = $('#ak .sw'), ch = $('#ch'), html = pay ? was : chips(w, plan, s.dl), c = $('#cal');
    $('#sheet').classList.toggle('pick', !!s.pick); if (c.hidden === !!s.pick) { c.hidden = !s.pick; if (s.pick) Fx.page(c, 1); } c.innerHTML = s.pick ? pickCal(s, plan) : ''; Fx.mons();
    [...sw.querySelectorAll('button')].forEach((b, k) => { const on = b.dataset.v === kindOf(w); b.setAttribute('aria-pressed', on); if (on) sw.style.setProperty('--at', k); });
    if (html !== was || !ch.firstChild) { const x = ch.scrollLeft, k = ch.dataset.k; ch.innerHTML = was = html; ch.dataset.k = w + s.pick; ch.scrollLeft = k === ch.dataset.k ? x : 0; if (k !== ch.dataset.k) Fx.page(ch, 1); const on = !s.pick && ch.querySelector('[aria-pressed=true]:last-of-type'); if (on) ch.scrollLeft = 999; if (a.day && !s.pick) Fx.pop(ch.querySelector('[aria-pressed=true]')); }
    $('#fa').classList.toggle('fix', !!s.fix && !pay); $('#fp').classList.toggle('fix', !!s.fix && pay); $('#got').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === s.fix));
  };
  const bad = (m, f) => { if ($('#er')) { $('#er').textContent = m; if (m && f) Fx.shake($('#er')); } const el = f && $(f); if (el) { if (payInput(el)) preLift(el); el.focus({ preventScroll: true }); } };

  /** 精算：書いたことを覚えて、印を合わせる。ボタンの文は変えない。 */
  const form = () => {
    const f = M.sh.f; Object.assign(f, { who: $('#who').value, what: $('#what').value, put: $('#amt').value }); if (!M.sh.i && !M.sh.fix) keep('pay', { dir: f.dir, who: f.who, what: f.what, put: f.put });
    document.querySelectorAll('#sheet [data-a=dir]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === f.dir)); document.querySelectorAll('#sheet [data-a=whoPick]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === f.who.trim())); const d = $('#sheet .sw.dir'); d.style.setProperty('--at', f.dir === '支払い' ? 1 : 0); d.dataset.d = f.dir; $('#sheet').dataset.d = f.dir; $('#sheet .yen i').textContent = f.dir && f.put.trim() ? (f.dir === '請求' ? '+' : '−') : '';
    $('#sheet .un').setAttribute('aria-pressed', !f.put.trim());
    const g = $('#sheet .go[data-a=pay]'), sig = [f.dir, f.who, f.what, f.put].join('\n'); if (g) { M.sh.sig ??= sig; g.disabled = sig === M.sh.sig; } // 直していないうちは、保存は押せない
  };
  const fill = (f) => { Object.assign(M.sh.f, f); $('#who').value = f.who; $('#what').value = f.what; $('#amt').value = f.put; form(); };

  const resetFlt = (keepOn) => { M.flt = { open: '', on: !!keepOn, span: '', from: '', to: '', list: '', st: '' }; };
  const syncFlt = (keepPop) => {
    const f = M.flt, bar = $('.qflt'), pop = $('.qpop');
    if (bar) { bar.hidden = !(f.on || f.open || View.fltActive(f)); bar.innerHTML = View.fltBarHtml(f); }
    if (pop && !keepPop) { pop.hidden = !f.open; pop.innerHTML = View.fltPopHtml(f); }
  };
  const ops = AppActions.create({ redraw, $, clone, keep, popCdRetry, uid, PLACE, snap, load, applyLoad, loadEvents, enterPair, draw, hush, toast, dropToast, UN, ALL, drawSheet, reguide, open, hide, openTidySheet, closeTidySheet, field, lot, many, addKeep, line, words, bad, form, fill, keepUi, resetFlt, syncFlt, runSearch: (t) => search(t), clearSearch: () => { M.memoQ = ''; const inp = $('#q'); if (!inp) return; inp.value = ''; resetFlt(1); syncFlt(); search(1); inp.focus({ preventScroll: true }); } });
  const { A, settle } = ops;

  /* 保存の答え。うまくいかなかったものは、Google の今の中身に合わせて、わけを伝える。 */
  const SAY = { has_children: '中に小さなタスクがあるので、ここでは動かせないモ〜〜', klms: 'K-LMS の課題なので、そこは変えられないモ〜〜', repeat: 'くり返しのタスクなので、Google タスクで変えてほしいモ〜〜', recurrence: 'くり返しのタスクなので、Google タスクで変えてほしいモ〜〜', assigned: 'ほかの場所から来たタスクなので、動かせないモ〜〜', nolist: '入れる先のリストが見つからないモ〜〜' };
  function result(out) {
    saved++;
    // 保存直後の読み込みで先に見えた実番号の行を、端末の行と一本にする。
    for (const o of out) {
      if (o.r.n && o.id !== o.r.n.i && !Net.pending(o.r.n.i)) M.items = M.items.filter(x => x.id !== o.r.n.i);
      if (o.list && M.lists.some(l => l.i === o.q.temp)) M.lists = M.lists.filter(l => l.i !== o.list.i || l.i === o.q.temp);
    }
    if (out[0]?.q.k === 'countdown') {
      const { q, r } = out[0];
      if (!Net.pending(q.id)) {
        M.countdowns = M.countdowns.filter(x => x.id !== q.id);
        const row = r.row === undefined ? q.before : r.row;
        if (row) M.countdowns.push(row);
      }
      if (!['ok', 'same'].includes(r.s)) {
        want = true;
        const s = M.sh, existing = M.countdowns.find(x => x.id === q.id) || null, inGot = s?.n === 'add' && s.got.includes(q.id);
        if (inGot) {
          if (!existing) {
            s.got = s.got.filter(id => id !== q.id);
            delete s.cdRevs?.[q.id];
            if (s.fix === q.id) s.fix = null;
          } else if (s.cdRevs?.[q.id] === q.rev) {
            if (q.before) s.cdRevs[q.id] = q.before.rev;
            else delete s.cdRevs[q.id];
          }
          $('#got').innerHTML = gotRows();
        }
        if (q.value && (!q.before || inGot) && !(s?.n === 'add' && s.fix === q.id)) {
          if (s?.n === 'add' && s.w === 'countdown' && !s.fix && !$('#ad').value && !s.cdDate) {
            $('#ad').value = q.value.name;
            s.cdDate = q.value.date;
            if (existing) s.fix = q.id;
            else addKeep();
            words();
          } else if (!existing && !M.drafts.add && !(s?.n === 'add' && s.w === 'countdown' && ($('#ad').value || s.cdDate))) {
            keep('add', { w: 'countdown', t: q.value.name, cdDate: q.value.date });
          } else {
            keep('cdRetry', [...(M.drafts.cdRetry || []), { t: q.value.name, cdDate: q.value.date, ...(existing ? { id: q.id } : {}) }]);
          }
        }
        if (inGot) words();
        hush();
        toast({ i: 'bad', a: r.s === 'full' ? '保存する空きが足りないモ〜〜' : r.s === 'conflict' ? 'ほかで変わったモ〜〜' : '残り日数を保存できなかったモ〜〜', t: q.value?.name || q.before?.name }, '', 12000);
      }
      M.offline = false; M.stop = ''; snap(); redraw(); return;
    }
    const pinNo = out.filter((o) => o.q.k === 'pin' && !['ok', 'same'].includes(o.r.s));
    const archNo = out.filter((o) => o.q.k === 'archive' && !['ok', 'same'].includes(o.r.s));
    const no = out.filter((o) => o.q.k !== 'pin' && o.q.k !== 'archive' && !['ok', 'same'].includes(o.r.s));
    out.forEach((o) => {
      if (o.list) { M.lists = M.lists.map((l) => (l.i === o.q.temp ? o.list : l)); M.items.forEach((x) => { if (x.where === o.q.temp) x.where = o.list.i; }); M.hist.forEach((h) => h.b.forEach((q) => { if (q[1]?.where === o.q.temp) q[1].where = o.list.i; })); if (M.list === o.q.temp) M.list = o.list.i; }
      if (!o.id || Net.pending(o.id)) return;
      const k = M.items.findIndex((x) => x.id === o.id);
      if (o.q.k === 'pin') {
        if (k >= 0 && !['ok', 'same'].includes(o.r.s)) { if (o.q.pin) delete M.items[k].pin; else M.items[k].pin = 1; }
        return;
      }
      if (o.q.k === 'archive') {
        if (k >= 0 && !['ok', 'same'].includes(o.r.s)) { if (o.q.archive) delete M.items[k].arch; else M.items[k].arch = 1; }
        return;
      }
      if (o.q.k === 'change' && o.q.to?.done && !o.q.to.deleted && no.includes(o)) {
        M.finishing.delete(o.id);
        // 保存失敗で現在の行も返らなかった場合は、完了直前の控えに戻す。
        if (!o.r.n && o.r.s === 'failed' && k >= 0) {
          const before = M.hist.find(h => h.b.some(([id]) => id === o.id));
          if (before?.rowDone) { M.items[k] = { ...before.b[0][1] }; return; }
        }
      }
      if (o.r.n) { const x = fromServer(o.r.n, o.id); if (k >= 0) { if (M.items[k].hold && x.done) x.hold = true; if (M.items[k].addedAt) x.addedAt = M.items[k].addedAt; if (!x.at && M.items[k].at) x.at = M.items[k].at; M.items[k] = x; } else M.items.push(x); } else if (k >= 0 && no.includes(o)) M.items.splice(k, 1);
    });
    M.offline = false; M.stop = '';
    if (pinNo.length && !no.length && pinNo.some((o) => o.r.s !== 'unsupported')) {
      toast('固定を保存できなかったモ〜〜', '', 6000);
    } else if (archNo.length && !no.length && archNo.some((o) => o.r.s !== 'unsupported')) {
      toast('アーカイブを保存できなかったモ〜〜', '', 6000);
    }
    if (no.length) {
      const o = no[0], w = o.r.s, ids = no.map((x) => x.id), h = M.hist.find((x) => x.b.some((q) => ids.includes(q[0])));
      M.redo = null; if (h) M.hist = M.hist.filter((x) => !x.b.some((q) => ids.includes(q[0])));
      const again = ['failed', 'partial'].includes(w), text = o.q.k === 'add' ? no.map((x) => x.q.titles[x.q.ids.indexOf(x.id)]).join('\n') : '';
      const mutter = o.q.k === 'add' && h?.form?.w === 'mutter';
      if (text && w !== 'unknown' && !M.drafts.add) {
        keep('add', mutter ? h.form : { t: text, w: o.q.to, plan: o.q.due || '' });
        if (mutter && M.sh?.n === 'add' && M.sh.w === 'mutter' && !M.sh.fix && !$('#ad').value) {
          $('#ad').value = text;
          M.sh.got = M.sh.got.filter(id => !ids.includes(id));
          $('#got').innerHTML = gotRows();
          words();
        }
      }
      if (o.q.k === 'pay' && w !== 'unknown') keep('pay', o.q.form);
      ops.setRedo(again && o.q.k === 'change' ? { t: '変えた', c: no.map((x) => [x.id, x.q.to]) } : null);
      want = true;
      const er = (m, b, ms) => { const [p, ...q] = m.split('。'), who = no.map((x) => find(x.id)?.t || (x.q.titles ? x.q.titles[x.q.ids.indexOf(x.id)] : x.q.title || x.q.name)).filter(Boolean); toast({ i: 'bad', a: p, t: [who.length > 1 ? `${who[0]} ほか${who.length - 1}件` : who[0], q.join('。')].filter(Boolean).join('　') }, b, ms); };
      er(o.problem ? o.problem.replace(/🐮/g, '').replace(/\n/g, '') : SAY[o.r.why] || (w === 'conflict' ? 'ほかで変わっていたので、いまの中身に合わせたモ〜〜' : w === 'gone' ? 'もう Google タスクにないモ〜〜' : w === 'unknown' ? '入ったか確かめられなかったモ〜〜。一覧を見てほしいモ〜〜' : o.q.k === 'change' ? '保存できなくて、いまの中身に合わせたモ〜〜' : '入れられなかったモ〜〜。書いたものは残っています'), ops.redo() ? '<button data-a="retry">もう一度</button>' : o.q.k !== 'change' && w === 'failed' ? `<button data-a="sheet" data-v="${o.q.k === 'pay' ? 'pay' : 'add'}">もう一度</button>` : '', 20000);
      if (M.sh?.i && !find(M.sh.i.split(',')[0])) hide();
    }
    snap(); redraw();
  }
  const idle = () => { M.waiting = 0; if (want) load(); else redraw(); };

  let fltBlurT, press;
  const inSearch = (t) => t.closest?.('.qwrap') && !t.closest?.('.memo-arch-btn,.memo-sel-btn');
  document.addEventListener('pointerdown', (e) => {
    if (press && e.isPrimary === false) { press.moved = true; return; }
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    if (inSearch(e.target)) clearTimeout(fltBlurT);
  }, true);
  const trackPress = (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (e.type === 'pointercancel' || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press.moved = true;
  };
  for (const type of ['pointermove', 'pointerup', 'pointercancel']) document.addEventListener(type, trackPress, true);
  const hasDraft = () => [...$('#sheet').querySelectorAll('input:not([type]),input[type=text],textarea,#cdDate')].some((el) => {
    if (el.closest?.('[hidden]')) return false;
    if (el.id === 'cdName' || el.id === 'cdDate') return M.sh.countdown ? el.value !== el.defaultValue : !!el.value;
    if (el.id === 'pl') return el.value !== el.defaultValue || !!M.drafts['place' + M.sh.i];
    if (el.id === 'tn') return el.value !== M.sh.ed0.t;
    if (['who', 'what', 'amt'].includes(el.id) && M.sh.n === 'pay') return !$('#sheet [data-a=pay]').disabled;
    return !!el.value;
  });
  const cancelBackground = (t) => {
    if (M.sh) {
      if (t.id === 'shade' && !hasDraft()) hide();
      return;
    }
    if (t.closest?.('button,input,textarea,a,label,summary,.row,.memo-card,.pin-bar,#memo-find,#tabs,#toast,#bulk,#tidy-bulk')) return;
    if (M.tidyOpen) {
      if (t.id === 'tidy-sh') closeTidySheet();
      else if (M.sel && t.closest?.('#tidy-body')) A.select();
    } else if (M.memoSel && t.closest?.('#view')) A.memoSelClose();
  };
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest?.('.qwrap') && !e.target.closest?.('input')) e.preventDefault();
  });
  document.addEventListener('click', (e) => {
    const moved = press?.moved && e.detail !== 0;
    press = null;
    const yagura = e.target.closest('a.yagura');
    if (yagura?.href) {
      if (!M.yaguraLink) return e.preventDefault();
      if (window.liff?.isInClient?.()) {
        e.preventDefault();
        window.liff.openWindow({ url: M.yaguraLink, external: true });
      }
      return;
    }
    if (!moved && !inSearch(e.target) && (M.flt.open || M.flt.on)) {
      M.flt.open = ''; M.flt.on = false; syncFlt();
    }
    const b = e.target.matches('.hx>input') ? e.target.previousElementSibling : e.target.closest('[data-a]');
    if (performance.now() < ops.lock() && b?.dataset.a !== 'undo') return;
    if (b) {
      if (b.disabled || !A[b.dataset.a]) return;
      if (moved && b.dataset.a === 'countdown' && b.closest('.countdown-strip')) return;
      const anchor = popAnchor(M.sh?.n);
      if (anchor && b.matches(anchor)) return hide();
      if (b.dataset.a === 'undo' && tray.contains?.(b)) {
        const k = M.hist.indexOf(currentToast?.history);
        if (!canUndoToast(currentToast, k)) return showToast();
        return A.undo(k, b);
      }
      A[b.dataset.a](b.dataset.v, b);
    } else if (!moved) cancelBackground(e.target);
  });
  let memoY = null;
  const search = (typed) => {
    const inp = $('#q'), ls = $('#ls'), res = $('#res'), clr = $('.qclr'), selecting = M.tab === 'メモ' && !!M.memoSel;
    const q = (inp ? inp.value : selecting ? M.memoQ : '').trim().toLowerCase(), on = !!q || View.fltActive();
    if (clr && inp) clr.hidden = !on;
    if ((!inp && !selecting) || !ls || !res) return;
    const a = on ? View.filterItems(q) : [];
    const v = $('#view'), wasHidden = ls.hidden;
    if (typed && (M.tab === 'メモ' || M.tab === 'リスト') && on && !wasHidden) memoY = v.scrollTop;
    ls.hidden = on; res.innerHTML = !on ? '' : a.length ? `<ul class="card">${a.map((x) => {
      const meta = E(name(x.where)) + (sub(x) ? '、' + sub(x) : '') + (x.done ? '、完了' : '');
      const tag = x.arch === 1 || x.arch === true ? `<span class="arch-tag" aria-label="アーカイブ">${ic('arch')}</span>` : '';
      if (selecting) {
        const picked = M.memoSel.has(x.id);
        return `<li class="row pick${picked ? ' picked' : ''}${x.done ? ' on' : ''}" data-id="${E(x.id)}"><button class="b" style="padding-left:0" data-a="memoTick" data-v="${E(x.id)}" aria-pressed="${picked}"><span class="chk" style="flex:none"><i>${ic('ok')}</i></span><span><span class="t">${E(x.t)}</span><small>${meta}</small></span>${tag}</button></li>`;
      }
      return `<li class="row p${x.done ? ' on' : ''}" data-id="${E(x.id)}"><button class="b" data-a="sheet" data-v="detail" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span><small>${meta}</small></span>${tag}${ic('r')}</button></li>`;
    }).join('')}</ul>` : '<div class="card none">見つからないモ〜〜</div>';
    if (typed && (M.tab === 'メモ' || M.tab === 'リスト')) {
      if (on) v.scrollTop = 0;
      else if (wasHidden) { v.scrollTop = memoY ?? (M.tab === 'メモ' ? v.scrollHeight : 0); memoY = null; }
    }
  };
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); addEventListener('orientationchange', () => { tall = 0; resetKb(); });
  for (const n of ['focusin', 'focusout']) document.addEventListener(n, (e) => {
    if (n === 'focusin' && (e.target?.id === 'q' || (e.target?.closest?.('.qwrap') && !e.target?.closest?.('.memo-arch-btn,.memo-sel-btn')))) { clearTimeout(fltBlurT); if (!M.flt.on) { M.flt.on = true; syncFlt(); } }
    if (n === 'focusout' && (e.target?.id === 'q' || e.target?.closest?.('.qwrap'))) {
      if (!e.relatedTarget?.closest?.('.qwrap')) {
        clearTimeout(fltBlurT);
        fltBlurT = setTimeout(() => { if (press || document.activeElement?.closest?.('.qwrap') || M.flt.open) return; M.flt.on = false; syncFlt(); }, 180);
      }
    }
    setTimeout(fit, 60); setTimeout(fit, 400);
  });
  const syncPair = () => {
    const inp = $('#code');
    let raw = (inp?.value || '').normalize('NFKC').replace(/\s+/g, '');
    if (raw.length > 8 && /^\d+$/.test(raw)) { raw = raw.slice(0, 8); if (inp) inp.value = raw; }
    const digits = raw.replace(/\D/g, '').slice(0, 8), chs = document.querySelectorAll('#codeBox .code-ch');
    for (let i = 0; i < chs.length; i++) {
      chs[i].textContent = digits[i] || '';
      chs[i].classList.toggle('cur', i === digits.length);
      chs[i].classList.toggle('end', digits.length === 8 && i === 7);
    }
    const b = $('[data-a=pair]'); if (!b) return;
    const ok = /^\d{8}$/.test(raw); b.disabled = !ok; b.classList.toggle('go', ok);
  };
  const onFltDate = (t) => {
    if (t.id !== 'qf-from' && t.id !== 'qf-to') return false;
    M.flt.span = 'range';
    if (t.id === 'qf-from') M.flt.from = t.value || '';
    else M.flt.to = t.value || '';
    syncFlt(1); search(1);
    return true;
  };
  document.addEventListener('change', (e) => { onFltDate(e.target); });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'code') return syncPair();
    if (e.target.id === 'q') { if (M.tab === 'メモ') M.memoQ = e.target.value; return search(1); }
    if (onFltDate(e.target)) return;
    const s = M.sh; if (!s) return;
    if (e.target.id === 'far') { const v = e.target.value; if (v) s.mon = v.slice(0, 7); if (v) s.n === 'add' ? A.strip(v) : s.n === 'task' ? A.tday(v) : A.day(v); return; }
    if (e.target.id === 'ad') { addKeep(); words(); }
    if (s.n === 'task' && $('#tn') && s.ed) { s.ed.t = $('#tn').value; const g = $('#sheet [data-a=taskOk]'); if (g) g.disabled = !View.taskDirty(s.ed, s.ed0); }
    if (['who', 'what', 'amt'].includes(e.target.id)) form();
    if (e.target.id === 'pl') {
      bad('');
      $('#opt').textContent = '';
    }
    if (['place', 'trip'].includes(s.n) && $('#pl')) keep('place' + s.i, $('#pl').value);
  });
  document.addEventListener('keydown', (e) => {
    press = null;
    if (e.key === 'Escape') { if (M.sh) hide(); else if (M.tidyOpen) closeTidySheet(); else if (M.memoSel) A.memoSelClose(); else if (M.flt.open) { M.flt.open = ''; syncFlt(); } }
    /* 改行キーで1件入る。漢字の変換を決めるための改行は、数えない。 */
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    const id = e.target.id;
    if (M.pair && id === 'code') { e.preventDefault(); return A.pair(); }
    if (id === 'q' && !e.target.value.trim()) { e.preventDefault(); return e.target.blur(); }
    if (!M.sh) return;
    if (M.sh.n === 'add' && ['ad', 'who', 'what', 'amt'].includes(id)) {
      e.preventDefault();
      const next = { who: '#what', what: '#amt' }[id];
      if (next && (M.sh.f.dir || ['#who', '#what', '#amt'].some(k => $(k).value.trim()))) return $(next).focus({ preventScroll: true });
      return A.add();
    }
    if (['nl', 'pl', 'cdName', 'cdDate'].includes(id) && !e.target.value.trim()) {
      e.preventDefault();
      if (id === 'cdName' || id === 'cdDate') return A.saveCountdown();
      hide();
    }
  });
  document.addEventListener('paste', (e) => { const t = e.target.id === 'ad' && e.clipboardData?.getData('text'); if (t && /\n/.test(t)) { e.preventDefault(); e.target.setRangeText(t.trim().replace(/\s*\n\s*/g, ' '), e.target.selectionStart, e.target.selectionEnd, 'end'); e.target.dispatchEvent(new Event('input', { bubbles: true })); } });
  // 開いたまま日本の午前0時を越えたときも、残り日数を更新する。
  function scheduleMidnight() {
    const wait = 864e5 - (Date.now() + 324e5) % 864e5;
    setTimeout(() => {
      if (M.countdowns.length && !document.hidden && M.T !== dayOf(Date.now())) load();
      scheduleMidnight();
    }, wait + 100);
  }
  scheduleMidnight();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { settle(); return; } if (M.install || M.pair) return; Net.flush(); if (M.app || Date.now() - loadedAt > 60000 || M.T !== dayOf(Date.now())) load(); });
  window.addEventListener('online', () => { if (M.install || M.pair) return; M.offline ? A.online() : Net.flush(); });

  /* ---- 始める：前の中身をすぐ出して、うしろで新しくする ---- */
  M.app = Boolean(Net.isApp?.());
  if (goal.install && !M.app && !Net.inLine?.()) {
    M.install = true; $('#tabs').style.display = 'none';
    Net.start({ result, idle, stuck, changed: redraw }).then(() => { M.loading = false; draw(1); }).catch(() => { M.loading = false; M.stop = WHY.door; draw(1); });
    return;
  }
  if (!(M.app && !Net.hasDt?.())) {
    const s0 = Net.read('snap', null);
    if (s0) { Object.assign(M, { countdowns: s0.countdowns || [], items: s0.items, notices: validNotices(s0.notices), evs: s0.evs, lists: s0.lists, ask: s0.ask, at: s0.at, streak: s0.streak || null }); if (s0.T !== M.T) M.items = M.items.filter((x) => !x.done || Net.pending(x.id)); settle(); }
    else overlay([], M.T);
    const h0 = Net.read('hist', null); if (h0 && h0.T === M.T) M.hist = h0.h; // 開き直しても、その日のうちは戻せる
    M.days = Net.read('days', []);
  }
  Fx.drag($('#sheet'), hide);
  if ($('#tidy-s') && Fx.sheetDrag) {
    Fx.sheetDrag($('#tidy-s'), {
      canStart: () => M.tidyOpen && !M.sh && !Fx.busy(),
      canMove: () => M.tidyOpen && !M.sh && !Fx.busy(),
      getScrollEl: (target) => {
        const b = $('#tidy-body');
        return b && target.closest('#tidy-body') && b.scrollHeight > b.clientHeight + 1 ? b : null;
      },
      onClose: () => closeTidySheet()
    });
  }
  if ($('#tidy-body')) Fx.swipe($('#tidy-body'), (e) => [e.querySelector('[data-a=skip]'), e.querySelector('[data-a=plan][data-f=plan]')]);
  Fx.span($('#view'), () => (M.tab === '今日' && !M.sh && !M.tidyOpen && !M.pair && !M.install && !Stats.isOpen() && !$('#hi') ? M.span : ''), (v) => A.span(v));
  window.ListOrder?.bind($('#view'), () => M.tab === 'リスト' && !M.list && !M.sh && !M.tidyOpen && !M.pair && !M.install && !Stats.isOpen() && !$('#hi') && !Fx.busy(), () => draw());
  Fx.listBack?.($('#view'), () => M.tab === 'リスト' && !!M.list && !M.sh && !M.tidyOpen && !M.pair && !M.install && !Stats.isOpen() && !$('#hi'), () => A.list(''));
  Fx.longPress?.($('#view'), '.memo-row[data-id]:not(.pick):not(.memo-nosel)', (id) => { if (M.tab === 'メモ' && M.memoView !== 'アーカイブ' && !M.memoSel && !M.sh && !M.tidyOpen && !M.pair && !M.install && !Stats.isOpen() && !$('#hi')) A.pin(id); });
  Fx.rowSwipe?.($('#view'), {
    canRow: (r) => M.tab !== '精算' && !M.memoSel && !M.sh && !M.tidyOpen && !M.pair && !M.install && !Stats.isOpen() && !$('#hi') && !!find(r.dataset.id),
    leftMode: (id, r) => {
      const x = find(id); if (!x || x.rep) return '';
      if (M.tab === 'メモ' && M.memoView === 'アーカイブ') return !x.bad && !x.kl && x.arch ? 'unarchive' : '';
      if (M.tab === 'メモ') return !x.bad && !x.kl && !x.pin && !r?.closest?.('.pin-bar') ? 'archive' : '';
      return 'del';
    },
    onDone: (id, dx) => A.swipeDone(id, dx),
    onArchive: (id) => A.archive(id, 'swipe'),
    onDel: (id) => A.del('', { dataset: { i: id } })
  });
  $('#view').addEventListener('scroll', (e) => { if (e.target.className === 'reel') { clearTimeout(gliding); gliding = setTimeout(rested, 110); } }, true);
  /* 書いている途中にボタンを押しても、キーボードを閉じない（画面が上下に動かないように） */
const writing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && $('#sheet').contains(document.activeElement), low = (t) => t.closest('#sheet.low') && !t.closest('input,textarea,label,[data-a=hide]');
  Fx.months($('#sheet'), (v) => A.mon(v));
  $('#sheet').addEventListener('mousedown', (e) => { if (low(e.target) && writing()) e.preventDefault(); });
  /* iPhone では、ボタンに触れただけで書く欄から外れてキーボードが閉じる。指が離れたところで止めて、押したことだけを伝える。
     精算の欄は、押したときに preventScroll で focus し（閉じていれば先にシートを上げる）、iOS のページ飛びを防ぐ。 */
  let tp = null, pt = null;
  // HTTPS は指で押したリンクの標準動作に任せる。
  $('#sheet').addEventListener('click', e => {
    const mail = M.sh?.n === 'mailbox';
    if (!mail && M.sh?.n !== 'notices') return;
    const link = e.target.closest('a.b'), href = link?.getAttribute('href');
    if (!href) return;
    const key = mail ? 'readMail' : 'readNotices';
    const id = mail ? link.dataset.read : M.sh.notices[link.dataset.read]?.id;
    if (id != null && !M[key].has(id)) {
      M[key].add(id);
      Net.write(key, [...M[key]]);
      link.querySelector('.unread .sr')?.remove();
      link.querySelector('.unread')?.classList.remove('unread');
      if (!mail) draw();
    }
    if (!href?.startsWith('claude://')) return;
    e.preventDefault();
    window.location.href = href;
  });
  $('#sheet').addEventListener('touchstart', (e) => {
    const q = e.touches[0], inp = e.touches.length === 1 && vv && innerWidth < 520 ? payTarget(e.target) : null;
    pt = inp && document.activeElement !== inp ? { x: q.clientX, y: q.clientY, inp } : null;
    tp = e.touches.length === 1 && low(e.target) && writing() ? { x: q.clientX, y: q.clientY, t: e.target } : null;
  }, { passive: true });
  $('#sheet').addEventListener('touchend', (e) => {
    const p = tp, f = pt, q = e.changedTouches[0]; tp = pt = null;
    if (f && document.activeElement !== f.inp && e.cancelable && Math.hypot(q.clientX - f.x, q.clientY - f.y) <= 10) { e.preventDefault(); preLift(f.inp); f.inp.focus({ preventScroll: true }); return; }
    if (!p || !e.cancelable || Math.hypot(q.clientX - p.x, q.clientY - p.y) > 10) return; e.preventDefault(); const b = p.t.closest('button'); if (b && !b.disabled) b.click();
  }, { passive: false });
  if (M.app && !Net.hasDt?.()) {
    M.drafts = {}; M.pair = true; draw(1);
    Net.start({ result, idle, stuck, changed: redraw }).then(() => { M.loading = false; }).catch(() => { M.loading = false; M.pair = false; stuck('door'); });
    return;
  }
  const u0 = lastUi(); let startTidy = false;
  if (u0) {
    const tab = ['メモ', '今日', 'リスト', '精算'].includes(u0.tab) ? u0.tab : '今日';
    Object.assign(M, { tab, span: u0.span, tidy: TIDY.includes(u0.tidy) ? u0.tidy : TIDY[0], mode: u0.mode, list: u0.list });
    if (M.list && !M.lists.some((l) => l.i === M.list)) M.list = null;
  } else if (goal.tidy) { M.tab = '今日'; startTidy = true; } else if (goal.tab) M.tab = goal.tab;
  if (goal.tidyIds) { M.tab = '今日'; startTidy = true; }
  draw(1); if (startTidy) openTidySheet(undefined, goal.tidyIds); if (!u0 && goal.add) open('add'); if (goal.guide) { Guide.go(goal.guide); open('help'); }
  if (u0?.sh) open(u0.sh, '', u0.cd ? 'countdown' : '', 1); else if (!u0) Fx.stagger(document.querySelectorAll('#view .row'));
  /* LINE からの最初の1回は、LINE が正しいアドレスで開き直す。それをすぐ済ませる（あとに回すと、使っている途中で画面が戻る）。 */
  const first = !M.app && !window.VINIX.base && new URLSearchParams(location.search).has('liff.state') ? Net.line().catch(() => {}) : null;
  // 開き直し前に保存済みの予定を開かない。LINE が応答しない時も出迎えと同じ2秒で進む。
  const ready = goal.place && first ? Promise.race([first, new Promise(resolve => setTimeout(resolve, 2000))]) : first;
  if (goal.place) {
    toast({ i: 'pin', a: '場所の画面を開いています' }, '', 60000);
    toPlace();
  }
  Stats.greet(u0, goal, first);
  Net.start({ result, idle, stuck, changed: redraw }).then(async () => {
    await ready;
    await load();
    if (goal.guide) Guide.load(reguide); if (!M.app && !window.VINIX.base) Net.line().catch(() => {});
  }).catch(() => { M.loading = false; ops.checkPlaces(false); stuck('door'); });
})();
