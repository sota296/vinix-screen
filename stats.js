/* 記録の画面（見本8版に準拠）。週・月・年・全部の切り替え、完了タスクと持ち越し（折れ線＋古い3件）。 */
window.Stats = (() => {
  const D = 864e5, U = Date.UTC;
  const $ = (s) => document.querySelector(s);
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const parseUtc = (iso) => Date.parse(iso + 'T00:00:00Z');
  const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
  const Y = (t) => new Date(t).getUTCFullYear();
  const MO = (t) => new Date(t).getUTCMonth();
  const DAY = (t) => new Date(t).getUTCDate();
  const WD = (t) => '日月火水木金土'[new Date(t).getUTCDay()];
  const md = (t) => (MO(t) + 1) + '/' + DAY(t);
  const ym = (t) => Y(t) + '年' + (MO(t) + 1) + '月';
  const ymKey = (t) => Y(t) + '-' + String(MO(t) + 1).padStart(2, '0');
  const rng = (s, e) => (s === e ? md(s) : Y(s) === Y(e) && MO(s) === MO(e) ? `${md(s)}〜${DAY(e)}` : `${md(s)}〜${md(e)}`);
  const fmt = (n) => (n == null ? '0' : Number(n).toLocaleString('en-US'));
  const mondayOf = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * D;

  const XSVG = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const BACK = ['週に戻る', '月に戻る', '年に戻る', '全部に戻る'];

  let T = 0, A = 0, u = 0, at = 0, sel = -1, k = 0, isOpen = false;
  let P = [], dayCache = {}, monthCache = {}, ytdCache = {}, fetchedRanges = [], fetchedMonths = false, reqSeq = 0;
  let scrolling = false, fingerDown = false, pendingRender = false, scrollT = 0;

  const nice = (v) => {
    if (v <= 20) return Math.max(2, Math.ceil(v / 2) * 2);
    if (v <= 100) return Math.ceil(v / 10) * 10;
    if (v <= 200) return Math.ceil(v / 20) * 20;
    if (v <= 500) return Math.ceil(v / 50) * 50;
    if (v <= 1000) return Math.ceil(v / 100) * 100;
    const p = 10 ** Math.floor(Math.log10(v)), st = v / p <= 2 ? p / 5 : v / p <= 5 ? p / 2 : p;
    return Math.ceil(v / st) * st;
  };
  const niceRange = (vals) => {
    const mn = Math.min(...vals), mx = Math.max(...vals), sp = Math.max(mx - mn, 100);
    const steps = [50, 100, 200, 250, 500, 1000, 2000];
    const st = steps.find((s) => (mx - mn) / s <= 3.5) || 2000;
    let lo = Math.max(0, Math.floor((mn - sp * 0.12) / st) * st);
    let hi = Math.ceil((mx + sp * 0.12) / st) * st;
    if (hi <= lo) hi = lo + st * 2;
    if (((hi - lo) / st) % 2) hi += st;
    return { lo, mid: (lo + hi) / 2, hi };
  };

  const dayData = (t) => dayCache[isoOf(t)] || null;
  const monthData = (t) => monthCache[ymKey(t)] || null;
  const coSnap = (t) => {
    const d = dayData(t);
    if (d) return { sum: d.co, cnt: d.cnt, max: d.max, top: d.top || [] };
    const m = monthData(t);
    if (m && m.snap === isoOf(t)) return { sum: m.co, cnt: m.cnt, max: m.max, top: m.top || [] };
    return { sum: 0, cnt: 0, max: 0, top: [] };
  };
  const doneOn = (t) => (dayData(t)?.items || []).map((title) => ({ t: title }));
  const Vday = (t) => (t < A || t > T ? 0 : dayData(t)?.v || 0);

  const spanDay = (s, e, l, n, dl2 = '') => {
    const f = s > T || e <= A;
    const v = f ? 0 : Vday(s);
    const snap = f ? null : Math.min(e - D, T);
    const co = snap != null ? coSnap(snap) : null;
    return { s, e, l, n, dl: dl2, v, snap, co: co ? co.sum : null, cnt: co ? co.cnt : 0, max: co ? co.max : 0, top: co ? co.top : [], f, now: s <= T && T < e, day: true };
  };
  const spanMonth = (s, l) => {
    const e = U(Y(s), MO(s) + 1, 1);
    const f = s > T || e <= A;
    const m = f ? null : monthData(s);
    const snap = f ? null : (m && m.snap ? parseUtc(m.snap) : Math.min(e - D, T));
    let v = 0, co = null, cnt = 0, max = 0, top = [];
    if (!f) {
      if (m) { v = m.v; co = m.co; cnt = m.cnt; max = m.max; top = m.top || []; }
      else {
        for (let t = Math.max(s, A); t < Math.min(e, T + D); t += D) v += Vday(t);
        const sn = coSnap(snap); co = sn.sum; cnt = sn.cnt; max = sn.max; top = sn.top;
      }
    }
    return { s, e, l, n: ym(s), dl: '', v, snap, co, cnt, max, top, f, now: s <= T && T < e, day: false };
  };

  const make = () => {
    const r = [];
    if (u === 0) {
      for (let m = mondayOf(A); m <= T; m += 7 * D) {
        r.push({
          t: md(m) + ' – ' + md(Math.min(m + 6 * D, T)), s: m,
          c: [...'月火水木金土日'].map((l, i) => {
            const t = m + i * D, d = DAY(t);
            return spanDay(t, t + D, l, md(t) + ' ' + l, d === 1 ? md(t) : '' + d);
          })
        });
      }
    }
    if (u === 1) {
      for (let m = U(Y(A), MO(A), 1); m <= T; m = U(Y(m), MO(m) + 1, 1)) {
        const c = [];
        for (let t = m; MO(t) === MO(m); t += D) {
          const d = DAY(t);
          c.push(spanDay(t, t + D, d === 1 ? md(t) : d % 7 === 1 ? '' + d : '', md(t) + ' ' + WD(t)));
        }
        const cur = Y(m) === Y(T) && MO(m) === MO(T);
        r.push({ t: cur ? md(m) + ' – ' + md(T) : ym(m), s: m, c });
      }
    }
    if (u === 2) {
      for (let y = Y(A); y <= Y(T); y++) {
        r.push({
          t: y === Y(T) ? `${y}年 1/1 – ${md(T)}` : y + '年', s: U(y, 0, 1),
          c: Array.from({ length: 12 }, (_, m) => spanMonth(U(y, m, 1), (m + 1) + '月'))
        });
      }
    }
    if (u === 3) {
      const c = [];
      for (let m = U(Y(A), MO(A), 1); m <= T; m = U(Y(m), MO(m) + 1, 1)) {
        c.push(spanMonth(m, MO(m) % 3 === 0 ? (MO(m) + 1) + '月' : ''));
      }
      r.push({ t: Y(A) === Y(T) ? `${Y(A)}年` : Y(A) + ' – ' + Y(T), s: U(Y(A), MO(A), 1), c });
    }
    return r;
  };

  const sumV = (a) => a.reduce((q, c) => q + c.v, 0);
  const lastCell = (p) => { for (let i = p.c.length - 1; i >= 0; i--) if (!p.c[i].f) return p.c[i]; return p.c[0]; };
  const prevCmp = () => {
    if (u === 3 || sel >= 0 || at === 0) return null;
    const p = P[at], pr = P[at - 1], curNow = at === P.length - 1;
    if (pr.s < A) return null;
    if (!curNow) {
      const last = pr.c[pr.c.length - 1], eInc = last.e - D, pre = u === 0 ? '前の週' : u === 1 ? '前の月' : Y(pr.s) + '年';
      return { v: sumV(pr.c), lbl: `${pre} ${rng(pr.s, eInc)}`, co: last.co ?? coSnap(eInc).sum, coLbl: `${pre} ${md(eInc)}` };
    }
    if (u === 0) {
      const ni = p.c.findIndex((x) => x.now), cnt = ni < 0 ? pr.c.length : ni + 1, eInc = pr.s + (cnt - 1) * D;
      return { v: sumV(pr.c.slice(0, cnt)), lbl: `先週 ${rng(pr.s, eInc)}`, co: coSnap(eInc).sum, coLbl: `先週 ${md(eInc)}` };
    }
    if (u === 1) {
      const prLast = DAY(U(Y(pr.s), MO(pr.s) + 1, 0)), d = Math.min(DAY(T), prLast), eInc = U(Y(pr.s), MO(pr.s), d);
      return { v: sumV(pr.c.slice(0, d)), lbl: `先月 ${rng(pr.s, eInc)}`, co: coSnap(eInc).sum, coLbl: `先月 ${md(eInc)}` };
    }
    if (u === 2) {
      const ytd = ytdCache[Y(pr.s)];
      if (!ytd || ytd.co == null) return null;
      const ps = U(Y(pr.s), 0, 1), eInc = parseUtc(ytd.snap);
      return { v: ytd.v, lbl: `${Y(pr.s)}年 ${rng(ps, eInc)}`, co: ytd.co, coLbl: `${Y(pr.s)}年 ${md(eInc)}` };
    }
    return null;
  };

  const cmpHtml = (diff, unit, inv = false) => {
    const cls = diff === 0 ? 'eq' : (inv ? diff < 0 : diff > 0) ? 'up' : 'dn';
    const txt = diff > 0 ? `▲${fmt(diff)}${unit}` : diff < 0 ? `▼${fmt(-diff)}${unit}` : `±0${unit}`;
    return `<span class="${cls}">${txt}</span>`;
  };
  const albl = (c) => (k ? (c.f ? `${c.n}` : `${c.n} 持ち越し${fmt(c.co)}日 ${fmt(c.cnt)}件 最長${fmt(c.max)}日`) : `${c.n} ${c.v}件`);
  const gridHtml = (ticks) => `<div class="grid"><div class="gl" style="bottom:100%"><span>${ticks[2]}</span></div><div class="gl" style="bottom:50%"><span>${ticks[1]}</span></div><div class="gl" style="bottom:0%"><span>${ticks[0]}</span></div></div>`;
  const yrMeta = (cs) => { const gs = []; cs.forEach((c, i) => { const y = Y(c.s); if (!gs.length || gs[gs.length - 1].y !== y) gs.push({ y, s: i, n: 0 }); gs[gs.length - 1].n++; }); return gs; };

  const G = () => $('#sg');
  const el = (i) => G()?.children[at]?.querySelector(`button[data-i="${i}"]`);

  const nums = () => {
    if (!P.length) return;
    const p = P[at], lc = lastCell(p), vVal = sel < 0 ? sumV(p.c) : p.c[sel].v, coC = sel < 0 ? lc : p.c[sel];
    $('#sw').textContent = sel < 0 ? p.t : p.c[sel].n;
    $('#sm0 .num').innerHTML = fmt(vVal) + '<small>件</small>';
    const m1n = $('#sm1 .num');
    m1n.innerHTML = fmt(coC.co) + '<small>日</small>';
    const pr = prevCmp();
    let tone = 'neu';
    if (sel < 0 && pr && coC.co != null) tone = coC.co < pr.co ? 'good' : coC.co > pr.co ? 'bad' : 'neu';
    m1n.className = 'num ' + tone;
    $('#s').classList.toggle('bad-dl', tone === 'bad');
    $('#s').classList.toggle('neu-dl', tone === 'neu');
    $('#sm1 .brk').textContent = `${fmt(coC.cnt)}件・最長${fmt(coC.max)}日`;
    $('#sm0 .cmp').innerHTML = pr ? `<span class="df">${cmpHtml(vVal - pr.v, '件')}</span><span class="cf"><span>${pr.lbl}</span><span>${fmt(pr.v)}件</span></span>` : '';
    $('#sm1 .cmp').innerHTML = pr && coC.co != null ? `<span class="df">${cmpHtml(coC.co - pr.co, '日', true)}</span><span class="cf"><span>${pr.coLbl}</span><span>${fmt(pr.co)}日</span></span>` : '';
    $('#sp').disabled = at === 0;
    $('#sx').disabled = at === P.length - 1;
    $('#s .nav').classList.toggle('solo', P.length <= 1);
    [...G().children].forEach((g, i) => g.classList.toggle('pick', i === at && sel >= 0));
    G().querySelectorAll('[aria-pressed=true]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    G().querySelectorAll('.l.ov').forEach((l) => l.classList.remove('ov'));
    if (sel >= 0) {
      el(sel)?.setAttribute('aria-pressed', 'true');
      const len = p.c.length, rad = u === 1 && k === 1 ? 4 : u === 3 ? 3 : u === 2 ? 1 : 0;
      if (rad) {
        const c0 = len > 12 ? (sel <= 2 ? 2 : sel >= len - 3 ? len - 3 : sel) : sel;
        G().children[at]?.querySelectorAll('button[data-i]').forEach((b) => {
          const j = +b.dataset.i;
          if (j !== sel && Math.abs(j - c0) <= rad) b.querySelector('.l')?.classList.add('ov');
        });
      }
    }
    const cls = $('#scls');
    if (sel >= 0) { cls.classList.add('back'); cls.textContent = BACK[u]; cls.removeAttribute('aria-label'); }
    else { cls.classList.remove('back'); cls.innerHTML = XSVG; cls.setAttribute('aria-label', '閉じる'); }
    const st = $('#sst'), d = sel >= 0 ? p.c[sel] : null;
    if (k === 1) {
      const rows = (coC && coC.top && coC.top.length ? coC.top : (coC && coC.snap != null ? coSnap(coC.snap).top : []));
      st.classList.toggle('do', rows.length > 0);
      $('#s').classList.toggle('st-open', rows.length > 0);
      if (rows.length) { st.scrollTop = 0; st.innerHTML = rows.map((r) => `<p><span class="tt">${E(r[0])}</span><em>${fmt(r[1])}日</em></p>`).join(''); }
    } else {
      const rows = k === 0 && d && d.day ? doneOn(d.s) : [];
      st.classList.toggle('do', rows.length > 0);
      $('#s').classList.toggle('st-open', rows.length > 0);
      if (rows.length) { st.scrollTop = 0; st.innerHTML = rows.map((r) => `<p><span class="tt">${E(r.t)}</span></p>`).join(''); }
    }
  };

  const bars = () => {
    const g = G();
    if (!g) return;
    if (k === 1) {
      g.innerHTML = P.map((p) => {
        const len = p.c.length, many = len > 12, gs = u === 3 ? yrMeta(p.c) : [];
        const vals = p.c.filter((c) => !c.f && c.co != null).map((c) => c.co);
        const { lo, mid, hi } = niceRange(vals.length ? vals : [0, 100]);
        const toY = (v) => (v - lo) / (hi - lo) * 100;
        let lp = '', seg = false;
        const ys = p.c.map((c, i) => {
          if (!c.f && c.co != null) {
            const yPct = toY(c.co), x = ((i + 0.5) / len * 1000).toFixed(2), y = ((1 - yPct / 100) * 1000).toFixed(2);
            lp += (seg ? 'L' : 'M') + x + ' ' + y + ' '; seg = true; return yPct;
          }
          seg = false; return null;
        });
        const seps = u === 3 ? gs.slice(1).map((gr) => `<div class="ysep" style="left:${gr.s / len * 100}%"></div>`).join('') : '';
        const yls = u === 3 ? `<div class="yls">${gs.map((gr) => `<span class="yl" style="left:${(gr.s + gr.n / 2) / len * 100}%">${gr.y}</span>`).join('')}</div>` : '';
        const lastIdx = p.c.indexOf(lastCell(p));
        const btns = p.c.map((c, i) => {
          const yPct = ys[i];
          const dlbl = u === 3 ? ym(c.s).slice(2).replace('年', '/').replace('月', '') : u === 1 ? md(c.s) : c.l;
          const lEdge = many ? (i <= 2 ? ' el' : i >= len - 3 ? ' er' : '') : '';
          const lInner = u === 0 ? `<span class="lw">${c.l}</span><span class="ld">${c.dl}</span>` : c.l;
          const dot = yPct != null ? `<span class="pt${i === lastIdx ? ' last' : ''}" style="bottom:${yPct}%"></span>` : '';
          return `<button data-i="${i}" ${c.f ? 'disabled' : ''} class="${c.now && len < 13 ? 'now' : ''}" aria-pressed="false" aria-label="${albl(c)}"><span class="bw">${dot}</span><span class="l${lEdge}" data-l="${dlbl}">${lInner}</span></button>`;
        }).join('');
        return `<div class="pg${many ? ' many' : ''}${u === 0 ? ' pg-wk' : ''}${u === 1 ? ' pg-mo' : ''}${u === 2 ? ' pg-yr' : ''}${u === 3 ? ' pg-all' : ''}"><div class="plot">${gridHtml([fmt(lo), fmt(mid), fmt(hi)])}<div class="line-area">${seps}<svg class="ls" viewBox="0 0 1000 1000" preserveAspectRatio="none">${lp ? `<path class="lp" d="${lp}" vector-effect="non-scaling-stroke"/>` : ''}</svg></div><div class="pts">${btns}</div>${yls}</div></div>`;
      }).join('');
      return;
    }
    if (u === 1) {
      const mxDay = Math.max(1, ...P.flatMap((p) => p.c.map((c) => c.v)));
      const wd = [...'月火水木金土日'].map((w) => `<span class="cw">${w}</span>`).join('');
      g.innerHTML = P.map((p) => {
        const off = (new Date(p.s).getUTCDay() + 6) % 7, rows = Math.ceil((off + p.c.length) / 7);
        const cells = '<span class="ce"></span>'.repeat(off) + p.c.map((c, i) => {
          const d = DAY(c.s); let body = '', cls = 'cd' + (c.now ? ' now' : ''), sty = '';
          if (!c.f && c.v > 0) { cls += ' lv'; sty = ` style="--lv:${Math.round(16 + c.v / mxDay * 46)}%"`; body = `<span class="cv">${c.v}</span>`; }
          return `<button data-i="${i}" ${c.f ? 'disabled' : ''} class="${cls}"${sty} aria-pressed="false" aria-label="${albl(c)}"><span class="dn">${d}</span>${body}</button>`;
        }).join('');
        return `<div class="pg cal-pg"><div class="cal" style="--rows:${rows}">${wd}${cells}</div></div>`;
      }).join('');
      return;
    }
    g.innerHTML = P.map((p) => {
      const rawMx = Math.max(1, ...p.c.map((c) => c.v)), mx = nice(rawMx), ticks = ['0', fmt(mx / 2), fmt(mx)], len = p.c.length, many = len > 12, gs = u === 3 ? yrMeta(p.c) : [];
      const seps = u === 3 ? `<div class="line-area">${gs.slice(1).map((gr) => `<div class="ysep" style="left:${gr.s / len * 100}%"></div>`).join('')}</div>` : '';
      const yls = u === 3 ? `<div class="yls">${gs.map((gr) => `<span class="yl" style="left:${(gr.s + gr.n / 2) / len * 100}%">${gr.y}</span>`).join('')}</div>` : '';
      const inner = p.c.map((c, i) => {
        const h = c.v / mx * 100, z = !c.v && !c.f && c.e > A;
        const tipEdge = i === 0 || (many && i <= 2) ? ' tl' : i === len - 1 || (many && i >= len - 3) ? ' tr' : '';
        const dlbl = u === 3 ? ym(c.s).slice(2).replace('年', '/').replace('月', '') : c.l;
        const lEdge = many ? (i <= 2 ? ' el' : i >= len - 3 ? ' er' : '') : '';
        const lInner = u === 0 ? `<span class="lw">${c.l}</span><span class="ld">${c.dl}</span>` : c.l;
        return `<button data-i="${i}" ${c.f ? 'disabled' : ''} class="${c.now && len < 13 ? 'now' : ''}" aria-pressed="false" aria-label="${albl(c)}"><span class="bw"><span class="b${z ? ' z' : ''}" style="height:${h}%"></span>${u === 0 && !c.f && c.v > 0 ? `<span class="v" style="bottom:calc(${h}% + 3px)">${c.v}</span>` : ''}${!c.f ? `<span class="tip${tipEdge}" style="bottom:calc(${h}% + 4px)">${fmt(c.v)}件</span>` : ''}</span><span class="l${lEdge}" data-l="${dlbl}">${lInner}</span></button>`;
      }).join('');
      return `<div class="pg${many ? ' many' : ''}${u === 0 ? ' pg-wk' : ''}${u === 2 ? ' pg-yr' : ''}${u === 3 ? ' pg-all' : ''}"><div class="plot">${gridHtml(ticks)}${seps}<div class="bars">${inner}</div>${yls}</div></div>`;
    }).join('');
  };

  const jump = () => {
    const g = G(); if (!g) return;
    g.style.scrollSnapType = 'none';
    g.scrollLeft = at * g.clientWidth;
    void g.offsetWidth;
    g.style.scrollSnapType = '';
  };

  const applyData = () => {
    pendingRender = false;
    if (!isOpen) return;
    const curS = P[at]?.s;
    P = make();
    if (curS != null) { at = P.findIndex((x) => x.s === curS); if (at < 0) at = P.length - 1; }
    bars(); jump(); nums();
  };

  const hasRange = (fromIso, toIso) => fetchedRanges.some(([f, t]) => f <= fromIso && t >= toIso);
  async function ensureData() {
    if (!P.length) return;
    const seq = ++reqSeq;
    let body;
    if (u === 2 || u === 3) {
      if (fetchedMonths) return;
      body = { op: 'stats', detail: 'month', from: isoOf(A), to: isoOf(T) };
    } else {
      const p = P[at], pr = at > 0 ? P[at - 1] : p;
      const fromMs = Math.max(A, pr.s);
      const toMs = Math.min(T, p.c[p.c.length - 1].e - D);
      const fromIso = isoOf(fromMs), toIso = isoOf(toMs);
      if (hasRange(fromIso, toIso)) return;
      body = { op: 'stats', detail: 'day', from: fromIso, to: toIso };
    }
    try {
      const r = await Net.ask(body);
      if (r.since) A = parseUtc(r.since);
      if (r.today) T = parseUtc(r.today);
      if (r.days) { Object.assign(dayCache, r.days); fetchedRanges.push([r.from, r.to]); }
      if (r.months) { Object.assign(monthCache, r.months); Object.assign(ytdCache, r.ytd || {}); fetchedMonths = true; }
      if (seq === reqSeq && isOpen) {
        if (scrolling || fingerDown) pendingRender = true;
        else applyData();
      }
    } catch { /* offline: keep whatever is rendered */ }
  }

  const loadUnit = (t) => {
    P = make();
    at = P.length - 1;
    if (t) while (at > 0 && P[at].s > t) at--;
    sel = -1;
    $('#sk').style.setProperty('--at', u);
    document.querySelectorAll('#sk button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === u)));
    kind(k);
    ensureData();
  };
  const kind = (n) => {
    k = n;
    $('#s').classList.toggle('dl', !!n);
    $('#sm0').setAttribute('aria-pressed', String(!n));
    $('#sm1').setAttribute('aria-pressed', String(!!n));
    bars(); jump(); nums();
  };
  const pickMetric = (n) => { if (sel >= 0) sel = -1; if (n === k) nums(); else kind(n); };

  const setOpen = (o) => {
    isOpen = o;
    $('#sh').classList.toggle('on', o);
    for (const s of ['#view', '#tabs']) { const el0 = $(s); if (el0) el0.inert = o; }
    if (o) {
      T = parseUtc(View.M.T);
      A = parseUtc(View.M.streak?.since || '2026-12-21');
      if (A > T) A = T;
      u = 0; k = 0;
      loadUnit();
    }
  };

  let wired = false;
  const wire = () => {
    if (wired) return;
    wired = true;
    $('#sm0').onclick = () => pickMetric(0);
    $('#sm1').onclick = () => pickMetric(1);
    document.querySelectorAll('#sk button').forEach((b, i) => {
      b.onclick = () => {
        const last = at === P.length - 1;
        const t = u === 3 ? 0 : sel >= 0 ? P[at].c[sel].s : last ? 0 : P[at].c[P[at].c.length - 1].s;
        u = i; loadUnit(t);
      };
    });
    const g = G();
    const settled = () => {
      scrolling = false;
      if (fingerDown || !isOpen) return;
      const w = g.clientWidth || 1;
      const i = Math.max(0, Math.min(P.length - 1, Math.round(g.scrollLeft / w)));
      if (i !== at) { at = i; sel = -1; nums(); ensureData(); }
      if (pendingRender) applyData();
      else if (Math.abs(g.scrollLeft - at * w) > 1) jump();
    };
    g.addEventListener('scroll', () => {
      scrolling = true;
      clearTimeout(scrollT);
      scrollT = setTimeout(settled, 140);
      const w = g.clientWidth || 1;
      const i = Math.max(0, Math.min(P.length - 1, Math.round(g.scrollLeft / w)));
      if (i !== at) { at = i; sel = -1; nums(); ensureData(); }
    }, { passive: true });
    g.addEventListener('scrollend', () => { clearTimeout(scrollT); settled(); }, { passive: true });
    g.addEventListener('pointerdown', () => { fingerDown = true; }, { passive: true });
    for (const n of ['pointerup', 'pointercancel']) g.addEventListener(n, () => { fingerDown = false; if (!scrolling && pendingRender) settled(); }, { passive: true });
    addEventListener('resize', () => { if (isOpen) jump(); });
    const go = (d) => {
      const i = at + d; if (i < 0 || i >= P.length) return;
      const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
      scrolling = !calm;
      g.scrollTo({ left: i * g.clientWidth, behavior: calm ? 'auto' : 'smooth' });
      clearTimeout(scrollT);
      scrollT = setTimeout(settled, calm ? 0 : 420);
    };
    $('#sp').onclick = () => go(-1);
    $('#sx').onclick = () => go(1);
    const pickAt = (x, y) => {
      const bs = [...(g.children[at]?.querySelectorAll('button[data-i]') || [])], c = P[at]?.c || [];
      if (!bs.length) return;
      let i = -1, best = 1e9;
      bs.forEach((b) => {
        const j = +b.dataset.i, r = b.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        const dist = u === 1 && k === 0 ? Math.hypot(x - cx, y - cy) : Math.abs(x - cx);
        if (dist < best) { best = dist; i = j; }
      });
      if (i >= 0 && !c[i].f && i !== sel) { sel = i; nums(); navigator.vibrate?.(4); }
    };
    let hold = 0, scr = false, did = false, x0 = 0, y0 = 0;
    g.addEventListener('touchstart', (e) => { fingerDown = true; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; did = false; hold = setTimeout(() => { scr = did = true; pickAt(x0, y0); }, 260); }, { passive: true });
    g.addEventListener('touchmove', (e) => { const x = e.touches[0].clientX, y = e.touches[0].clientY; if (scr) { e.preventDefault(); pickAt(x, y); } else if (Math.hypot(x - x0, y - y0) > 6) clearTimeout(hold); }, { passive: false });
    for (const n of ['touchend', 'touchcancel']) g.addEventListener(n, () => { clearTimeout(hold); scr = false; fingerDown = false; if (!scrolling && pendingRender) settled(); });
    g.addEventListener('contextmenu', (e) => e.preventDefault());
    g.addEventListener('click', (e) => {
      if (did) { did = false; e.stopPropagation(); return; }
      const b = e.target.closest('button[data-i]');
      if (!b || b.disabled) { sel = -1; return nums(); }
      const i = +b.dataset.i; sel = sel === i ? -1 : i; nums();
    });
    $('#sh').onclick = (e) => { if (e.target.id === 'sh') setOpen(false); };
    $('#s .grip').onclick = () => setOpen(false);
    $('#scls').onclick = () => { if (sel >= 0) { sel = -1; nums(); } else setOpen(false); };

    const S = $('#s');
    let gy = null, gx = 0, gdrag = false, gpid = null, noClick = false, ncT = 0;
    S.addEventListener('click', (e) => { if (noClick) { noClick = false; clearTimeout(ncT); e.stopPropagation(); e.preventDefault(); } }, true);
    S.addEventListener('click', (e) => { if (sel >= 0 && !e.target.closest('button,#sst')) { sel = -1; nums(); } });
    S.addEventListener('pointerdown', (e) => { if (e.target.closest('#sg,#sst')) return; gy = e.clientY; gx = e.clientX; gdrag = false; gpid = e.pointerId; });
    S.addEventListener('pointermove', (e) => {
      if (gy == null || e.pointerId !== gpid) return;
      const dy = e.clientY - gy, dx = e.clientX - gx;
      if (!gdrag && dy > 10 && dy > Math.abs(dx)) { gdrag = true; try { S.setPointerCapture(e.pointerId); } catch {} }
      if (gdrag) S.style.cssText = `transition:none;transform:translateY(${Math.max(0, dy)}px)`;
    });
    const endDrag = (e) => {
      if (gy == null || e.pointerId !== gpid) return;
      const dy = e.clientY - gy, was = gdrag; gy = null; gdrag = false; gpid = null; S.style.cssText = '';
      if (was) { noClick = true; clearTimeout(ncT); ncT = setTimeout(() => { noClick = false; }, 120); if (e.type === 'pointerup' && dy > 70) setOpen(false); }
    };
    S.addEventListener('pointerup', endDrag);
    S.addEventListener('pointercancel', endDrag);
    addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    });
  };

  const MILESTONES = new Set([7, 14, 30, 50, 100, 200, 365]);
  let okT;
  /** 本人の行動に反応する小さな「モ〜〜」（全部終わった・節目・久しぶり）。 */
  const cheer = (text, mood = 'joy') => {
    const o = $('#ok'); if (!o) return;
    o.innerHTML = `<p>${E(text)}</p>${View.vx(mood)}`;
    clearTimeout(okT);
    requestAnimationFrame(() => o.classList.add('on'));
    okT = setTimeout(() => o.classList.remove('on'), 2400);
  };
  /** 朝の出迎え：その日はじめて開いたときだけ（URL指定の用事画面では出さない）。触って閉じるまで、読み直しても出す。 */
  const greet = (u0, goal, wait) => {
    const t = View.M.T, lastOpen = Net.read('lastOpen', ''), open = Net.read('greetOpen', '') === t;
    if (Net.read('greet', '') === t || (u0 && !open) || goal.place || goal.add || goal.guide || (goal.tab && goal.tab !== '今日')) { Net.write('lastOpen', t); return; }
    Net.write('greetOpen', t);
    const hi = document.createElement('button'); hi.id = 'hi'; $('#phone').append(hi);
    const show = () => {
      if (hi.onclick) return; hi.removeAttribute?.('aria-hidden');
      const n = View.streak().n, say = lastOpen && View.diff(lastOpen) <= -3 ? '久しぶりモ〜〜' : MILESTONES.has(n) ? `${n}日連続モ〜〜！` : '';
      hi.setAttribute('aria-label', `${n}日連続。閉じる`);
      hi.innerHTML = `<span class="n"><svg class="f" aria-hidden="true"><use href="#i-fire2"/></svg><strong>${n}</strong><span class="d">日連続</span>${say ? `<span class="say-hi">${E(say)}</span>` : ''}</span><span class="c">${View.vx('wave')}</span>`;
      hi.onclick = () => {
        Net.write('greet', t); Net.write('greetOpen', null); Net.write('lastOpen', t);
        const rBtn = $('#r'), fEl = $('#r .f'), slow = matchMedia('(prefers-reduced-motion:reduce)').matches;
        if (!rBtn || !fEl || slow) { hi.remove(); return; }
        const to = rBtn.getBoundingClientRect(), f = fEl.getBoundingClientRect(), o = { duration: 420, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'forwards' };
        const fly = (el0, x, y, h) => { el0.style.animation = 'none'; const a = el0.getBoundingClientRect(); return el0.animate({ transform: ['none', `translate(${x - a.x - a.width / 2}px,${y - a.y - a.height / 2}px) scale(${h / (a.height || 1)})`] }, o); };
        rBtn.style.opacity = 0; hi.classList.add('bye');
        fly(hi.querySelector('.f'), f.x + f.width / 2, f.y + f.height / 2, f.height);
        fly(hi.querySelector('strong'), f.right + 3 + Math.max(0, to.right - 8 - f.right - 3) / 2, to.y + to.height / 2, 20).finished.then(() => {
          rBtn.style.opacity = ''; hi.remove();
          rBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
        }, () => { rBtn.style.opacity = ''; hi.remove(); });
      };
    };
    if (!wait) return show();
    hi.setAttribute('aria-hidden', 'true');
    const id = setTimeout(show, 2000), done = () => { clearTimeout(id); show(); };
    Promise.resolve(wait).then(done, done);
  };

  return {
    open() { wire(); setOpen(true); }, close() { if (isOpen) setOpen(false); }, isOpen: () => isOpen,
    dirty() { dayCache = {}; monthCache = {}; ytdCache = {}; fetchedRanges = []; fetchedMonths = false; },
    cheer, greet, isMilestone: (n) => MILESTONES.has(n),
    refreshGreet() {
      const hi = $('#hi'); if (!hi || hi.classList.contains('bye')) return;
      const n = View.streak().n, s = hi.querySelector('strong');
      if (s && s.textContent !== String(n)) { s.textContent = n; hi.setAttribute('aria-label', `${n}日連続。閉じる`); }
    }
  };
})();
