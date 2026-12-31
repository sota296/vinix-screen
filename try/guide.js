/*
 * 使い方のページ（SPEC-008）。文は公開の置き場所に書かず、入口からもらって覚えておく（元は guide-text.js の1か所）。
 */
window.Guide = (() => {
  let at = '', busy = false, fail = false;
  const E = (s) => View.E(s), book = () => Net.read('guide', null);
  /** 開くたびに新しい文をもらう。もらうまでは、前に覚えたものを出しておく */
  const load = async (redraw) => {
    if (busy) return; busy = true; fail = false;
    const old = JSON.stringify(book());
    try { const r = await Net.ask({ op: 'guide' }); if (r.guide) Net.write('guide', r.guide); } catch { fail = true; }
    busy = false; if (fail ? !book() : JSON.stringify(book()) !== old) redraw();
  };
  const lines = (l) => `<ul>${l.map((t) => { const m = /^([^：]{1,16})：(.+)$/.exec(t); return `<li${m && m[1].length < 4 ? ' class="in"' : ''}>${m ? `<b>${E(m[1])}</b><span>${E(m[2])}</span>` : `<span>${E(t)}</span>`}</li>`; }).join('')}</ul>`;
  const view = () => {
    const b = book(), x = b?.topics.find((t) => t.k === at);
    if (!b) return ['使い方', `<p class="meta">${fail ? 'つながらなくて、読めなかったモ〜〜' : '読んでいるモ〜〜'}</p>`];
    if (!x) return ['使い方', `<div class="gd">${b.groups.map(([g, t]) => `<span class="lab">${E(t)}</span><div class="g2">${b.topics.filter((y) => y.g === g).map((y) => `<button class="btn" data-a="guide" data-v="${E(y.k)}">${E(y.t)}</button>`).join('')}</div>`).join('')}</div>`];
    return [x.t, `<div class="gd"><p>${E(x.s)}</p><div class="card eg"><span class="lab">例</span><b>${E(x.ex[0])}</b><p>→ ${E(x.ex[1])}</p></div>${x.m.map(([h, l]) => `<h3>${E(h)}</h3>${lines(l)}`).join('')}<button class="btn" data-a="guide" data-v="">ほかの使い方</button></div>`];
  };
  return { view, load, go: (k) => { at = k || ''; } };
})();
