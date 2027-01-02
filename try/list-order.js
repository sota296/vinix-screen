/* 一覧だけの並び。新規作成中に動かしたリストは、同期後も同じ位置に置く。 */
window.ListOrder = (() => {
  function sorted(lists) {
    const saved = Net.read('listOrder', []);
    if (!Array.isArray(saved) || !saved.length) return lists;
    const rank = new Map(saved.filter(i => typeof i === 'string').map((i, n) => [Net.listId(i), n]));
    const pos = l => rank.get(Net.listId(l.i)) ?? saved.length;
    return lists.slice().sort((a, b) => pos(a) - pos(b));
  }

  function bind(root, enabled, draw) {
    let drag, timer, frame, suppress = false;
    const bounds = () => {
      const r = root.getBoundingClientRect(), bar = document.querySelector('#memo-find:not([hidden])');
      return { top: r.top, bottom: Math.min(r.bottom, bar?.getBoundingClientRect().top ?? r.bottom) };
    };
    function finish(drop = false) {
      const d = drag;
      if (!d) return;
      drag = null;
      clearTimeout(timer);
      if (!d.cards) return;
      cancelAnimationFrame(frame);
      d.card.classList.remove('moving');
      d.cards.forEach(c => { c.style.translate = ''; });
      if (!drop || d.to === d.from || !d.card.isConnected || !enabled()) return;
      const ids = d.cards.map(c => Net.listId(c.querySelector('.ls-toggle').dataset.v));
      ids.splice(d.to, 0, ...ids.splice(d.from, 1));
      if (Net.write('listOrder', ids)) draw();
    }
    const cancel = () => finish(false);
    function preview(d) {
      const dy = d.y - d.startY + root.scrollTop - d.scroll;
      const center = d.centers[d.from] + dy;
      let to = d.from;
      while (to > 0 && center <= (d.centers[to] + d.centers[to - 1]) / 2) to--;
      while (to < d.cards.length - 1 && center > (d.centers[to] + d.centers[to + 1]) / 2) to++;
      d.card.style.translate = '0 ' + dy + 'px';
      if (to === d.to) return;
      d.to = to;
      d.cards.forEach((c, i) => {
        if (i === d.from) return;
        const shift = i < d.from && i >= to ? d.step : i > d.from && i <= to ? -d.step : 0;
        c.style.translate = shift ? '0 ' + shift + 'px' : '';
      });
    }
    function scrollEdge() {
      const d = drag;
      if (!d?.cards || !d.card.isConnected || !enabled()) return cancel();
      const { top, bottom } = bounds();
      const speed = d.y < top + 44 ? -8 : d.y > bottom - 44 ? 8 : 0;
      if (!speed || d.y < top || d.y > bottom) return;
      const before = root.scrollTop;
      root.scrollTop += speed;
      if (root.scrollTop === before) return;
      preview(d);
      frame = requestAnimationFrame(scrollEdge);
    }
    function lift() {
      const d = drag;
      if (!d || !enabled() || !d.card.isConnected) return cancel();
      const cards = [...d.group.children], from = cards.indexOf(d.card);
      const centers = cards.map(c => {
        const r = c.querySelector('.ls-hd').getBoundingClientRect();
        return r.top + r.height / 2;
      });
      const step = d.card.getBoundingClientRect().height + parseFloat(getComputedStyle(d.group).rowGap);
      Object.assign(d, { cards, centers, from, to: from, step, scroll: root.scrollTop });
      d.card.classList.add('moving');
      d.card.querySelector('.dn')?.classList.remove('dn');
      Fx.buzz(14);
      try { d.target.setPointerCapture(d.pid); } catch { /* 指が離れた */ cancel(); }
    }
    document.addEventListener('pointerdown', e => {
      if (drag) return cancel();
      suppress = false;
      const head = e.target.closest?.('.list-groups .ls-hd');
      if (!head || !root.contains(head) || !e.isPrimary || e.button !== 0 || !enabled()) return;
      const card = head.parentElement, group = card.parentElement;
      if (group.children.length < 2) return;
      drag = { card, group, target: e.target, pid: e.pointerId, x: e.clientX, startY: e.clientY, y: e.clientY };
      timer = setTimeout(lift, 150);
    }, true);
    root.addEventListener('scroll', () => { if (!drag?.cards) cancel(); });
    function move(d, point) {
      const distance = Math.hypot(point.clientX - d.x, point.clientY - d.startY);
      if (!d.cards) {
        if (distance > 10) cancel();
        return;
      }
      if (!suppress && distance < 4) return;
      suppress = true;
      d.y = point.clientY;
      preview(d);
      cancelAnimationFrame(frame);
      if (Math.abs(d.y - d.startY) > 10) frame = requestAnimationFrame(scrollEdge);
    }
    root.addEventListener('touchmove', e => {
      if (!drag) return;
      if (e.touches.length !== 1 || !e.cancelable) return cancel();
      if (drag.cards) e.preventDefault();
      move(drag, e.touches[0]);
    }, { passive: false });
    document.addEventListener('pointermove', e => {
      if (drag?.pid === e.pointerId) move(drag, e);
    }, true);
    document.addEventListener('pointerup', e => {
      const d = drag;
      if (!d || d.pid !== e.pointerId) return;
      if (!d.cards) return cancel();
      // 最後に見えていた移動先と違う位置で離れた場合は確定しない。
      const shown = d.to;
      d.y = e.clientY;
      preview(d);
      const r = d.group.getBoundingClientRect(), b = bounds();
      finish(shown === d.to && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= Math.max(b.top, r.top) && e.clientY <= Math.min(b.bottom, r.bottom));
    }, true);
    for (const name of ['pointercancel', 'lostpointercapture']) {
      document.addEventListener(name, e => { if (drag?.pid === e.pointerId) cancel(); }, true);
    }
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', cancel);
    root.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
    root.addEventListener('click', e => {
      if (suppress && e.detail) { suppress = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  return { sorted, bind };
})();
