/* 1枚画面の操作と変更（op・undo・各ボタンの動き）。app.js から呼ばれる。 */
window.AppActions = (() => {
  const create = (ctx) => {
    const { M, G, E, ic, cnt, TIDY, kindOf, gotRows, chain, payText, score, DIR, streak, find, name, late, hm, atOf, md, dn, diff, yen } = View;
    const { $, clone, keep, popCdRetry, uid, PLACE, snap, load, applyLoad, loadEvents, enterPair, draw, hush, toast, dropToast, UN, ALL, drawSheet, reguide, open, hide, openTidySheet, closeTidySheet, field, lot, many, addKeep, line, words, bad, form, fill, keepUi, resetFlt, syncFlt, runSearch, clearSearch } = ctx;
    let again = null, lock = 0, pos = {}, redo = null, codeTimer = 0, pairing = false, addSeq = 0;
    const SERVER_ERR = new Set(['auth', 'busy', 'stopped', 'bad', 'error']);
    const stopCode = () => { clearTimeout(codeTimer); codeTimer = 0; };
    const startCode = (s) => {
      stopCode();
      const tick = () => {
        if (M.sh !== s || !s.code) return stopCode();
        const left = Math.max(0, Math.ceil((s.code.exp - Date.now()) / 1000));
        if (!left) { s.code = null; s.copied = false; stopCode(); return drawSheet(1); }
        const el = $('#codeLeft'); if (el) el.textContent = `あと ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        codeTimer = setTimeout(tick, 1000);
      };
      codeTimer = setTimeout(tick, 1000);
    };
    const copyText = async (t) => {
      try { await navigator.clipboard.writeText(t); return true; } catch {
        const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(a); a.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch { /* 下で知らせる */ } a.remove(); return ok;
      }
    };

    /* ---- 変える ---- */
    const st = (x) => (!x ? { deleted: true } : { deleted: false, list: x.where, title: x.t, due: x.plan || '', deadline: x.due || '', done: !!x.done, ...(x.where === 'pay' ? { what: x.what || '' } : {}) });
    /** 前と後のちがいだけを、保存の列に入れる形にする */
    const change = (id, a, b) => {
      const p = st(a), q = st(b), from = {}, to = {};
      (p.deleted !== q.deleted ? ['deleted'] : Object.keys(q)).forEach((k) => { if (p[k] !== q[k]) { from[k] = p[k]; to[k] = q[k]; } });
      /* 消すときは、名前・やる日・完了がこちらの知っているとおりかも確かめてもらう（Google や LINE で変わったものを消さない） */
      if (to.deleted) for (const k of ['title', 'due', 'done']) if (k !== 'title' || (p.title && p.title.trim() === p.title && p.title.length <= 500 && !/[\r\n]/.test(p.title))) from[k] = to[k] = p[k];
      const out = Object.keys(to).length ? [{ k: 'change', id, from, to, ...(b?.wish && to.due ? { y: 1 } : {}) }] : []; // y：一言から日を決めた印。日が過ぎたら元のリストへ戻る
      if (a && b && !!a.pin !== !!b.pin) out.push({ k: 'pin', id, pin: !!b.pin });
      const pa = !!(a && a.arch), qa = !!(b && b.arch);
      if (a && b && pa !== qa && !to.deleted && !to.done && !to.due && !to.deadline && (!('list' in to) || to.list === 'my' || to.list === 'inbox')) out.push({ k: 'archive', id, archive: qa });
      else if (!a && b && qa) out.push({ k: 'archive', id, archive: true });
      return out;
    };
    const restore = (l) => l.forEach(([id, x]) => {
      M.finishing.delete(id);
      const k = M.items.findIndex((y) => y.id === id);
      if (!x) { if (k >= 0) M.items.splice(k, 1); return; }
      const o = clone(x); delete o.hold;
      if (k >= 0) M.items[k] = o; else M.items.push(o);
    });
    const now = (ids) => ids.map((id) => { const x = M.items.find((y) => y.id === id); return [id, x ? clone(x) : null]; });
    const stopped = () => { if (!M.offline && !M.stop) return false; if (M.sh && $('#er')) bad('つながらなくて、入れられなかったモ〜〜。書いたものは残っています。'); else { if (M.sh) hide(); toast('つながらなくて、変えられなかったモ〜〜'); } draw(); return true; };
    const recordSeen = (ids) => {
      if (!M.tidyOpen || M.mode !== 'one' || !ids?.length) return;
      M.peek = null;
      const id = ids[0], x = find(id);
      if (!x) return;
      M.tidySeen = [{ id, t: x.t, meta: View.sub(x, 0, 1) }, ...M.tidySeen.filter((s) => s.id !== id)].slice(0, 30);
    };
    const saveBatchDone = () => {
      if (!M.tidyIds?.length) return;
      const key = M.tidyIds.join(','), all = Object.assign({}, Net.read?.('batchDone', {}) || {});
      all[key] = { at: Date.now(), ids: (M.tidyDone || []).slice() };
      Object.keys(all).sort((a, b) => (all[b]?.at || 0) - (all[a]?.at || 0)).slice(20).forEach((k) => delete all[k]);
      Net.write?.('batchDone', all);
    };
    const markBatchDone = (ids) => {
      if (!M.tidyIds?.length || !ids?.length) return;
      const next = new Set(M.tidyDone || []);
      ids.forEach((id) => { if (M.tidyIds.includes(id)) next.add(id); });
      M.tidyDone = [...next];
      saveBatchDone();
    };
    const unmarkBatchDone = (ids) => {
      if (!M.tidyIds?.length || !ids?.length) return;
      const drop = new Set(ids);
      M.tidyDone = (M.tidyDone || []).filter((id) => !drop.has(id));
      saveBatchDone();
    };
    /** ids: 変えるもの。fn: 画面の中身を変える。extra: 先に送るもの（追加・精算・新しいリスト） */
    const op = (msg, ids, fn, extra, where = 'right', stay = false) => {
      if (stopped()) return false;
      if (!stay && ids.length === 1) recordSeen(ids);
      const b = now(ids), had = new Set(M.items.map((x) => x.id)), one = M.sh || (M.tidyOpen && M.mode === 'one');
      const batchId = M.tidyOpen && M.tidyIds && !stay && ids.length === 1 ? ids[0] : '';
      fn();
      if (batchId) markBatchDone([batchId]);
      if (M.sel) M.sel = null; if (M.memoSel) M.memoSel = null; if (ids.length === 1) keep('task' + ids[0]);
      M.items.forEach((x) => had.has(x.id) || b.push([x.id, null]));
      const h = { n: msg, t: `${msg.t}　${msg.a}`, b, extra, way: where, ms: Date.now(), ...(batchId ? { batchId } : {}) }; M.redo = null;
      M.hist.unshift(h); M.hist.length = Math.min(M.hist.length, 60);
      if (M.sh && !stay) hide(false);
      Net.push([].concat(extra || []).concat(ids.flatMap((id, n) => change(id, b[n][1], M.items.find((x) => x.id === id)))));
      const next = extra && !ids.length ? () => {} : Fx.card(where); M.front = null; // 追加は、後ろの札を動かさない
      if (!b.length) M.hist.shift(); // 新しいリストだけのときは、戻すものがない
      Stats.dirty(); snap(); draw(); if (!stay) toast(msg, b.length ? UN : ''); if (one && M.tidyOpen) { if (!stay) Fx.buzz(10); next(); if (where === 'right' && !extra) { if (M.tidyIds ? !View.batchItems().length : !cnt(G[M.tidy]())) Fx.party(); } }
      if (one && !stay) lock = performance.now() + 450; // 画面が入れかわった直後は、二度押しを受けない
      return true;
    };
    /** 履歴の c 番目たちを、新しい順に戻して、Google にも送る */
    const roll = (c) => {
      const l = c.sort((a, b) => a - b).map((j) => M.hist[j]), all = [...new Set(l.flatMap((g) => g.b.map((q) => q[0])))], a = now(all);
      M.hist = M.hist.filter((g) => !l.includes(g)); l.forEach((g) => { restore(g.b); if (g.skip) M.skip = M.skip.filter((i) => i !== g.skip); });
      const z = now(all); Net.push(a.flatMap(([id, x], n) => change(id, x, z[n][1]))); Stats.dirty(); snap(); return { l, a, z };
    };
    const title = (x) => (x.where === 'pay' && x.who ? [x.who, x.what].filter(Boolean).join('　') : x.t);
    const at = (x) => (x.where !== 'my' ? name(x.where) : x.plan ? dn(x.plan) : late(x) ? '遅延' : 'Inbox');
    /** 戻した結果を、3つに分けて言う：何をした・どれを・どこからどこへ。ab は [戻す前, 戻した後] */
    const told2 = (ab, skip) => {
      const n = ab.length, [x, y] = ab[0] || [], t = skip ? skip.t : ab.map(([p, q]) => title(q || p)).join('、'), all = (f) => ab.every(([p, q]) => p && q && f(p) === f(x) && f(q) === f(y)) && f(x) !== f(y), arrow = (f) => `<s>${E(f(x))}</s><i>→</i><b>${E(f(y))}</b>`;
      const say = (a, w = '') => ({ i: 'undo', a, t: (n > 1 ? n + '件　' : '') + t, w }); if (skip) return say('スキップをやめた');
      if (ab.every((q) => !q[1])) return say('追加をやめた'); if (ab.every((q) => !q[0])) return say('削除をやめた', n > 1 ? '' : `<b>${E(at(y))}</b>にあります`);
      const dl = (q) => (q.due ? '期限 ' + dn(q.due) : '期限なし');
      for (const f of [(q) => (q.done ? '完了' : '未完了'), (q) => (q.arch ? 'アーカイブ' : 'Inbox'), at, dl, ...(n < 2 ? [(q) => (q.where === 'pay' ? [DIR[q.dir], q.amt == null ? '未定' : yen(q.amt)].join(' ') : q.t)] : [])]) if (all(f)) return say('元に戻した', arrow(f));
      return say('元に戻した');
    };
    const toast2 = (n, b) => toast(n, b, M.tidyOpen && M.mode === 'one' ? 5000 : 8000);
    /** 戻したのを取り消す。次に何かを変えるまで、直前の1回だけ。 */
    const redoIt = () => {
      const r = M.redo; if (!r) return hush(); if (stopped()) return; M.redo = null; const b = now(r.a.map((q) => q[0])); restore(r.a); r.l.forEach((g) => { if (g.skip) M.skip.push(g.skip); if (g.batchId) markBatchDone([g.batchId]); });
      M.hist = r.l.concat(M.hist); M.front = null; Net.push(b.flatMap(([id, x], n) => change(id, x, r.a[n][1]))); Stats.dirty(); snap(); if (M.sh) hide(); draw(); const y = r.a.length === 1 && r.a[0][1]; toast2({ i: 'undo', a: '戻すのをやめた', t: r.n.t, w: y && !y.done ? `<b>${E(at(y))}</b>のままです` : '' }, '');
    };
    /** k番目の操作を戻す。同じものをあとで変えていたら、それも一緒に、新しい順に戻す。 */
    const undo = (v, e) => {
      const k = +v || 0; if (!M.hist[k]) return; const h = M.hist[k], lot = e?.dataset.f === 'g' && h.g; // g：続けてやったひとまとまり
      const c = lot ? [...new Set(M.hist.flatMap((x, j) => (x.g === h.g ? chain(j) : [])))] : chain(k);
      if (c.length > 1 && !lot && e?.dataset.f !== 'all') { M.sh.open = M.sh.open === k ? -1 : k; const y = $('#sheet').scrollTop; drawSheet(1); $('#sheet').scrollTop = y; return; }
      if (stopped()) return;
      const seen = new Set([...document.querySelectorAll('#view [data-id], #tidy-body [data-id]')].map((x) => x.dataset.id)), ids = h.skip ? [h.skip] : h.batchId && !h.b.length ? [h.batchId] : h.b.map((q) => q[0]), { l, a, z } = roll(c);
      l.forEach((g) => { if (g.batchId) unmarkBatchDone([g.batchId]); });
      const say = told2(a.map((q, n) => [q[1], z[n][1]]), h.skip && l.length < 2 ? find(h.skip) : h.batchId && !h.b.length && l.length < 2 ? find(h.batchId) : null);
      const hn = h.n || { i: 'undo', a: h.t, t: '' }; M.redo = { n: l.length > 1 ? { ...hn, t: `${hn.t} など${l.length}つ` } : hn, l, a };
      /* 整理では、戻した札をいちばん前に出し、出ていった方から帰らせる */
      const at = M.tidyOpen && M.mode === 'one' && (M.tidyIds ? (View.batchItems().some((x) => x.id === ids[0]) ? M.tidy : null) : [M.tidy, ...TIDY].find((k) => G[k]().some((x) => x.id === ids[0] && !x.done))); if (at) { M.tidy = at; M.front = ids[0]; }
      const rowSel = (i) => $(M.tidyOpen ? `#tidy-body [data-id="${CSS.escape(i)}"]` : `#view [data-id="${CSS.escape(i)}"]`);
      if (M.sh) hide(); draw(); if (at) Fx.back(h.way); else Fx.home(ids.filter((i) => !seen.has(i)).map(rowSel));
      again = l.length > 1 ? null : h.form;
      const b1 = again ? '<button data-a="again">書き直す</button>' : '<button data-a="redo">戻さない</button>';
      const b2 = M.hist.length ? '<button data-a="undo" data-v="0">元に戻す</button>' : '';
      toast2(say, b2 ? [b1, b2] : b1); Fx.glow(ids.map(rowSel));
    };

    /* 書きかけの名前や期限は、ほかのボタンを押したときも一緒に保存する */
    const take = (x) => { const d = M.drafts['task' + x.id]; if (!d || x.kl || x.rep) return; if (d.t.trim()) x.t = d.t.trim(); if (d.due && (d.due >= M.T || d.due === x.due)) x.due = d.due; else if (!d.due) delete x.due; };
    const nm = (a) => (a.length > 1 ? a.length + '件　' : '') + a.map((i) => M.drafts['task' + i]?.t.trim() || title(find(i))).join('、');
    const setPlan = (i, v, f = 'plan', wish) => {
      if (v && v < M.T) return bad('今日より前の日は選べないモ〜〜');
      const a = i.split(',').filter(find), d = v && (diff(v) < 2 ? dn(v) : md(v)); if (!a.length) return draw();
      op({ i: v ? { d: v } : 'none', a: !v ? 'Inbox' : f === 'due' ? `期限 ${d}` : d, t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); if (wish) x.wish = 1; x.where = 'my'; if (v) { x[f] = v; delete x.arch; } else delete x[f]; if (f === 'plan') delete x.late; delete x.done; delete x.hold; delete x.hint; }));
    };
    /** カレンダーで選んだ、やる日と期限をまとめて入れる。変えたほうだけを書きかえる */
    const setDays = (i, v, v0, wish) => {
      const a = i.split(',').filter(find), P = v.plan !== v0.plan, D = v.due !== v0.due, d = (k) => (diff(v[k]) < 2 ? dn(v[k]) : md(v[k])), n = nm(a); if (!a.length) return draw(); if (!D) return setPlan(i, v.plan, 'plan', wish);
      const end = v.due ? `期限 ${d('due')}` : '期限なし', on = P ? v.plan : v.due;
      op({ i: on ? { d: on } : 'none', a: !P ? end : v.plan ? d('plan') : 'Inbox', x: P ? end : '', t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); if (wish && v.plan) x.wish = 1; if (v.due) x.due = v.due; else delete x.due; if (P) { delete x.late; if (v.plan) x.plan = v.plan; else delete x.plan; } if (v.plan || v.due) delete x.arch; if (P || v.due) x.where = 'my'; for (const k of ['done', 'hold', 'hint']) delete x[k]; }));
    };
    const toList = (x, w) => { x.where = w; for (const k of ['due', 'plan', 'late', 'hint', 'done', 'hold', 'arch']) delete x[k]; if (!x.kl) delete x.time; };
    /* 画面を離れたら完了した行の一時表示を解除する */
    const settle = () => M.items.forEach((x) => { delete x.hold; });
    /** 今日の分が全部終わった。紙吹雪と小さな「おつかれモ〜〜」。 */
    const party = () => { if (score().left || M.sh) return; Fx.party(); Stats.cheer('おつかれモ〜〜', 'joy'); };
    const showMark = (id, effect) => {
      M.finishing.set(id, effect);
      setTimeout(() => {
        if (M.finishing.get(id) !== effect) return;
        M.finishing.delete(id);
        const x = find(id);
        if (x?.hold && x.done) delete x.hold;
        if (effect.fromArchive == null) ctx.redraw(); else draw();
      }, effect.wait + effect.collapse);
    };
    const finish = (a, source = '', dx = 0) => {
      const swipe = source === 'swipe' || source === 'memoBulk';
      a = a.filter(find); if (!a.length) return draw();
      const xs = a.map(find), left = score().left, wasOn = streak().on, pay = xs[0].where === 'pay', h0 = M.hist[0], m = !swipe && h0?.run === true && !pay && !$('#toast').hidden && performance.now() - h0.at < 8000;
      const effect = (source === 'swipe' || source === 'check') && !pay && (!M.tidyOpen || M.mode !== 'one') && { wait: 450, collapse: 200, dx, arch: xs[0].arch === 1 || xs[0].arch === true, at: performance.now() };
      if (!op({ i: 'ok', a: pay ? '精算済み' : xs.length > 1 ? `${xs.length}件完了` : '完了', t: xs.length > 1 ? xs.map(title).join('、') : nm(a) }, a, () => xs.forEach((x) => { if (a.length === 1) take(x); x.done = hm(Date.now()); delete x.arch;
        if (effect) { showMark(x.id, effect); x.hold = true; }
        else if (!swipe && (M.mode !== 'one' || !M.tidyOpen)) x.hold = true; }), undefined, 'right')) return;
      if (effect) {
        if (!swipe) Fx.buzz(18);
      } else if (!swipe && (!M.tidyOpen || M.mode !== 'one')) { const r = a.map((i) => $(M.tidyOpen ? `#tidy-body [data-id="${CSS.escape(i)}"]` : `#view [data-id="${CSS.escape(i)}"]`)), n = Fx.win(); r.forEach((e) => Fx.done(e, n)); }
      if (!pay && M.tab === '今日' && !M.tidyOpen && left && !score().left) setTimeout(party, 650);
      else if (!pay && !wasOn && streak().on && Stats.isMilestone(streak().n)) setTimeout(() => Stats.cheer(`${streak().n}日連続モ〜〜！`, 'joy'), 650);
      const h = M.hist[0]; if (effect) h.rowDone = true; h.run = !swipe && !pay; h.at = performance.now();
      h.g = m ? h0.g : uid(); if (m) { snap(); toast({ i: 'ok', a: `${many(h.g)}件完了`, t: lot(h.g) }, ALL); }
    };

    // 保存要求はこの画面で一度だけ。端末に残った要求は予定の読み取りだけで照合する。
    const activePlaces = new Set();
    const checkingAgain = new WeakSet();
    const jobs = () => M.drafts.places || [];
    const persistPlaces = () => keep('places', jobs().filter(j => j.end > Date.now()));
    const placeKey = (id) => 'place:' + id;
    const placeLabel = (j) => j.name || PLACE[j.kind] || (j.kind === 'undecided' ? '場所は未定' : '');
    const matches = (x, j) => {
      if (!x || x.a !== j.start) return false;
      if (j.body.f) return (x[j.body.f] || '') === j.name;
      return x.k === j.kind && (j.kind !== 'place' || !!j.name && x.place === j.name);
    };
    function announce(j, x) {
      const ok = ['saved', 'later'].includes(j.state);
      const away = x.d !== M.T;
      const a = ok ? (j.body.f ? (j.body.f === 'from' ? '行き' : '帰り') + 'を変えた' :
        PLACE[j.kind] || (j.kind === 'undecided' ? '場所は未定' : j.name)) :
        j.state === 'choose' ? 'どれモ〜〜？' : j.state === 'notfound' ? 'その場所は見つからなかったモ〜〜' : '場所を保存できなかったモ〜〜';
      const m = { i: ok ? (j.state === 'later' ? 'clock' : 'ok') : 'bad', a, t: x.t, event: j.id,
        w: j.state === 'later' ? '移動は、1時間以内にカレンダーに入ります' : '' };
      if (away) {
        m.key = placeKey(j.id);
        toast(m, '', ok ? 6000 : 0);
      } else toast(m);
    }
    function checkPlaces(fresh, ids) {
      for (const j of jobs()) {
        if (activePlaces.has(j)) continue;
        if (j.end <= Date.now()) { dropToast?.(placeKey(j.id)); continue; }
        const x = M.evs.find(e => e.id === j.id);
        const confirmed = fresh && (!ids || ids.has(j.id)) && matches(x, j);
        if (j.state === 'busy' || j.uncertain) {
          const first = j.state === 'busy';
          // 開き直した直後は、前の画面から送った回答より先に予定が届くことがある。
          const wait = j.sent + 6000 - Date.now();
          if (first && fresh && !confirmed && wait > 0 && wait <= 6000) {
            if (!checkingAgain.has(j)) {
              checkingAgain.add(j);
              setTimeout(() => { if (jobs().includes(j) && j.state === 'busy') loadEvents(); }, wait);
            }
            continue;
          }
          if (confirmed && !j.unchanged && !j.ambiguous) {
            j.state = 'saved';
            delete j.uncertain;
            keep('place' + j.id);
          } else {
            j.state = 'failed';
            j.uncertain = true;
          }
          if (first) {
            if (x) announce(j, x);
            else dropToast?.(placeKey(j.id));
          }
        } else if (fresh && ['saved', 'later'].includes(j.state)) {
          if (!confirmed) j.state = 'failed';
          else if (x.go) j.state = 'saved';
        }
        if (M.sh?.i === j.id && !$('#pl') && x) drawSheet();
      }
      if (jobs().length) persistPlaces();
    }
    async function place(x, body) {
      const prev = jobs().find(j => j.id === x.id);
      if (M.sh?.i !== x.id || prev?.state === 'busy' || !body) return;
      const choice = prev?.options?.[body.i];
      const retry = body === prev?.body;
      const away = x.d !== M.T;
      const j = { id: x.id, start: x.a, end: x.z, body, sent: Date.now(), state: 'busy',
        kind: body.k && body.k !== 'same' ? body.k : 'place',
        name: (retry && prev.name) || choice?.name || body.text || (body.k === 'same' ? x.same : PLACE[body.k]) || '',
        ambiguous: retry ? prev.ambiguous : !!choice && prev.options.filter(o => o.name === choice.name).length > 1, retrying: !!prev && !['saved', 'later'].includes(prev.state) };
      j.unchanged = matches(x, j);
      if (body.text) keep('place' + j.id, body.text);
      activePlaces.add(j);
      keep('places', [...jobs().filter(p => p.id !== j.id), j]);
      snap();
      hide();
      draw();
      if (away) toast({ i: 'spin', a: placeLabel(j), t: x.t, key: placeKey(j.id), end: j.end }, '', 0);
      let r;
      try { r = await Net.ask({ op: 'place', e: x.id, ...body }); }
      catch (e) { if (e?.message === 'stale') { if (away) dropToast?.(placeKey(j.id)); return; } r = {}; }
      finally { activePlaces.delete(j); }
      if (!jobs().includes(j)) {
        if (away && !jobs().some(p => p.id === j.id)) dropToast?.(placeKey(j.id));
        return;
      }
      if (j.end <= Date.now()) {
        if (away) dropToast?.(placeKey(j.id));
        persistPlaces();
        return;
      }
      const current = M.evs.find(e => e.id === j.id) || x;
      if (!r?.status || r.status === 'failed') {
        // 応答だけが失われた場合も、保存は繰り返さず予定を照合する。
        await loadEvents();
        return;
      }
      if (r.status === 'saved') {
        j.state = r.later ? 'later' : 'saved';
        j.kind = r.k || j.kind;
        j.name = r.name || j.name;
        keep('place' + j.id);
        if (body.f) current[body.f] = j.name;
        else Object.assign(current, { k: j.kind, place: PLACE[j.kind] || j.name });
        const go = r.travels?.find(t => t.way === 'go');
        current.go = go ? hm(go.start) : '';
        snap();
      } else if (r?.status === 'choose' && Array.isArray(r.options) && r.options.length) {
        j.state = 'choose';
        j.options = r.options.map(({ name, address }) => ({ name, address }));
      } else {
        j.state = ['old', 'notfound'].includes(r?.status) ? r.status : 'failed';
        j.uncertain = j.state === 'failed';
      }
      persistPlaces();
      if (M.sh?.i === j.id) drawSheet();
      ctx.redraw();
      announce(j, current);
      if (r.status === 'saved') loadEvents();
    }

    /* 選んでいる印が、前の場所からすべって移る */
    const slide = (was, w = $('#sheet .sw') || $('#view .sw')) => { if (!w || was == null) return; const to = w.style.getPropertyValue('--at'); w.style.setProperty('--at', was); w.offsetWidth; w.style.setProperty('--at', to); };

    /** 行き先を変える。先に新しい欄へ移ってから、前の欄を隠す（キーボードを閉じないため）。 */
    const show = (v) => {
      const s = M.sh, typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName), from = s.w === 'pay'; s.w = v; const to = v === 'pay', a = $(to ? '#fp' : '#fa'), b = $(to ? '#fa' : '#fp');
      a.hidden = false; if (typing) field().focus({ preventScroll: true }); b.hidden = true; if (from !== to) Fx.page(a, to ? 1 : -1); bad(''); words(); keepUi();
    };
    // 写し取り側と同じく、同名のリストが複数あれば選ばない。
    const mutterList = () => {
      const hits = M.lists.filter(l => l.n.trim() === 'つぶやき');
      if (hits.length === 1) return hits[0].i;
      bad(hits.length ? '「つぶやき」というリストが複数あるモ〜〜' : '「つぶやき」というリストが見つからないモ〜〜');
      return null;
    };
    const resetAdd = (s) => {
      s.fix = null; s.raw = false; s.pick = s.cdDate = s.dl = '';
      s.autoToday = s.todayPlus && !s.todayOff && s.w === 'my';
      s.plan = s.autoToday ? M.T : '';
      if (s.todayOff && s.w === 'my') s.w = 'inbox';
    };
    const selectPlan = (s, plan) => {
      if (s.todayPlus && !s.fix && !plan && s.plan === M.T) s.todayOff = true;
      s.autoToday = false;
      s.plan = plan;
      if (plan) s.w = 'my';
      else if (s.todayOff && !s.dl) s.w = 'inbox';
    };
    const takeCdRetry = (s) => {
      if (s.w !== 'countdown' || s.fix || $('#ad').value || s.cdDate) return false;
      const next = popCdRetry?.();
      if (!next) return false;
      $('#ad').value = next.t;
      s.cdDate = next.cdDate >= M.T ? next.cdDate : '';
      if (next.id && M.countdowns.some(x => x.id === next.id)) s.fix = next.id;
      else addKeep();
      return true;
    };
    /** 1件入ったあと：上に積んで、続けて書けるようにする。履歴には1件ずつ残し、続けて入れた分（同じ g）は、まとめても戻せる。 */
    const entered = (id, form0) => {
      const s = M.sh, h = M.hist[0]; Fx.sent($(s.w === 'pay' ? '#fp .send svg' : '#fa .send svg'));
      if (s.w !== 'countdown') {
        h.run = 'add'; h.g = s.g = s.g || uid(); h.form = s.fix ? null : form0;
      } else M.redo = null;
      if (!s.got.includes(id)) s.got.push(id); const li = s.got.indexOf(id); resetAdd(s);
      if (s.w === 'pay') { fill({ dir: '', who: '', what: '', put: '' }); keep('pay'); } else { $('#ad').value = ''; keep('add'); } takeCdRetry(s); snap();
      $('#got').innerHTML = gotRows(); const e = $('#got').children[li]; if (e) { $('#got').scrollTop = e.offsetTop - 40; Fx.got(e); } bad(''); words(); if (document.activeElement !== field()) field().focus({ preventScroll: true });
    };

    const writeCountdown = (before, value, id = before?.id || uid(), stay = false) => {
      const rev = uid();
      M.countdowns = M.countdowns.filter(x => x.id !== id);
      if (value) M.countdowns.push({ id, rev, ...value });
      Net.push([{ k: 'countdown', id, rev, from: before?.rev || null, value, before }]);
      snap(); if (!stay && M.sh) hide(); draw();
      return rev;
    };
    const A = {
      countdown(v) {
        const x = M.countdowns.find(row => row.id === v);
        if (!x) return;
        open('countdown', '', x);
      },
      // 残り日数はタスク履歴に入れず、追加時の版が残っているものだけ取り消す。
      undoAdded(v) {
        if (stopped()) return;
        const { g, rows } = JSON.parse(v);
        const added = rows.map(([id, rev]) => M.countdowns.find(x => x.id === id && x.rev === rev));
        const group = g ? M.hist.flatMap((h, i) => h.g === g ? [i] : []) : [];
        hush();
        if (added.some(x => !x) || (g && (!group.length || group.some(i => chain(i).some(j => M.hist[j].g !== g)))))
          return toast('ほかで変わったモ〜〜');
        if (g) roll(group);
        for (const x of added) writeCountdown(x, null);
        const x = added[0];
        again = !g && added.length === 1 ? { w: 'countdown', t: x.name, cdDate: x.date } : null;
        toast2({ i: 'undo', a: '元に戻した', t: added.map(x => x.name).join('、') },
          again ? '<button data-a="again">書き直す</button>' : '');
      },
      saveCountdown() {
        if (M.sh?.n !== 'countdown' || stopped()) return;
        const name = $('#cdName').value.trim(), date = $('#cdDate').value;
        if (!name && !date && !$('#cdDate').validity.badInput) return hide();
        if (!name) return bad('名前を入れてね', '#cdName');
        if (!date || !$('#cdDate').validity.valid) return bad('今日以降の日付を選んでね', '#cdDate');
        const old = M.sh.countdown;
        if (!old) return;
        writeCountdown(old, { name, date });
        toast({ i: 'ok', a: '保存した', t: name });
      },
      deleteCountdown() {
        const x = M.sh?.countdown;
        if (!x || stopped()) return;
        writeCountdown(x, null);
        toast({ i: 'del', a: '削除した', t: x.name }, `<button data-a="restoreCountdown" data-v="${E(JSON.stringify(x))}">元に戻す</button>`);
      },
      restoreCountdown(v) {
        if (stopped()) return;
        const { id, name, date } = JSON.parse(v);
        hush();
        if (!M.countdowns.some(x => x.id === id)) writeCountdown(null, { name, date }, id);
      },
      stats() { Stats.open(); },
      tab(v) { if (v === '整理') { if (M.tab !== '今日') { M.tab = '今日'; M.list = null; M.memoSel = null; M.memoQ = ''; resetFlt?.(); draw(1); } openTidySheet(); return; } if (M.tidyOpen) closeTidySheet(); const same = M.tab === v; if (!same) { if (M.tab === 'リスト') M.back = []; M.memoQ = ''; resetFlt?.(); } const o = ['メモ', '今日', 'リスト', '精算'], dir = Math.sign(o.indexOf(v) - o.indexOf(M.tab)); pos[M.tab] = $('#view').scrollTop; M.tab = v; M.list = null; M.sel = null; M.memoSel = null; M.peek = null; settle(); draw(1); if (same) return; Fx.hop($('nav [aria-current] svg, nav [aria-pressed=true] svg')); $('#view').scrollTop = v === 'メモ' ? $('#view').scrollHeight : (pos[v] || 0); Fx.page($('#view'), dir); Fx.pop($('nav [aria-current] svg')); },
      span(v) { if (M.span === v) return; M.span = v; settle(); const w = $('.sw'), was = w && getComputedStyle(w).getPropertyValue('--at'); draw(); slide(was); [...$('#view').children].slice([...$('#view').children].indexOf($('.sw')) + 1).forEach((e) => Fx.page(e, v === '今日' ? -1 : 1)); },
      tidy(v) { M.tidy = v; M.sel = null; M.peek = null; settle(); if (!M.tidyOpen) openTidySheet(v); else { draw(1); const tb = $('#tidy-body'); if (tb) tb.scrollTop = 0; } },
      tidyOpen(v) { openTidySheet(v); },
      tidyClose() { closeTidySheet(); },
      tidyBack() { if (!M.tidySeen.length) return; M.peek = M.peek == null ? 0 : Math.min(M.peek + 1, M.tidySeen.length - 1); draw(); },
      tidyPeekEnd() { M.peek = null; draw(); },
      selall() { M.sel = new Set(G[M.tidy]().filter((x) => !x.done).map((x) => x.id)); draw(); },
      all() { M.all = true; draw(); }, mode() { settle(); M.mode = M.mode === 'one' ? 'list' : 'one'; M.sel = null; M.peek = null; draw(); }, select() { M.sel = M.sel ? null : new Set(); draw(); },
      tick(v) { M.sel.has(v) ? M.sel.delete(v) : M.sel.add(v); draw(); }, bdone(v, e) { finish(e.dataset.i.split(',')); }, list(v) { settle(); M.list = v || null; resetFlt?.(); draw(1); }, lsOpen(v) { M.openLists.has(v) ? M.openLists.delete(v) : M.openLists.add(v); draw(); }, pinOpen() { M.pinOpen = !M.pinOpen; draw(); },
      memoView(v) {
        const next = (v === 'メモ' || v === 'アーカイブ') ? v : (M.memoView === 'アーカイブ' ? 'メモ' : 'アーカイブ');
        if (M.memoView === next) return;
        M.memoView = next; M.memoSel = null; M.memoQ = ''; resetFlt?.(); settle(); draw(1);
      },
      memoSel() {
        if (M.tab !== 'メモ') return;
        M.memoQ = $('#q')?.value ?? M.memoQ ?? '';
        M.flt.open = ''; M.flt.on = false;
        M.memoSel = new Set();
        draw();
      },
      memoSelClose() {
        if (!M.memoSel) return;
        M.memoSel = null;
        draw();
      },
      memoTick(v) {
        if (!M.memoSel || !find(v)) return;
        M.memoSel.has(v) ? M.memoSel.delete(v) : M.memoSel.add(v);
        draw();
      },
      memoBulk(v) {
        if (!M.memoSel || !M.memoSel.size) return;
        const ids = [...M.memoSel].filter(find);
        if (v === 'pin') {
          if (M.memoView === 'アーカイブ') return;
          const xs = ids.map(find).filter(View.canMemoPin);
          const next = xs.some(x => !x.pin);
          const changed = xs.filter(x => !!x.pin !== next);
          if (!changed.length) return;
          op({ i: 'tack', a: next ? '固定した' : '固定を外した', t: changed.map(x => title(x)).join('、') }, changed.map(x => x.id), () => {
            changed.forEach(x => { if (next) x.pin = 1; else delete x.pin; });
            if (!M.items.some(x => x.pin && !x.done && !x.arch)) M.pinOpen = false;
          });
        } else if (v === 'archive') {
          const a = ids.filter((i) => View.canMemoArch(find(i)));
          if (!a.length) return;
          op({ i: 'arch', a: a.length > 1 ? `${a.length}件アーカイブ` : 'アーカイブ', t: a.map((i) => title(find(i))).join('、') }, a, () => {
            a.map(find).forEach((x) => { x.arch = 1; });
            if (!M.items.some((y) => y.pin && !y.done && !y.arch)) M.pinOpen = false;
          });
        } else if (v === 'unarchive') {
          const a = ids.filter((i) => View.canMemoUnarch(find(i)));
          if (!a.length) return;
          op({ i: 'undo', a: a.length > 1 ? `${a.length}件Inboxに戻した` : 'Inboxに戻した', t: a.map((i) => title(find(i))).join('、') }, a, () => {
            a.map(find).forEach((x) => { delete x.arch; });
          });
        } else if (v === 'done') {
          const a = ids.filter((i) => View.canMemoDone(find(i)));
          if (!a.length) return;
          finish(a, 'memoBulk');
        } else if (v === 'del') {
          const a = ids.filter((i) => View.canMemoDel(find(i)));
          if (!a.length) return;
          open('memoDel', a.join(','));
        }
      },
      archive(v, source) {
        const x = find(v); if (!x || x.done || x.bad || (!x.arch && x.pin)) return hide();
        const next = !x.arch;
        op({ i: next ? 'arch' : 'undo', a: next ? 'アーカイブ' : 'Inboxに戻した', t: x.t }, [x.id], () => {
          if (source === 'swipe') showMark(x.id, { fromArchive: !next, wait: 600, collapse: 150, at: performance.now() });
          if (next) x.arch = 1; else delete x.arch;
          if (!M.items.some((y) => y.pin && !y.done && !y.arch)) M.pinOpen = false;
        });
      },
      pin(v) {
        const x = find(v); if (!x || x.done || x.bad || x.arch) return;
        if (stopped()) return;
        const next = !x.pin;
        if (next) x.pin = 1; else delete x.pin;
        if (!M.items.some((y) => y.pin && !y.done && !y.arch)) M.pinOpen = false;
        Net.push([{ k: 'pin', id: x.id, pin: next }]);
        snap(); draw();
        toast({ i: 'pin', a: next ? '固定した' : '固定を外した', t: x.t }, '', 2500);
      },
      guide(v) { Guide.go(v); drawSheet(); }, sheet(v, e) { if (v === 'help') { Guide.go(''); Guide.load(reguide); } open(e.id === 'add' && M.tab === '精算' ? 'pay' : v, e.dataset.i, e.dataset.w, false, e.id === 'add'); if (M.sh && e.dataset.y) M.sh.y = 1; }, hide, undo,
      lap() { const q = new Set(G[M.tidy]().map((x) => x.id)); M.skip = M.skip.filter((i) => !q.has(i)); M.front = null; M.peek = null; draw(); Fx.back('right'); },
      retry() { const h = redo; redo = null; if (!h) return; const c = h.c.filter(([id]) => find(id)); if (!c.length) return; op({ i: 'up', a: 'もう一度、保存', t: nm(c.map((q) => q[0])) }, c.map((q) => q[0]), () => c.forEach(([id, to]) => { const x = find(id); if (to.deleted) { M.items = M.items.filter((y) => y !== x); return; } if ('list' in to) x.where = to.list; if (to.title) x.t = to.title; if ('due' in to) { to.due ? x.plan = to.due : delete x.plan; } if ('deadline' in to) { to.deadline ? x.due = to.deadline : delete x.due; } if ('done' in to) { to.done ? x.done = hm(Date.now()) : delete x.done; } if ('what' in to) x.what = to.what; })); },
      done(v) {
        const x = find(v); if (!x) return draw();
        if (!x.done) { finish([v], 'check'); $(`.chk[data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); return; }
        const k = M.hist.findIndex((h) => h.run === true && h.b.length < 2 && h.b[0][0] === v); if (x.hold && k >= 0 && chain(k).length < 2) return undo(k);
        op({ i: 'undo', a: '未完了に戻した', t: x.t }, [v], () => { delete x.done; delete x.hold; });
      },
      swipeDone(v, dx) { const x = find(v); if (!x || x.done) return draw(); finish([v], 'swipe', dx); },
      qclr() { clearSearch?.(); },
      flt(v) { const f = M.flt; f.on = true; f.open = f.open === v ? '' : v; syncFlt?.(); },
      fltOpt(v, e) {
        const f = M.flt, k = e.dataset.f;
        if (k === 'span') {
          if (f.span === v) { f.span = ''; f.from = ''; f.to = ''; f.open = ''; }
          else if (v === 'range') { f.span = 'range'; }
          else { f.span = v; f.from = ''; f.to = ''; f.open = ''; }
        } else if (k === 'list' || k === 'st') {
          f[k] = f[k] === v ? '' : v; f.open = '';
        }
        syncFlt?.(); runSearch?.(1);
      },
      plan(v, e) { if (e.getAttribute('aria-pressed') === 'true' && !M.drafts['task' + e.dataset.i]) return hide(); setPlan(e.dataset.i, v, e.dataset.f, e.dataset.y || M.sh?.y); },
      tplan(v) {
        const s = M.sh, x = find(s?.i); if (!s?.ed || !x) return;
        if (s.ed.plan === v) { if (!x.rep) s.ed.plan = ''; }
        else { s.ed.plan = v; s.ed.list = ''; }
        s.cal = ''; s.mon = ''; bad(''); drawSheet(1);
      },
      tcal(v) {
        const s = M.sh; if (!s?.ed) return;
        s.cal = s.cal === v ? '' : v; s.mon = ''; bad(''); drawSheet(1); Fx.mons();
      },
      tday(v) {
        const s = M.sh, x = find(s?.i); if (!s?.ed || !x || !s.cal) return;
        if (v && v < M.T) return bad('今日より前の日は選べないモ〜〜');
        const k = s.cal;
        if (!v || s.ed[k] === v) { if (!(k === 'plan' && x.rep)) s.ed[k] = ''; }
        else { s.ed[k] = v; s.ed.list = ''; }
        const ms = $('#sheet .ms'), sx = ms ? ms.scrollLeft : 0;
        if (v) s.mon ||= $('#sheet .ms [aria-pressed=true]')?.dataset.v;
        bad(''); drawSheet(1);
        const ms2 = $('#sheet .ms'); if (ms2) ms2.scrollLeft = sx;
        if (v && s.ed[k] === v) Fx.pop($('#sheet .dg [aria-pressed=true]'));
      },
      tlist(v) {
        const s = M.sh, x = find(s?.i); if (!s?.ed || !x || x.rep || x.kl) return;
        if (s.ed.list === v) s.ed.list = '';
        else { s.ed.list = v; s.ed.plan = ''; s.ed.due = ''; s.cal = ''; s.mon = ''; }
        bad(''); drawSheet(1);
      },
      taskOk() {
        const s = M.sh, x = find(s?.i); if (!s?.ed || !x) return hide();
        const ed = s.ed, ed0 = s.ed0, why = x.kl || x.rep;
        if (!why && $('#tn')) ed.t = $('#tn').value.trim();
        if (!why && !ed.t) return bad('名前を書いてモ〜〜', '#tn');
        if (!why && ed.t.length > 500) return bad('長すぎるモ〜〜。500文字までにしてモ〜〜', '#tn');
        if (ed.plan && ed.plan < M.T && ed.plan !== ed0.plan) return bad('今日より前の日は選べないモ〜〜');
        if (ed.due && ed.due < M.T && ed.due !== ed0.due) return bad('期限は今日からあとの日にしてモ〜〜');
        const T = !why && ed.t !== ed0.t, P = ed.plan !== ed0.plan, D = !why && ed.due !== ed0.due, L = !why && ed.list !== ed0.list;
        if (!T && !P && !D && !L) return hide();
        const fmt = (v) => (diff(v) < 2 ? dn(v) : md(v));
        if (L && ed.list) {
          return op({ i: 'list', a: name(ed.list), x: T ? '名前も変えた' : '', t: ed.t }, [x.id], () => { if (T) x.t = ed.t; toList(x, ed.list); });
        }
        if (L && !ed.list && !ed.plan && !ed.due) {
          return op({ i: 'none', a: 'Inbox', x: T ? '名前も変えた' : '', t: ed.t }, [x.id], () => {
            if (T) x.t = ed.t;
            x.where = 'my';
            for (const k of ['plan', 'due', 'late', 'done', 'hold', 'hint']) delete x[k];
            if (!x.kl) delete x.time;
          });
        }
        if (P || D) {
          const end = D ? (ed.due ? `期限 ${fmt(ed.due)}` : '期限なし') : '';
          const a = P ? (ed.plan ? fmt(ed.plan) : ed.due ? (M.tidyIds ? '実施なし' : '実施日なし') : 'Inbox') : end;
          const ex = [P && end, T && '名前も変えた'].filter(Boolean).join('・');
          const icn = P && ed.plan ? { d: ed.plan } : D && ed.due ? { d: ed.due } : 'none';
          return op({ i: icn, a, x: ex, t: ed.t }, [x.id], () => {
            if (T) x.t = ed.t;
            if (s.y && ed.plan) x.wish = 1;
            x.where = 'my';
            if (P) { delete x.late; if (ed.plan) x.plan = ed.plan; else delete x.plan; }
            if (D) { if (ed.due) x.due = ed.due; else { delete x.due; if (!x.kl) delete x.time; } }
            if (ed.plan || ed.due) delete x.arch;
            for (const k of ['done', 'hold', 'hint']) delete x[k];
          });
        }
        op({ i: 'pen', a: '名前を変えた', t: ed.t }, [x.id], () => { x.t = ed.t; });
      },
      to(v, e) { const a = e.dataset.i.split(',').filter(find); if (a.length) op({ i: 'list', a: name(v), t: nm(a) }, a, () => a.map(find).forEach((x) => { if (a.length === 1) take(x); toList(x, v); })); },
      del(v, e) { const a = e.dataset.i.split(',').filter(find); if (a.length) op({ i: 'del', a: '削除', t: nm(a) }, a, () => { M.items = M.items.filter((x) => !a.includes(x.id)); if (!M.items.some((y) => y.pin && !y.done && !y.arch)) M.pinOpen = false; }, undefined, 'down'); else if (M.sh) hide(); },
      skip(v, e) {
        const i = e.dataset.i, x = find(i); if (!x) return draw(); hush();
        recordSeen([i]);
        if (M.tidyOpen && M.tidyIds) {
          markBatchDone([i]);
          M.hist.unshift({ n: { i: 'none', a: '日付なし', t: x.t }, t: `${x.t}　日付なし`, ms: Date.now(), b: [], way: 'left', batchId: i }); M.hist.length = Math.min(M.hist.length, 60);
          M.front = null; const next = Fx.card('left'); snap(); draw(); next();
          lock = performance.now() + 450;
          return;
        }
        M.hist.unshift({ n: { i: 'r', a: 'スキップ', t: x.t }, t: `${x.t}　スキップ`, ms: Date.now(), b: [], way: 'left', skip: i }); M.hist.length = Math.min(M.hist.length, 60);
        M.front = null; M.skip = [...M.skip.filter((y) => y !== i), i]; const next = Fx.card('left'); snap(); draw(); next();
      },
      who(v) { M.open.has(v) ? M.open.delete(v) : M.open.add(v); draw(); },
      whoPick(v) { const inp = $('#who'); if (!inp) return; inp.value = v; form(); bad(''); $('#what')?.focus({ preventScroll: true }); },
      async copy(v, e) {
        const done = await copyText(payText(v));
        if (done && e) { const i = e.querySelector('svg'); if (i) { const o = e.innerHTML; e.innerHTML = ic('ok'); Fx.pop(e.firstChild); setTimeout(() => { if (e.isConnected) e.innerHTML = o; }, 1500); } Fx.buzz(10); }
        toast(done ? { i: 'copy', a: 'コピーした', t: `${v}の一覧` } : 'コピーできなかったモ〜〜', '', 3000);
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
      clr() { const s = M.sh; resetAdd(s); if (s.w === 'pay') { fill({ dir: '', who: '', what: '', put: '' }); keep('pay'); } else { $('#ad').value = ''; keep('add'); } bad(''); words(); field().focus({ preventScroll: true }); },
      /** この画面で入れたものを、入れなかったことにする */
      rm(v) {
        const s = M.sh, cd = M.countdowns.find(x => x.id === v);
        if (!s.got.includes(v) || stopped()) return;
        M.redo = null;
        if (cd) { writeCountdown(cd, null, v, true); delete s.cdRevs?.[v]; }
        else {
          const k = M.hist.findIndex(h => h.b.some(q => q[0] === v && !q[1]));
          if (k < 0) return;
          roll(chain(k));
        }
        s.got = s.got.filter(i => i !== v);
        if (s.fix === v) A.clr();
        $('#got').innerHTML = gotRows(); draw(); words(); Fx.buzz(8);
      },
      regot(v) {
        const x = find(v), s = M.sh, cd = M.countdowns.find(row => row.id === v);
        if (!x && !cd) return;
        s.pick = '';
        if (cd && s.fix !== v) {
          s.fix = v; s.cdDate = cd.date; $('#ad').value = cd.name;
          return show('countdown');
        }
        if (s.fix === v) { resetAdd(s); $('#ad').value = ''; if (s.w === 'pay') fill({ dir: '', who: '', what: '', put: '' }); return words(); }
        s.autoToday = false; s.fix = v; if (x.where === 'pay') fill({ dir: x.dir, who: x.who, what: x.what || '', put: x.put ?? (x.amt == null ? '' : String(x.amt)) }); else { Object.assign(s, { plan: x.plan || '', dl: x.due || '', raw: true }); $('#ad').value = x.t; }
        show(x.where);
      },
      where(v) {
        const s = M.sh; s.pick = '';
        if (s.fix && (s.w === 'countdown') !== (v === 'countdown')) {
          if (s.w === 'pay') fill({ dir: '', who: '', what: '', put: '' });
          resetAdd(s); $('#ad').value = '';
        }
        if (s.fix && (v === 'pay') !== (s.w === 'pay')) { s.fix = null; $('#ad').value = ''; fill({ dir: '', who: '', what: '', put: '' }); s.plan = s.dl = ''; }
        if (v === 'list') v = kindOf(s.w) === 'list' ? s.w : s.last || View.memo() || M.lists[0].i;
        if (kindOf(v) === 'list') s.last = v;
        if (!['my', 'pay', 'countdown'].includes(v)) {
          s.dl = '';
          const manualToday = s.todayPlus && !s.autoToday && s.plan === M.T;
          if (!manualToday || v === 'inbox' || v === 'mutter') s.plan = '';
          s.autoToday = false;
          if (s.todayPlus && v === 'inbox' && !s.fix) s.todayOff = true;
        }
        show(v); addKeep();
        if (v === 'countdown' && takeCdRetry(s)) words();
        if (v === 'mutter') mutterList();
      },
      /* 日を選んだものはタスクになる。もう一度押すと、日付なしに戻る。 */
      aplan(v) {
        const s = M.sh;
        if (s.w === 'countdown') {
          if (v < M.T) return;
          s.cdDate = s.cdDate === v ? '' : v;
          bad(''); addKeep(); return words();
        }
        if (line().day) s.raw = true; const on = s.w === 'my' && s.plan === v; s.w = 'my'; selectPlan(s, on ? '' : v); bad(''); addKeep(); words(); },
      pick(v) { const s = M.sh; s.pick = v; s.mon = ''; s.tmp = (s.w === 'countdown' ? s.cdDate : v === 'dl' ? s.dl : line().day ? line().plan : s.plan) || ''; words(); },
      side(v) { M.sh.side = v; M.sh.mon = ''; drawSheet(1); Fx.mons(); }, fix() { const s = M.sh; setDays(s.i, s.v, s.v0, s.y); },
      day(v) { const s = M.sh; if (v && v < M.T) return bad('今日より前の日は選べないモ〜〜'); s.mon ||= $('#sheet .ms [aria-pressed=true]')?.dataset.v; s.v[s.side] = v; const x = $('#sheet .ms').scrollLeft; drawSheet(1); $('#sheet .ms').scrollLeft = x; Fx.pop($('#sheet .dg [aria-pressed=true]')); },
      strip(v) {
        const s = M.sh, k = s.pick;
        const date = v === 'ok' ? s.tmp : v;
        if (s.w === 'countdown' && date && date !== 'none' && date < M.T) return;
        if (v && v !== 'ok') { s.mon ||= $('#cal .ms [aria-pressed=true]')?.dataset.v; s.tmp = v === 'none' ? '' : v; words(); return Fx.pop($('#cal .dg [aria-pressed=true]')); }
        s.pick = '';
        if (v) {
          if (s.w === 'countdown') s.cdDate = s.tmp;
          else if (k === 'plan') {
            if (line().day) s.raw = true;
            selectPlan(s, s.tmp);
          } else {
            s.dl = s.tmp;
            if (s.dl) {
              if (s.autoToday) s.plan = '';
              s.autoToday = false;
              s.w = 'my';
            }
          }
        }
        bad(''); addKeep(); words();
      },
      add() {
        const s = M.sh;
        /* カレンダーが開いている間の送信は「決定」と同じ。日付が無ければ何もしない。名前が空なら日付だけ決めて、画面は閉じない。 */
        if (s.pick) { if (!s.tmp) return; A.strip('ok'); if (s.pick || !line().t) return; }
        if (s.w === 'countdown') {
          const name = line().t, date = s.cdDate;
          if (!name && !date) return hide();
          if (!name) return bad('名前を入れてね', '#ad');
          if (name.length > 100) return bad('長すぎるモ〜〜。100文字までにしてモ〜〜', '#ad');
          if (!date || date < M.T || date.length !== 10) return bad('今日以降の日付を選んでね', '#ad');
          if (stopped()) return;
          const old = s.fix ? M.countdowns.find(x => x.id === s.fix) : null;
          if (s.fix && !old) return bad('ほかで変わったモ〜〜');
          const id = s.fix || uid();
          const rev = writeCountdown(old, { name, date }, id, true);
          (s.cdRevs ||= {})[id] = rev;
          return entered(id);
        }
        if (s.w === 'pay') return A.pay('', $('#fp .send'));
        if (!$('#ad').value.trim() && !s.dl && (!s.plan || s.autoToday)) return hide();
        const mutter = s.w === 'mutter', dest = mutter ? mutterList() : s.w;
        if (mutter && !dest) return;
        const a = line(), dl = mutter ? '' : s.dl, w = a.day || dl ? 'my' : dest, plan = a.day ? a.plan : w === 'my' ? s.plan : '';
        if (!a.t) return bad('何を追加するか書いてモ〜〜', '#ad'); if (a.t.length > 500) return bad('長すぎるモ〜〜。500文字までにしてモ〜〜', '#ad');
        if ((plan && plan < M.T) || (dl && dl < M.T)) return bad('日にちは、今日からあとにしてモ〜〜');
        const to = plan ? dn(plan) : dl ? `期限 ${dn(dl)}` : name(w), id = s.fix || uid();
        const put = () => { const x = find(id) || {}; Object.assign(x, { t: a.t, where: w }); plan ? x.plan = plan : delete x.plan; dl ? x.due = dl : delete x.due; return x; };
        const send = s.fix ? null : [{ k: 'add', op: uid(), to: w, due: plan, titles: [a.t], ids: [id] }, ...(dl ? [{ k: 'change', id, from: { deadline: '' }, to: { deadline: dl } }] : [])];
        if (op({ i: plan || dl ? { d: plan || dl } : 'list', a: to, x: plan && dl ? `期限 ${dn(dl)}` : '', t: a.t }, s.fix ? [id] : [], () => { const x = put(); if (!s.fix) M.items.push(Object.assign(x, { id, addedAt: ++addSeq, ...(w === 'my' || w === 'inbox' ? { at: atOf(Date.now()) } : {}) })); }, send, 'right', true)) entered(id, { t: a.t, w: mutter ? s.w : w, plan, dl });
      },
      un() { const e = $('#amt'); e.value = ''; form(); },
      dir(v, e) { M.sh.f.dir = v; form(); bad(''); Fx.pop(e.querySelector('i')); Fx.buzz(10); },
      pay(v, e) {
        const fix = M.sh.fix, i = e.dataset.i || fix, x = i ? find(i) : null, who = $('#who').value.trim(), what = $('#what').value.trim(), dir = M.sh.f.dir, s0 = $('#amt').value.normalize('NFKC').replace(/[,、円¥\s]/g, ''), s = /^(未定|0+)$/.test(s0) ? '' : s0, m = /^(\d+)(?:[×xX*](\d+))?$/.exec(s);
        if (i && !x) return hide(); if (!who && !what && !dir && !$('#amt').value.trim()) return hide();
        if (!who) return bad('だれとの精算か書いてモ〜〜', '#who'); if (who.includes(' / ')) return bad('名前に「 / 」は使えないモ〜〜', '#who');
        if (!dir) { bad('「もらう」か「はらう」を選んでモ〜〜'); return Fx.shake($('#sheet .sw.dir')); }
        if (s && !m) return bad('いくらは数字で書いてモ〜〜', '#amt'); if (m && (+m[1] > 9999999 || +(m[2] || 1) > 999)) return bad('けたが多すぎないか、確かめてモ〜〜', '#amt');
        const t = `${who} / ${dir} / ${m ? (+m[1]).toLocaleString('en-US') + '円' + (m[2] ? '×' + +m[2] : '') : '未定'}`, o = { t, who, what, dir, amt: m ? m[1] * (m[2] || 1) : null, put: s };
        if (x && !fix && x.t === t && (x.what || '') === what) return hide();
        const stay = M.sh.n === 'add', id = fix || uid(); if (op({ i: 'yen', a: `${DIR[dir]} ${o.amt == null ? '未定' : yen(o.amt)}`, t: title({ where: 'pay', who, what }) }, x ? [x.id] : [], () => (x ? Object.assign(x, o) : M.items.push({ id, where: 'pay', reg: M.T, ...o })), x ? null : { k: 'pay', op: uid(), title: t, what, ids: [id], form: { dir, who, what, put: s } }, 'right', stay) && stay) entered(id, { pay0: { dir, who, what, put: s } });
      },
      mklist(v, e) {
        const w = $('#nl').value.normalize('NFKC').trim().replace(/\s+/g, ' '); if (!w) return hide();
        if (M.lists.some((l) => l.n === w) || ['inbox', '精算', 'タスク', 'マイタスク', 'メール'].includes(w.toLowerCase())) return bad('その名前はもうあるモ〜〜', '#nl');
        const a = e.dataset.i ? e.dataset.i.split(',').filter(find) : [], temp = uid();
        op({ i: 'list', a: w, x: 'リストを作った', t: a.length ? nm(a) : '' }, a, () => { M.lists = [...M.lists, { i: temp, n: w }]; a.map(find).forEach((x) => { if (a.length === 1) take(x); toList(x, temp); }); }, { k: 'mklist', name: w, temp });
      },
      place(v, e) {
        const x = find(e.dataset.i);
        if (!x || !M.sh) return;
        const f = M.sh.n === 'trip' ? M.sh.k : undefined;
        const text = $('#pl')?.value.trim();
        if (v || text) return place(x, v ? { f, k: v } : { f, text });
        return hide();
      },
      trip(v, e) { return A.place(v, e); },
      opt(v, e) {
        const x = find(e.dataset.i), j = jobs().find(p => p.id === x?.id);
        if (!x || !j) return;
        if (v === 'retry' && j.body.text && $('#pl').value.trim() !== j.body.text) return A.place('', e);
        return place(x, v === 'retry' ? j.body : { ...j.body, i: v });
      },
      mailbox() { open('mailbox'); },
      mailDone(v) {
        const x = find(v);
        if (x?.where === 'mail' && !x.done) op({ i: 'ok', a: '完了', t: x.t }, [v], () => { x.done = hm(Date.now()); });
      },
      notices() {
        draw();
        if (M.sh?.n === 'notices') {
          M.sh.notices = M.notices;
          drawSheet(1);
        } else open('notices');
      },
      gt() { const url = 'https://tasks.google.com/'; window.liff?.isInClient?.() ? window.liff.openWindow({ url, external: true }) : window.open(url, '_blank', 'noopener'); },
      installUrl() {
        const url = Net.installUrl?.(); if (!url) return bad('開けませんでした');
        M.inst = true; Net.write('inst', 1);
        if (M.sh?.n === 'home') drawSheet(1);
        window.liff?.isInClient?.() ? window.liff.openWindow({ url, external: true }) : window.open(url, '_blank', 'noopener');
      },
      async code(v, e) {
        if (stopped()) return;
        const s = M.sh; if (e) e.disabled = true; bad('');
        try {
          const r = await Net.ask({ op: 'code' });
          if (M.sh !== s) return;
          s.code = { code: r.code, exp: r.exp }; s.copied = false; s.ask = 0; drawSheet(1); startCode(s);
        } catch (er) {
          if (er && er.message === 'stale') return;
          if (M.sh === s) { if (e) e.disabled = false; bad(SERVER_ERR.has(er.message) ? '出せませんでした' : 'つながりません'); }
        }
      },
      async copyCode() {
        const s = M.sh, c = s?.code?.code; if (!c) return;
        const done = await copyText(c);
        if (done) {
          Fx.buzz(10);
          if (M.sh === s) { s.copied = true; drawSheet(1); }
        } else toast('コピーできなかったモ〜〜', '', 3000);
      },
      unpairAllAsk(v) { if (!M.sh) return; M.sh.ask = v === '1' ? 1 : 0; drawSheet(1); },
      async unpairAll(v, e) {
        if (stopped()) return;
        const s = M.sh; if (e) e.disabled = true; bad('');
        try {
          const r = await Net.ask({ op: 'unpairAll' });
          if (!r || r.ok !== true) throw new Error((r && r.e) || 'error');
          stopCode();
          if (M.sh === s) { s.code = null; s.ask = 0; hide(); }
          toast({ i: 'ok', a: 'すべての接続を切った' }, '', 4000);
        } catch (er) {
          if (er && er.message === 'stale') return;
          if (M.sh === s) { if (e) e.disabled = false; bad(SERVER_ERR.has(er.message) ? '切れませんでした' : 'つながりません'); }
        }
      },
      async unpair(v, e) {
        const s = M.sh; if (e) e.disabled = true; bad('');
        try {
          await Net.unpair();
          enterPair();
        } catch (er) {
          if (er && er.message === 'stale') return;
          if (M.sh === s) { if (e) e.disabled = false; bad('つながりません'); }
        }
      },
      async pair(v, e) {
        if (pairing) return;
        const inp = $('#code'), raw = (inp?.value || '').normalize('NFKC').replace(/\s+/g, '');
        if (!/^\d{8}$/.test(raw)) return bad('入れません', '#code');
        const btn = e || $('[data-a=pair]'); if (btn) btn.disabled = true; bad('');
        pairing = true;
        try {
          const r = await Net.pair(raw);
          if (inp) inp.value = '';
          M.pair = false;
          if (Array.isArray(r.items)) { applyLoad(r); snap(); draw(1); loadEvents(); }
          else { draw(1); load(); }
        } catch (er) {
          if (!M.pair) return;
          if (btn) { const ok = /^\d{8}$/.test(($('#code')?.value || '').normalize('NFKC').replace(/\s+/g, '')); btn.disabled = !ok; btn.classList?.toggle?.('go', ok); }
          bad(SERVER_ERR.has(er.message) ? '入れません' : 'つながりません', '#code');
        } finally {
          pairing = false;
        }
      },
      retryHeld() { Net.retryHeld(); },
      online() { M.offline = false; M.stop = ''; load(); }
    };

    const wipe = () => { again = null; redo = null; };
    return { A, checkPlaces, settle, stopCode, wipe, lock: () => lock, redo: () => redo, setRedo: (v) => { redo = v; } };
  };
  return { create };
})();
