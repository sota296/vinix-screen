/* 記録の画面の描画（数値・グラフ・カレンダー）。stats.js から呼ばれる。 */
window.StatsView = (() => {
  const XSVG = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const BACK = ['週に戻る', '月に戻る', '年に戻る', '全部に戻る'];

  const nice = (v) => {
    if (v <= 20) return Math.max(2, Math.ceil(v / 2) * 2);
    if (v <= 100) return Math.ceil(v / 10) * 10;
    if (v <= 200) return Math.ceil(v / 20) * 20;
    if (v <= 500) return Math.ceil(v / 50) * 50;
    if (v <= 1000) return Math.ceil(v / 100) * 100;
    const p = 10 ** Math.floor(Math.log10(v)), st = v / p <= 2 ? p / 5 : v / p <= 5 ? p / 2 : p;
    return Math.ceil(v / st) * st;
  };
  /* fine：件数は数が小さいので、目盛りを細かくする。 */
  const niceRange = (vals, fine) => {
    const mn = Math.min(...vals), mx = Math.max(...vals), sp = Math.max(mx - mn, fine ? 4 : 100);
    const steps = fine ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000] : [50, 100, 200, 250, 500, 1000, 2000];
    const st = steps.find((s) => (mx - mn) / s <= 3.5) || 2000;
    let lo = Math.max(0, Math.floor((mn - sp * 0.12) / st) * st);
    let hi = Math.ceil((mx + sp * 0.12) / st) * st;
    if (hi <= lo) hi = lo + st * 2;
    if (((hi - lo) / st) % 2) hi += st;
    return { lo, mid: (lo + hi) / 2, hi };
  };
  const gridHtml = (ticks) => `<div class="grid"><div class="gl" style="bottom:100%"><span>${ticks[2]}</span></div><div class="gl" style="bottom:50%"><span>${ticks[1]}</span></div><div class="gl" style="bottom:0%"><span>${ticks[0]}</span></div></div>`;

  const nums = (s, h) => {
    const { P, at, sel, u, k, cm } = s;
    const { $, E, fmt, G, lastCell, sumV, prevCmp, coSnap, doneOn } = h;
    const cmpHtml = (diff, unit, inv = false) => {
      const cls = diff === 0 ? 'eq' : (inv ? diff < 0 : diff > 0) ? 'up' : 'dn';
      const txt = diff > 0 ? `▲${fmt(diff)}${unit}` : diff < 0 ? `▼${fmt(-diff)}${unit}` : `±0${unit}`;
      return `<span class="${cls}">${txt}</span>`;
    };
    const el = (i) => G()?.children[at]?.querySelector(`button[data-i="${i}"]`);
    if (!P.length) return;
    const p = P[at], lc = lastCell(p), vVal = sel < 0 ? sumV(p.c) : p.c[sel].v, coC = sel < 0 ? lc : p.c[sel];
    $('#sw').textContent = sel < 0 ? p.t : p.c[sel].n;
    $('#sm0 .num').innerHTML = fmt(vVal) + '<small>件</small>';
    const m1n = $('#sm1 .num');
    const unit = cm ? '日' : '件', val = (x) => (cm ? x.co : x.cnt);
    const cur = coC.co != null ? val(coC) : null;
    m1n.innerHTML = fmt(cur) + `<small>${unit}</small>`;
    const pr = prevCmp();
    const was = pr ? val(pr) : null;
    let tone = 'neu';
    if (sel < 0 && was != null && cur != null) tone = cur < was ? 'good' : cur > was ? 'bad' : 'neu';
    m1n.className = 'num ' + tone;
    $('#s').classList.toggle('bad-dl', tone === 'bad');
    $('#s').classList.toggle('neu-dl', tone === 'neu');
    $('#sm1 .brk').textContent = `${cm ? `${fmt(coC.cnt)}件` : `合計${fmt(coC.co)}日`}・最長${fmt(coC.max)}日`;
    $('#sm0 .cmp').innerHTML = pr ? `<span class="df">${cmpHtml(vVal - pr.v, '件')}</span><span class="cf"><span>${pr.lbl}</span><span>${fmt(pr.v)}件</span></span>` : '';
    $('#sm1 .cmp').innerHTML = was != null && cur != null ? `<span class="df">${cmpHtml(cur - was, unit, true)}</span><span class="cf"><span>${pr.coLbl}</span><span>${fmt(was)}${unit}</span></span>` : '';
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

  const bars = (s, h) => {
    const { P, u, k, cm, A } = s;
    const { fmt, Y, DAY, md, ym, G, lastCell } = h;
    const albl = (c) => (k ? (c.f ? `${c.n}` : `${c.n} 持ち越し${cm ? `${fmt(c.co)}日 ${fmt(c.cnt)}件` : `${fmt(c.cnt)}件 合計${fmt(c.co)}日`} 最長${fmt(c.max)}日`) : `${c.n} ${c.v}件`);
    const yrMeta = (cs) => { const gs = []; cs.forEach((c, i) => { const y = Y(c.s); if (!gs.length || gs[gs.length - 1].y !== y) gs.push({ y, s: i, n: 0 }); gs[gs.length - 1].n++; }); return gs; };
    const g = G();
    if (!g) return;
    if (k === 1) {
      g.innerHTML = P.map((p) => {
        const len = p.c.length, many = len > 12, gs = u === 3 ? yrMeta(p.c) : [];
        const val = (c) => (cm ? c.co : c.cnt);
        const vals = p.c.filter((c) => !c.f && c.co != null).map(val);
        const { lo, mid, hi } = niceRange(vals.length ? vals : [0, cm ? 100 : 4], !cm);
        const toY = (v) => (v - lo) / (hi - lo) * 100;
        let lp = '', seg = false;
        const ys = p.c.map((c, i) => {
          if (!c.f && c.co != null) {
            const yPct = toY(val(c)), x = ((i + 0.5) / len * 1000).toFixed(2), y = ((1 - yPct / 100) * 1000).toFixed(2);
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

  return { nums, bars };
})();
