/* 手ざわり（SPEC-006 の4章）。押した感じ、完了の「ポン」、全部終わったときの紙吹雪。中身には触れない。 */
window.Fx = (() => {
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const SPRING = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.2,.8,.2,1)';
  const go = (el, frames, opt) => (el && !calm() ? el.animate(frames, opt) : null);
  const layer = () => document.querySelector('#phone');
  /* iPhone には、ふるわせる命令がない。隠した本物のスイッチを切りかえて頼む（新しい iOS では効かないことがある。確実なのは、指が直接スイッチに触れる .chk と .hx）。 */
  let sw = null;
  const buzz = (n) => {
    try {
      if (navigator.vibrate) return void navigator.vibrate(n);
      if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; // 書いている間は、キーボードを守る
      if (!sw) { sw = document.createElement('label'); sw.style.cssText = 'position:fixed;left:-99px;opacity:0;pointer-events:none'; sw.setAttribute('aria-hidden', 'true'); sw.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.append(sw); }
      sw.click();
    } catch { /* ふるえなくても動く */ }
  };

  // メールは完了時に一覧ごと閉じるので、押した行だけを元の位置に残す。
  document.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-a="mailDone"]');
    if (!button) return;
    const row = button.closest('.row'), shade = button.closest('#shade');
    const { left, top, width, height } = row.getBoundingClientRect();
    setTimeout(() => {
      if (!shade?.classList.contains('bye') || !window.View.find(button.dataset.v)?.done) return;
      const copy = row.cloneNode(true);
      copy.inert = true;
      copy.classList.add('mail-mark');
      copy.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
      copy.querySelector('.chk').classList.add('completed');
      layer().append(copy);
      setTimeout(() => copy.remove(), 600);
    }, 0);
  }, true);

  /* 押しているあいだ沈む。すばやく離しても、少しだけ沈んで見えるようにする。 */
  let held = null, at = 0;
  const up = () => { const b = held; held = null; if (b) setTimeout(() => b.classList.remove('dn'), Math.max(0, 110 - (performance.now() - at))); };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.matches('.hx>input') ? e.target.previousElementSibling : e.target.closest('[data-a],summary');
    if (!b || b.disabled) return;
    held?.classList.remove('dn'); held = b.matches('input') ? b.parentNode : b; at = performance.now(); held.classList.add('dn');
  }, true);
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, up, true);

  /** 粒が飛び散る */
  function spray(x, y, n, far, colors, ms, fall = 0) {
    if (calm()) return;
    const box = layer();
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'), a = (i / n) * Math.PI * 2 + (fall ? Math.random() : 0), r = far * (fall ? .4 + Math.random() * .8 : 1), dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      p.className = fall ? 'bit paper' : 'bit'; p.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]}`; box.append(p);
      const end = fall ? [{ transform: 'translate(-50%,-50%) scale(.4)' }, { transform: `translate(${dx}px,${dy - far * .5}px) rotate(${a * 90}deg)`, offset: .35, easing: 'ease-in' }, { transform: `translate(${dx * 1.3}px,${dy + fall}px) rotate(${a * 300}deg)`, opacity: 0 }]
        : [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(0)`, opacity: 1 }];
      p.animate(end, { duration: ms, easing: OUT, fill: 'forwards' }).finished.then(() => p.remove(), () => p.remove());
    }
  }
  const spot = (el) => { const r = el.getBoundingClientRect(), b = layer().getBoundingClientRect(); return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2]; };

  /* 9秒以内に続けて片づけると、散る粒がふえる（言葉や音は出さない。本人の希望） */
  let run = 0, last = 0, dragging = false;

  /** えらんでいる月の札を、見えるところへ */
  const mons = () => { const e = document.querySelector('#sheet .ms [aria-pressed=true]'); if (e) e.parentNode.scrollLeft = e.offsetLeft - e.parentNode.offsetLeft - 60; };
  const months = (sheet, go) => {
    /* カレンダーは、横に払うと前後の月へ。指についてきて、足りなければ戻る。 */
    let cx = null; sheet.addEventListener('touchstart', (e) => { const g = e.target.closest('.dg'); cx = g && e.touches.length === 1 ? { g, x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, on: false } : null; }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
      if (!cx) return; const q = e.touches[0], dx = q.clientX - cx.x; if (!cx.on) { if (Math.abs(q.clientY - cx.y) > 10 && Math.abs(q.clientY - cx.y) > Math.abs(dx)) { cx = null; return; } if (Math.abs(dx) < 8) return; cx.on = true; }
      if (e.cancelable) e.preventDefault(); const m = sheet.querySelector('.ms [aria-pressed=true]'), to = dx < 0 ? m?.nextElementSibling : m?.previousElementSibling; cx.to = to?.matches('button') ? to : null; cx.d = cx.to ? dx : dx / 4; cx.g.style.transform = `translateX(${cx.d}px)`; cx.g.style.opacity = 1 - Math.min(Math.abs(cx.d) / 500, .5);
    }, { passive: false });
    for (const n of ['touchend', 'touchcancel']) sheet.addEventListener(n, () => { const c = cx; cx = null; if (!c?.on) return; if (n === 'touchend' && c.to && Math.abs(c.d) > 44) return go(c.to.dataset.v); Fx.settle(c.g); });
  };
  return { mons, months,
    buzz,
    // 別の行の操作で描き直しても、先の行は残り時間だけ表示する。
    completed(root, pending) {
      if (calm()) return;
      for (const mark of root.querySelectorAll('.completed')) {
        const row = mark.closest('.row'), box = row.closest('.memo-card,.task-card') || row;
        const effect = pending.get(row.dataset.id);
        if (!effect) continue;
        const elapsed = performance.now() - effect.at, done = effect.fromArchive == null;
        const h = box.offsetHeight + 'px', end = { height: '0px', minHeight: '0px' };
        if (done) {
          // カード間の隙間も一緒に詰める。再描画では離した位置からの経過時間を引く。
          if (box !== row && box.parentElement.children.length > 1) end.marginBottom = '-' + getComputedStyle(box.parentElement).rowGap;
          const slideMs = 160;
          if (elapsed < slideMs) {
            const w = row.offsetWidth, slide = { duration: slideMs, delay: -elapsed, easing: OUT, fill: 'both' };
            row.classList.add('sw-out');
            row.classList.remove('on');
            for (const part of row.querySelectorAll(':scope > .chk, :scope > .b')) {
              part.animate([{ transform: `translateX(${effect.dx}px)` }, { transform: `translateX(${Math.max(w, effect.dx)}px)` }], slide);
            }
            // 払い中の印の中心は左余白20px＋幅22pxの半分。
            mark.querySelector('svg').animate([{ transform: `translateX(${31 - w / 2}px) scale(.65)` }, { transform: 'none' }], slide);
          }
        } else {
          mark.style.animationDelay = -elapsed + 'ms';
          end.opacity = 0;
        }
        box.animate([{ height: h, minHeight: h, opacity: 1 }, end],
          { duration: effect.collapse, delay: effect.wait - elapsed, easing: OUT, fill: done ? 'both' : 'forwards' });
      }
    },
    /** 片づけた回数を続きで数える */
    win() { const t = performance.now(); run = t - last < 9000 ? run + 1 : 1; last = t; return run; },
    /** 数字が0から上がって、ピタッと止まる */
    count(el, to) { if (calm() || to < 2) { el.textContent = to; return; } const t0 = performance.now(), f = (t) => { const p = Math.min((t - t0) / 700, 1); el.textContent = Math.round(to * (1 - (1 - p) ** 3)); if (p < 1 && el.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); },
    /** はじめに開いたとき、行が順に出る */
    stagger(els) { [...els].slice(0, 12).forEach((e, i) => go(e, [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: i * 35, fill: 'backwards', easing: OUT })); },
    /** 完了：丸がはずみ、印が書かれ、粒が散る */
    done(row, n = 1) {
      const c = row?.querySelector('.chk i'); if (!c) return;
      buzz(12);
      go(c, [{ transform: 'scale(.6)' }, { transform: 'scale(1.28)', offset: .45 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
      spray(...spot(c), Math.min(6 + n * 2, 18), Math.min(26 + n * 6, 64), n > 2 ? ['#c04bff', '#ff5fa8', '#ffc83d', '#58b7ff'] : ['var(--go)', '#ffc83d'], 520);
    },
    /** 今日の分が全部終わった */
    party() { const b = layer(); buzz([15, 60, 25]); spray(b.clientWidth / 2, b.clientHeight * .3, 44, 170, ['#ffc83d', '#4fd08a', '#ff7a70', '#58b7ff', '#b58cff'], 1500, 420); },
    /** 1件ずつの札が飛んでいき、次の札が出る。draw の前に呼び、返ってきたものを後で呼ぶ。 */
    card(to) {
      const el = document.querySelector('.one:not(.ghost)'); if (!el || calm()) return () => {};
      const tf = el.style.transform; el.style.transform = ''; const r = el.getBoundingClientRect(), b = layer().getBoundingClientRect(), g = el.cloneNode(true); el.style.transform = tf;
      return () => {
        g.inert = true; g.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
        g.className = 'card one ghost'; g.style.cssText = `left:${r.left - b.left}px;top:${r.top - b.top}px;width:${r.width}px;height:${r.height}px`; layer().append(g);
        const t = { left: 'translate(-115%,10px) rotate(-7deg)', right: 'translate(115%,10px) rotate(7deg)', down: 'translateY(60px) scale(.8)' }[to];
        g.animate([{ transform: tf || 'none', opacity: 1 }, { transform: t, opacity: to === 'down' ? 0 : 1 }], { duration: tf ? 240 : 300, easing: tf ? 'ease-out' : 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }).finished.then(() => g.remove(), () => g.remove());
        go(document.querySelector('.one:not(.ghost)'), [{ transform: 'scale(.94)', opacity: .5 }, { transform: 'scale(1)', opacity: 1 }], { duration: 340, easing: SPRING });
      };
    },
    /** 書いた文字が上へ動いて1行になり、チェックが書かれる（061・161） */
    got(li) { buzz(8); go(li, [{ transform: 'translateY(46px)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: OUT }); go(li?.querySelector('i'), [{ transform: 'scale(.3)' }, { transform: 'scale(1.2)', offset: .6 }, { transform: 'none' }], { duration: 320, delay: 120, fill: 'backwards' }); go(li?.querySelector('svg'), [{ strokeDasharray: 24, strokeDashoffset: 24 }, { strokeDasharray: 24, strokeDashoffset: 0 }], { duration: 240, delay: 200, fill: 'backwards', easing: 'ease-out' }); },
    /** 一言が変わると、VINIX が小さくうなずく */
    nod(el) { go(el, [{ transform: 'none' }, { transform: 'scale(1.05,.92)', offset: .25 }, { transform: 'scale(.98,1.05)', offset: .6 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); },
    /** 登録できた：真ん中に丸が浮かび、チェックが書かれて消える（070・160 の考え方） */
    check() {
      const b = layer(), p = document.createElement('div'), end = () => p.remove(); b.querySelectorAll('.okay').forEach((e) => e.remove());
      p.className = 'okay'; p.setAttribute('aria-hidden', 'true'); p.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5.500 12.500l4.300 4.300 8.700-9.300"/></svg>'; b.append(p); buzz(12);
      if (calm()) return void setTimeout(end, 800);
      const C = 'translate(-50%,-50%) ';
      p.animate([{ transform: C + 'scale(.3)', opacity: 0 }, { transform: C + 'scale(1.12)', opacity: 1, offset: .2 }, { transform: C + 'scale(1)', opacity: 1, offset: .32 }, { transform: C + 'scale(1)', opacity: 1, offset: .8 }, { transform: C + 'scale(.85)', opacity: 0 }], { duration: 1050, easing: 'ease-out' }).finished.then(end, end);
      go(p.querySelector('path'), [{ strokeDasharray: 20, strokeDashoffset: 20 }, { strokeDasharray: 20, strokeDashoffset: 0 }], { duration: 280, delay: 170, fill: 'backwards', easing: 'ease-out' });
      setTimeout(() => p.isConnected && spray(...spot(p), 10, 78, ['var(--go)', '#ffc83d'], 520), 150);
    },
    /** 戻した札が、出ていった方から帰ってくる */
    back(way) { go(document.querySelector('.one:not(.ghost)'), [{ transform: { left: 'translate(-115%,10px) rotate(-7deg)', down: 'translateY(60px) scale(.8)' }[way] || 'translate(115%,10px) rotate(7deg)', opacity: way === 'down' ? 0 : 1 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.2,1.15,.4,1)' }); },
    /** 戻した行が、右からすべって入る */
    home(els) { els.filter(Boolean).slice(0, 12).forEach((e, i) => go(e, [{ transform: 'translateX(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: i * 40, fill: 'backwards', easing: 'cubic-bezier(.2,1.1,.4,1)' })); },
    /** 整理の札を左右に払う（254）。acts は [左のボタン, 右のボタン]。
     *  幅の35%を超えて離したときだけ決まる（速さでは決めない）。28%まで戻すと、また解ける。 */
    busy: () => dragging,
    swipe(root, acts) {
      let el = null, id = 0, x0 = 0, y0 = 0, dx = 0, base = 0, arm = 0, eat = false, side = [], wash = null, tag = null;
      const paint = () => {
        const w = el.offsetWidth, d = Math.sign(dx), p = Math.min(Math.abs(dx) / (w * .35), 1), b = side[d > 0 ? 1 : 0], was = arm;
        arm = b && (Math.abs(dx) > w * .35 || (arm === d && Math.abs(dx) > w * .28)) ? d : 0;
        el.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; el.parentNode.style.setProperty('--p', b ? p : 0);
        wash.className = tag.className = d > 0 ? 'r' : 'l'; wash.classList.add('wash'); tag.classList.add('stamp'); wash.style.opacity = b ? p * .3 : 0;
        const t = b ? b.textContent : ''; if (tag.textContent !== t) tag.textContent = t; tag.style.opacity = b ? Math.min(p * 1.1, 1) : 0; tag.classList.toggle('hit', !!arm); if (arm && arm !== was) buzz(14);
      };
      const clean = (c) => { c.style.transform = ''; c.parentNode?.style.removeProperty('--p'); c.querySelectorAll('.wash,.stamp').forEach((x) => x.remove()); };
      const drop = (c) => { const from = c.style.transform; clean(c); go(c, [{ transform: from }, { transform: 'none' }], { duration: 360, easing: SPRING }); };
      root.addEventListener('pointerdown', (e) => {
        eat = false; const c = e.target.closest('.one'); if (!c || !e.isPrimary || dragging) return;
        el = c; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = base = arm = 0;
      });
      root.addEventListener('pointermove', (e) => {
        if (!el || e.pointerId !== id) return; const m = e.clientX - x0;
        if (!dragging) {
          if (Math.abs(e.clientY - y0) > 10 && Math.abs(e.clientY - y0) > Math.abs(m)) { el = null; return; }
          if (Math.abs(m) < 10) return;
          /* 戻っている途中でつかみ直したら、その動きを止めて、いま見えている所から続ける */
          base = new DOMMatrix(getComputedStyle(el).transform).e - m; el.getAnimations().forEach((a) => a.cancel());
          dragging = true; try { root.setPointerCapture(id); } catch { /* 台本からのときはない */ } held?.classList.remove('dn'); held = null; side = acts(el);
          wash = document.createElement('div'); tag = document.createElement('div'); el.append(wash, tag);
        }
        dx = base + m; paint();
      });
      /* 払いはじめたら、縦の動きがまじっても、画面の送りに指を取られないようにする */
      root.addEventListener('touchmove', (e) => { if (dragging && e.cancelable) e.preventDefault(); }, { passive: false });
      const end = (e) => {
        if (!el || e.pointerId !== id) return; const c = el, b = side[arm > 0 ? 1 : 0]; el = null; if (!dragging) return;
        dragging = false; eat = true; setTimeout(() => { eat = false; }, 60);
        if (e.type === 'pointerup' && arm && b && !b.disabled) { b.click(); if (c.isConnected) drop(c); } else drop(c);
      };
      root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
      root.addEventListener('click', (e) => { if (eat && e.isTrusted) { e.stopPropagation(); e.preventDefault(); } }, true);
    },
    /** 今日タブで横スライドすると「今日」⇔「これから」を切り替える。端・丸・シート・縦スクロールとはぶつからない。 */
    span(root, cur, swap) {
      let st = null, eat = false;
      root.addEventListener('pointerdown', (e) => {
        eat = false; const now = cur(); if (!now || !e.isPrimary || dragging) return;
        const r = root.getBoundingClientRect();
        if (e.clientX - r.left < 24 || r.right - e.clientX < 24 || e.target.closest('.chk,.sw,.countdowns,.top,.row[data-id]:not(.p):not(.pick):not(.on)')) return;
        st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, now, on: false, els: [] };
      });
      root.addEventListener('pointermove', (e) => {
        if (!st || e.pointerId !== st.id) return;
        const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
        if (!st.on) {
          if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx) * .8) { st = null; return; }
          if (Math.abs(dx) <= 14 || Math.abs(dx) <= Math.abs(dy) * 1.6) return;
          st.on = dragging = true; held?.classList.remove('dn'); held = null;
          try { root.setPointerCapture(st.id); } catch { /* 台本からのときはない */ }
          const ch = [...root.children], k = ch.findIndex((x) => x.classList.contains('sw'));
          st.els = k >= 0 ? ch.slice(k + 1) : [];
        }
        st.dx = dx;
        const good = (st.now === '今日' && dx < 0) || (st.now === 'これから' && dx > 0);
        const shift = Math.sign(dx) * Math.min(Math.abs(dx) * (good ? .45 : .15), good ? 72 : 24);
        st.els.forEach((x) => { x.style.transform = `translateX(${shift}px)`; });
      });
      root.addEventListener('touchmove', (e) => { if (st?.on && e.cancelable) e.preventDefault(); }, { passive: false });
      const end = (e) => {
        if (!st || e.pointerId !== st.id) return;
        const s = st; st = null; if (!s.on) return;
        dragging = false; eat = true; setTimeout(() => { eat = false; }, 80);
        const ok = e.type === 'pointerup' && ((s.now === '今日' && s.dx < -54) || (s.now === 'これから' && s.dx > 54));
        if (ok) { s.els.forEach((x) => { x.style.transform = ''; }); swap(s.now === '今日' ? 'これから' : '今日'); }
        else s.els.forEach((x) => { const f = x.style.transform; x.style.transform = ''; go(x, [{ transform: f }, { transform: 'none' }], { duration: 280, easing: SPRING }); });
      };
      root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
      root.addEventListener('click', (e) => { if (eat) { e.stopPropagation(); e.preventDefault(); } }, true);
    },
    /** 画面の切りかえ */
    page(el, dir) { go(el, [{ transform: `translateX(${dir * 22}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: OUT }); },
    /** 数字が、前の数から今の数へ流れる */
    roll(el, a, b, say) { if (calm()) return; const t0 = performance.now(), f = (t) => { const p = Math.min((t - t0) / 520, 1); el.textContent = say(Math.round(a + (b - a) * (1 - (1 - p) ** 3))); if (p < 1 && el.isConnected) requestAnimationFrame(f); }; f(t0); go(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: .5 }, { transform: 'scale(1)' }], { duration: 520 }); },
    /** 送ると、矢印が上へ飛び、下から次が来る */
    sent(el) { go(el, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-26px)', opacity: 0, offset: .42 }, { transform: 'translateY(26px)', opacity: 0, offset: .43 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: OUT }); },
    /** 戻ってきた行を、しばらく光らせる */
    glow(els) { els.filter(Boolean).slice(0, 12).forEach((e) => go(e, [{ backgroundColor: 'var(--tint)' }, { backgroundColor: 'var(--tint)', offset: .6 }, { backgroundColor: 'transparent' }], { duration: 2200 })); },
    /** 払いきらなかったカレンダーが、元の場所へ戻る */
    settle(el) { const from = el.style.transform; el.style.transform = el.style.opacity = ''; go(el, [{ transform: from }, { transform: 'none' }], { duration: 300, easing: SPRING }); },
    /** 開いたタブの絵が、小さくはねる */
    hop(el) { go(el, [{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.08)', offset: .4 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); },
    pop(el) { go(el, [{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 380, easing: SPRING }); },
    rise(el) { go(el, [{ transform: 'translateY(24px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: SPRING }); },
    shake(el) { buzz(30); go(el, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 }); },
    /** 棒が前の長さからのびる */
    bar(el, from) { go(el, [{ width: from }, { width: el.style.width }], { duration: 700, easing: 'cubic-bezier(.3,1.4,.5,1)' }); if (parseFloat(from) < parseFloat(el.style.width)) go(el.parentNode, [{ transform: 'none' }, { transform: 'scaleY(1.35)', offset: .3 }, { transform: 'none' }], { duration: 420 }); },
    /** 長押し（約0.5秒）。沈みこんでから発火し、指が動いたら取り消し、発火直後のタップやメニューを抑える。 */
    longPress(root, selector, onHold, ms = 500) {
      let st = null, timer = 0, eat = false, eatT = 0;
      const cancel = () => { clearTimeout(timer); timer = 0; st?.el?.classList?.remove?.('holding'); st = null; };
      root.addEventListener('pointerdown', (e) => {
        eat = false; clearTimeout(eatT);
        if (!e.isPrimary || dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (e.target.closest?.('.chk,input,textarea')) return;
        const el = e.target.closest?.(selector);
        if (!el || !el.dataset?.id) return;
        cancel();
        el.classList?.add?.('holding');
        st = { el, id: el.dataset.id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, fired: false };
        timer = setTimeout(() => {
          const cur = st; timer = 0;
          if (!cur || dragging) { cur?.el?.classList?.remove?.('holding'); st = null; return; }
          cur.el.classList?.remove?.('holding');
          cur.fired = true; eat = true; clearTimeout(eatT);
          held?.classList.remove('dn'); held = null;
          buzz(14);
          onHold(cur.id, cur.el);
        }, ms);
      });
      root.addEventListener('pointermove', (e) => {
        if (!st || e.pointerId !== st.pid || st.fired) return;
        if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 10) cancel();
      });
      root.addEventListener('scroll', () => { if (st && !st.fired) cancel(); }, true);
      const end = (e) => {
        if (!st || e.pointerId !== st.pid) return;
        const fired = st.fired; cancel();
        if (fired) { clearTimeout(eatT); eatT = setTimeout(() => { eat = false; }, 160); }
      };
      document.addEventListener('pointerup', end, true);
      document.addEventListener('pointercancel', end, true);
      root.addEventListener('click', (e) => { if (eat) { eat = false; clearTimeout(eatT); e.stopPropagation(); e.preventDefault(); } }, true);
      root.addEventListener('contextmenu', (e) => { if (e.target.closest?.(selector)) e.preventDefault(); });
    },
    /** 行を左右に払う（右=完了・左=アーカイブ/メモに戻す/削除）。確定距離は左右同じ。消えた後は残りの行がなめらかに詰まる。 */
    rowSwipe(root, opts) {
      let st = null, eat = false;
      const cleanup = (s) => {
        s.parts.forEach((p) => { p.style.transform = ''; });
        s.bg?.remove?.();
        s.row.classList?.remove?.('swiping', 'sw-out');
      };
      const settleBack = (s) => {
        const froms = s.parts.map((p) => p.style.transform);
        s.parts.forEach((p) => { p.style.transform = ''; });
        const anims = s.parts.map((p, i) => go(p, [{ transform: froms[i] || 'none' }, { transform: 'none' }], { duration: 280, easing: SPRING })).filter(Boolean);
        const done = () => { s.bg?.remove?.(); s.row.classList?.remove?.('swiping'); };
        if (anims.length) Promise.all(anims.map((a) => a.finished)).then(done, done); else done();
      };
      const collapseAndRun = (s, dir, mode) => {
        // 完了は丸と同じく即座に反映し、描き直した行で印を見せる。
        if (dir > 0) { cleanup(s); opts.onDone(s.id, s.dx); return; }
        if ((mode === 'archive' || mode === 'unarchive') && opts.onArchive) {
          cleanup(s); opts.onArchive(s.id); return;
        }
        const act = () => opts.onDel(s.id);
        s.row.classList?.remove?.('swiping'); s.row.classList?.add?.('sw-out');
        const box = s.row.closest?.('.memo-card,.task-card') || s.row;
        const h = box.offsetHeight || s.row.offsetHeight || 56, w = s.row.offsetWidth || 340;
        if (calm() || typeof box.animate !== 'function') { cleanup(s); act(); return; }
        let ran = false; const finish = () => { if (ran) return; ran = true; act(); };
        s.parts.forEach((p) => { const f = p.style.transform || 'none'; go(p, [{ transform: f }, { transform: `translateX(${dir * (w + 24)}px)` }], { duration: 180, easing: OUT, fill: 'forwards' }); });
        const a = box.animate([{ height: h + 'px', minHeight: h + 'px', opacity: 1 }, { height: '0px', minHeight: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }], { duration: 220, delay: 60, easing: OUT, fill: 'forwards' });
        a.finished.then(finish, finish);
      };
      root.addEventListener('pointerdown', (e) => {
        eat = false;
        if (!e.isPrimary || dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (e.target.closest?.('.chk,input,textarea')) return;
        const row = e.target.closest?.('.row[data-id]:not(.p):not(.pick):not(.on)');
        if (!row || !row.dataset?.id || (opts.canRow && !opts.canRow(row))) return;
        st = { row, id: row.dataset.id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastT: performance.now(), vx: 0, hasV: false, dx: 0, arm: 0, can: false, dir: 0, mode: '', on: false, bg: null, parts: [] };
      });
      root.addEventListener('pointermove', (e) => {
        if (!st || e.pointerId !== st.pid) return;
        const dx0 = e.clientX - st.x0, dy0 = e.clientY - st.y0;
        if (!st.on) {
          if (Math.abs(dy0) > 10 && Math.abs(dy0) > Math.abs(dx0)) { st = null; return; }
          if (Math.abs(dx0) < 18 || Math.abs(dx0) < Math.abs(dy0) * 1.8) return;
          st.on = dragging = true;
          held?.classList.remove('dn'); held = null;
          st.row.classList?.remove?.('holding');
          try { root.setPointerCapture(st.pid); } catch { /* 台本からのときはない */ }
          st.row.classList?.add?.('swiping');
          st.parts = [...(st.row.children || [])].filter((c) => !c.classList?.contains?.('sw-bg'));
          st.bg = document.createElement('div');
          st.bg.className = 'sw-bg';
          st.bg.setAttribute('aria-hidden', 'true');
          st.row.prepend ? st.row.prepend(st.bg) : st.row.insertBefore?.(st.bg, st.row.firstChild || null);
        }
        const now = performance.now(), dt = now - st.lastT;
        if (dt > 0) {
          const instV = (e.clientX - st.lastX) / dt;
          st.vx = st.hasV && st.vx * instV > 0 ? st.vx * .4 + instV * .6 : instV;
          st.hasV = true; st.lastX = e.clientX; st.lastT = now;
        }
        const w = st.row.offsetWidth || 340, th = Math.max(130, w * .42), lo = Math.max(110, w * .36);
        const d = dx0 > 0 ? 1 : dx0 < 0 ? -1 : 0;
        const mode = d < 0 ? (opts.leftMode ? opts.leftMode(st.id, st.row) : (!opts.canDel || opts.canDel(st.id) ? 'del' : '')) : '';
        const can = d > 0 || (d < 0 && !!mode);
        const dx = can ? dx0 : dx0 / 4, was = st.arm;
        st.dx = dx; st.can = can;
        st.arm = can && (Math.abs(dx) >= th || (st.arm === d && Math.abs(dx) >= lo)) ? d : 0;
        st.parts.forEach((p) => { p.style.transform = `translateX(${dx}px)`; });
        if (!can || !d) {
          if (st.dir !== 0 || st.mode) { st.dir = 0; st.mode = ''; st.bg.className = 'sw-bg'; st.bg.innerHTML = ''; }
        } else {
          const nextMode = d > 0 ? 'ok' : mode;
          if (d !== st.dir || nextMode !== st.mode) {
            st.dir = d; st.mode = nextMode;
            const cls = nextMode === 'ok' ? 'sw-ok' : nextMode === 'archive' ? 'sw-arch' : nextMode === 'unarchive' ? 'sw-unarch' : 'sw-del';
            const ico = nextMode === 'ok' ? '#i-ok' : nextMode === 'archive' ? '#i-arch' : nextMode === 'unarchive' ? '#i-undo' : '#i-del';
            st.bg.className = 'sw-bg ' + cls;
            st.bg.innerHTML = `<svg class="i"><use href="${ico}"/></svg>`;
          }
          if (d > 0) st.bg.style.setProperty('--pull', Math.min(dx / th, 1));
          st.bg.classList.toggle('hit', !!st.arm);
        }
        if (st.arm && st.arm !== was) buzz(st.arm > 0 ? 18 : 14);
      });
      root.addEventListener('touchmove', (e) => { if (st?.on && e.cancelable) e.preventDefault(); }, { passive: false });
      const end = (e) => {
        if (!st || e.pointerId !== st.pid) return;
        const s = st; st = null; if (!s.on) return;
        dragging = false; eat = true; setTimeout(() => { eat = false; }, 80);
        const now = performance.now(), dt = now - s.lastT;
        if (e.type === 'pointerup' && e.clientX != null && dt > 0 && dt <= 80 && e.clientX !== s.lastX) {
          const instV = (e.clientX - s.lastX) / dt;
          s.vx = s.hasV && s.vx * instV > 0 ? s.vx * .4 + instV * .6 : instV;
          s.hasV = true; s.lastX = e.clientX; s.lastT = now;
        }
        const fresh = s.hasV && (now - s.lastT) <= 80, vx = fresh ? s.vx : 0;
        const d = s.dx > 0 ? 1 : s.dx < 0 ? -1 : 0;
        const revFast = d !== 0 && (vx * d) <= -0.5;
        const flick = s.can && d !== 0 && Math.abs(s.dx) >= 110 && (vx * d) >= 1.1;
        const fireDir = e.type === 'pointerup' && !revFast ? (s.arm || (flick ? d : 0)) : 0;
        if (fireDir) {
          if (!s.arm) { s.bg?.classList?.add?.('hit'); buzz(fireDir > 0 ? 18 : 14); }
          collapseAndRun(s, fireDir, s.mode);
        } else settleBack(s);
      };
      root.addEventListener('pointerup', end);
      root.addEventListener('pointercancel', end);
      root.addEventListener('click', (e) => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
    },
    /** リスト1つだけの画面から右へ払って一覧へ戻る */
    listBack(root, canBack, goBack) {
      let st = null, eat = false;
      root.addEventListener('pointerdown', (e) => {
        eat = false; if (!canBack() || !e.isPrimary || dragging || e.target.closest('.chk,.top,.row[data-id]:not(.p):not(.pick):not(.on)')) return;
        st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, on: false, els: [] };
      });
      root.addEventListener('pointermove', (e) => {
        if (!st || e.pointerId !== st.id) return;
        const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
        if (!st.on) {
          if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx) * .8) { st = null; return; }
          if (dx <= 14 || dx <= Math.abs(dy) * 1.4) return;
          st.on = dragging = true; held?.classList.remove('dn'); held = null;
          try { root.setPointerCapture(st.id); } catch { /* 台本からのときはない */ }
          st.els = [...root.children];
        }
        st.dx = Math.max(0, dx);
        const shift = Math.min(st.dx * .5, 90);
        st.els.forEach((x) => { x.style.transform = `translateX(${shift}px)`; });
      });
      root.addEventListener('touchmove', (e) => { if (st?.on && e.cancelable) e.preventDefault(); }, { passive: false });
      const end = (e) => {
        if (!st || e.pointerId !== st.id) return;
        const s = st; st = null; if (!s.on) return;
        dragging = false; eat = true; setTimeout(() => { eat = false; }, 80);
        if (e.type === 'pointerup' && s.dx > 54) { s.els.forEach((x) => { x.style.transform = ''; }); goBack(); }
        else s.els.forEach((x) => { const f = x.style.transform; x.style.transform = ''; go(x, [{ transform: f }, { transform: 'none' }], { duration: 280, easing: SPRING }); });
      };
      root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
      root.addEventListener('click', (e) => { if (eat) { e.stopPropagation(); e.preventDefault(); } }, true);
    },
    /** シート全体の下スワイプ閉じ（タッチ＋マウス共通・中身が一番上の時だけ閉じる） */
    sheetDrag(el, opts) {
      let st = null, noClick = false, ncT = 0;
      const start = (x, y, target, mode, pid = null) => {
        if (opts.canStart && !opts.canStart(target)) return;
        const scrollEl = opts.getScrollEl ? opts.getScrollEl(target) : null;
        st = { mode, pid, x0: x, y0: y, anchorY: y, lastY: y, lastT: performance.now(), vy: 0, dy: 0, on: false, axis: '', scrollEl };
      };
      const move = (x, y, e) => {
        if (!st) return;
        if (opts.canMove && !opts.canMove()) { if (st.on) { el.classList.remove('dragging'); el.style.transform = ''; } st = null; return; }
        const dx = x - st.x0, dyTot = y - st.y0;
        if (st.axis === 'x') return;
        if (!st.on) {
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dyTot) * 1.1) { st.axis = 'x'; return; }
          const sc = st.scrollEl;
          if (sc && sc.scrollTop > 1) { st.anchorY = y; st.lastY = y; st.lastT = performance.now(); return; }
          const dyFromTop = y - st.anchorY;
          if (dyFromTop < -6) { st.anchorY = y; return; }
          if (dyFromTop < 10 || dyFromTop <= Math.abs(dx)) return;
          st.on = true; st.anchorY = y; st.lastY = y; st.lastT = performance.now();
          el.classList.add('dragging'); held?.classList.remove('dn'); held = null;
          opts.onStartDrag?.();
        }
        if (e && e.cancelable) e.preventDefault();
        const now = performance.now(), dt = Math.max(1, now - st.lastT), instV = (y - st.lastY) / dt;
        st.vy = st.vy * .4 + instV * .6; st.lastY = y; st.lastT = now; st.dy = Math.max(0, y - st.anchorY);
        el.style.transform = `translateY(${st.dy}px)`;
      };
      const end = (cancelled) => {
        if (!st) return;
        const d = st; st = null; if (!d.on) return;
        el.classList.remove('dragging');
        noClick = true; clearTimeout(ncT); ncT = setTimeout(() => { noClick = false; }, 160);
        opts.onDragged?.();
        const closeDist = Math.max(60, (el.offsetHeight || 300) * .3);
        if (!cancelled && (d.dy >= closeDist || (d.dy >= 24 && d.vy >= .55))) opts.onClose(d.dy);
        else { const from = el.style.transform; el.style.transform = ''; go(el, [{ transform: from }, { transform: 'none' }], { duration: 280, easing: OUT }); }
      };
      el.addEventListener('click', (e) => { if (noClick) { noClick = false; clearTimeout(ncT); e.stopPropagation(); e.preventDefault(); } }, true);
      el.addEventListener('touchstart', (e) => { if (e.touches.length !== 1) return end(true); const t = e.touches[0]; start(t.clientX, t.clientY, e.target, 'touch'); }, { passive: true });
      el.addEventListener('touchmove', (e) => { if (!st || st.mode !== 'touch') return; if (e.touches.length !== 1) return end(true); const t = e.touches[0]; move(t.clientX, t.clientY, e); }, { passive: false });
      el.addEventListener('touchend', () => { if (st?.mode === 'touch') end(false); }, { passive: true });
      el.addEventListener('touchcancel', () => { if (st?.mode === 'touch') end(true); }, { passive: true });
      el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || !e.isPrimary) return; start(e.clientX, e.clientY, e.target, 'mouse', e.pointerId); });
      document.addEventListener('pointermove', (e) => { if (st?.mode === 'mouse' && e.pointerId === st.pid) move(e.clientX, e.clientY, null); });
      document.addEventListener('pointerup', (e) => { if (st?.mode === 'mouse' && e.pointerId === st.pid) end(false); });
      document.addEventListener('pointercancel', (e) => { if (st?.mode === 'mouse' && e.pointerId === st.pid) end(true); });
    },
    /** 下から出る画面を下に払うと閉じる（いちばん上にいる時だけ） */
    drag(sheet, close) {
      this.sheetDrag(sheet, {
        canStart: (target) => {
          const ph = document.querySelector('#phone');
          if (ph?.classList.contains('kb') || sheet.closest('#shade.top-menu')) return false;
          if (target.closest('input:not(.hx>input),textarea,.dg,.ms,.chips,.who-chips')) return false;
          return true;
        },
        getScrollEl: (target) => {
          const got = target.closest('#got');
          if (got && got.scrollHeight > got.clientHeight + 1) return got;
          return sheet.scrollHeight > sheet.clientHeight + 1 ? sheet : null;
        },
        onClose: () => close()
      });
    }
  };
})();
