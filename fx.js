/* 手ざわり（SPEC-006 の4章）。押した感じ、完了の「ポン」、全部終わったときの紙吹雪。中身には触れない。 */
window.Fx = (() => {
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const SPRING = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.2,.8,.2,1)';
  const go = (el, frames, opt) => (el && !calm() ? el.animate(frames, opt) : null);
  const layer = () => document.querySelector('#phone');
  const buzz = (n) => { try { navigator.vibrate?.(n); } catch { /* iPhone にはない。丸いボタンは本物のスイッチなので、iPhone でもふるえる */ } };

  /* 押しているあいだ沈む。すばやく離しても、少しだけ沈んで見えるようにする。 */
  let held = null, at = 0;
  const up = () => { const b = held; held = null; if (b) setTimeout(() => b.classList.remove('dn'), Math.max(0, 110 - (performance.now() - at))); };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-a],summary');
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
  let run = 0, last = 0;

  return {
    buzz,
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
      go(c.querySelector('svg'), [{ strokeDasharray: 24, strokeDashoffset: 24 }, { strokeDasharray: 24, strokeDashoffset: 0 }], { duration: 260, delay: 60, fill: 'backwards', easing: 'ease-out' });
      spray(...spot(c), Math.min(6 + n * 2, 18), Math.min(26 + n * 6, 64), n > 2 ? ['#c04bff', '#ff5fa8', '#ffc83d', '#58b7ff'] : ['var(--go)', '#ffc83d'], 520);
    },
    /** 今日の分が全部終わった */
    party() { const b = layer(); buzz([15, 60, 25]); spray(b.clientWidth / 2, b.clientHeight * .3, 44, 170, ['#ffc83d', '#4fd08a', '#ff7a70', '#58b7ff', '#b58cff'], 1500, 420); },
    /** 1件ずつの札が飛んでいき、次の札が出る。draw の前に呼び、返ってきたものを後で呼ぶ。 */
    card(to) {
      const el = document.querySelector('.one:not(.ghost)'); if (!el || calm()) return () => {};
      const r = el.getBoundingClientRect(), b = layer().getBoundingClientRect(), g = el.cloneNode(true);
      return () => {
        g.inert = true; g.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
        g.className = 'card one ghost'; g.style.cssText = `left:${r.left - b.left}px;top:${r.top - b.top}px;width:${r.width}px;height:${r.height}px`; layer().append(g);
        const t = { left: 'translate(-115%,10px) rotate(-7deg)', right: 'translate(115%,10px) rotate(7deg)', down: 'translateY(60px) scale(.8)' }[to];
        g.animate([{ transform: 'none', opacity: 1 }, { transform: t, opacity: to === 'down' ? 0 : 1 }], { duration: 300, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }).finished.then(() => g.remove(), () => g.remove());
        go(document.querySelector('.one:not(.ghost)'), [{ transform: 'scale(.94)', opacity: .5 }, { transform: 'scale(1)', opacity: 1 }], { duration: 340, easing: SPRING });
      };
    },
    /** 札がポンと出て、印が書かれる（motion-prompt 061） */
    chip(el) { go(el, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: SPRING }); go(el?.querySelector('svg'), [{ strokeDasharray: 24, strokeDashoffset: 24 }, { strokeDasharray: 24, strokeDashoffset: 0 }], { duration: 260, delay: 120, fill: 'backwards', easing: 'ease-out' }); },
    /** 欄が下へ開く（052） */
    open(el) { go(el, [{ height: 0, opacity: 0, marginTop: 0 }, { height: el.offsetHeight + 'px', opacity: 1 }], { duration: 260, easing: OUT }); },
    /** 入れたものが、行き先のタブへ飛んでいき、着くとタブがはずむ（161） */
    fly(text, to) {
      if (!to || calm()) return;
      const b = layer(), [x, y] = spot(to), p = document.createElement('div'), x0 = b.clientWidth / 2, y0 = b.clientHeight * .6, at = (l, t, k) => `translate(${l}px,${t}px) translate(-50%,-50%) scale(${k})`;
      p.className = 'fly'; p.textContent = text; b.append(p);
      const end = () => { p.remove(); go(to.querySelector('svg'), [{ transform: 'scale(.7)' }, { transform: 'scale(1.3)', offset: .45 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); };
      p.animate([{ transform: at(x0, y0 + 30, .8), opacity: 0 }, { transform: at(x0, y0, 1), opacity: 1, offset: .3, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: at(x, y, .15), opacity: .9 }], { duration: 620, easing: OUT }).finished.then(end, end);
    },
    /** 画面の切りかえ */
    page(el, dir) { go(el, [{ transform: `translateX(${dir * 22}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: OUT }); },
    pop(el) { go(el, [{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 380, easing: SPRING }); },
    rise(el) { go(el, [{ transform: 'translateY(24px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: SPRING }); },
    shake(el) { buzz(30); go(el, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 }); },
    /** 棒が前の長さからのびる */
    bar(el, from) { go(el, [{ width: from }, { width: el.style.width }], { duration: 700, easing: 'cubic-bezier(.3,1.4,.5,1)' }); if (parseFloat(from) < parseFloat(el.style.width)) go(el.parentNode, [{ transform: 'none' }, { transform: 'scaleY(1.35)', offset: .3 }, { transform: 'none' }], { duration: 420 }); },
    /** 下から出る画面を、上のところをつかんで下へ引くと閉じる */
    drag(sheet, close) {
      let y0 = null, dy = 0, t0 = 0;
      sheet.addEventListener('pointerdown', (e) => { if (!e.target.closest('header') || e.target.closest('button')) return; y0 = e.clientY; dy = 0; t0 = performance.now(); sheet.setPointerCapture(e.pointerId); });
      sheet.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = e.clientY - y0; sheet.style.transform = `translateY(${dy > 0 ? dy : dy / 6}px)`; });
      const end = () => {
        if (y0 === null) return; y0 = null;
        if (dy > 120 || (dy > 24 && dy / (performance.now() - t0) > .5)) return close();
        const from = sheet.style.transform; sheet.style.transform = ''; go(sheet, [{ transform: from }, { transform: 'none' }], { duration: 300, easing: OUT });
      };
      sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
    }
  };
})();
