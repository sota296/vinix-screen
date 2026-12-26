/* 1枚画面の見た目（SPEC-006）。中身 M を受け取って HTML を返すだけで、何も変えない。 */
window.View = (() => {
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const pad = (n) => String(n).padStart(2, '0');
  /* 日付は、どこにいても日本の日付で数える */
  const jst = (ms) => new Date(ms + 324e5), iso = (d) => d.toISOString().slice(0, 10);
  const dayOf = (ms) => iso(jst(ms)), hm = (ms) => { const d = jst(ms); return d.getUTCHours() + ':' + pad(d.getUTCMinutes()); };
  const M = { span: '今日', T: dayOf(Date.now()), items: [], evs: [], lists: [], ask: false, hist: [], tab: '今日', tidy: 'Inbox', list: null, skip: [], sel: null, mode: 'one', all: false, sh: null, drafts: {}, offline: false, loading: true, at: 0, days: [], peak: 0, by: '', tells: [], ti: 0, back: [], front: null, waiting: 0, stop: '' };
  const num = (s) => Date.parse(s + 'T00:00:00Z'), diff = (s) => Math.round((num(s) - num(M.T)) / 864e5), day = (n) => iso(new Date(num(M.T) + n * 864e5));
  const md = (s) => { const d = new Date(num(s)); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'日月火水木金土'[d.getUTCDay()]})`; };
  const dn = (s) => ({ 0: '今日', 1: '明日' }[diff(s)] ?? md(s));
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`, yen = (n) => (n == null ? '金額は未定' : n.toLocaleString('ja-JP') + '円');
  /* 知らせ {i 絵, a 結果, t どれのことか, x 添えること, w どこから→どこへ}。絵が日付なら、カレンダーの形にする。文だけなら、うまくいかなかった知らせ。 */
  const pic2 = (i) => (i?.d ? `<i class="ni n-day" aria-hidden="true"><u>${+i.d.slice(5, 7)}月</u>${+i.d.slice(8, 10)}</i>` : `<i class="ni n-${i}" aria-hidden="true">${i === 'bad' ? '!' : ic(i)}</i>`);
  const note = (m, more) => {
    if (typeof m === 'string') { const k = m.indexOf('。'); m = { i: 'bad', a: k < 0 ? m : m.slice(0, k), t: k < 0 ? '' : m.slice(k + 1) }; }
    const s = [m.x && `<em>${E(m.x)}</em>`, m.t && E(m.t)].filter(Boolean).join('');
    return `${pic2(m.i)}<span class="nt"><strong>${E(m.a)}</strong>${s ? `<small>${s}</small>` : ''}${m.w ? `<span class="way">${m.w}</span>` : ''}${more ? `<small class="mo">${E(more)}</small>` : ''}</span>`;
  };
  const name = (w) => ({ my: 'タスク', inbox: 'Inbox', pay: '精算' }[w] || (M.lists.find((l) => l.i === w) || {}).n || 'リスト');
  const DIR = { 請求: 'もらう', 支払い: 'はらう' };
  const memo = () => (M.lists.find((l) => l.n === 'メモ') || {}).i;
  const find = (i) => M.items.find((x) => x.id === i) || M.evs.find((x) => x.id === i);

  /* ---- 仕分け ---- */
  const live = () => M.items.filter((x) => !x.done || x.hold), my = () => live().filter((x) => x.where === 'my');
  const late = (x) => x.late || (x.plan && x.plan < M.T ? [1 - diff(x.plan), 0] : null);
  const by = (f) => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
  const G = {
    due: () => my().filter((x) => x.due === M.T).sort(by((x) => (x.time || '99').padStart(5, '0'))),
    plan: () => my().filter((x) => x.plan === M.T && x.due !== M.T && !late(x)),
    soon: () => my().filter((x) => { const s = [x.due, x.plan].filter((v) => v && v > M.T).sort()[0]; return s && diff(s) <= 7 && x.due !== M.T && x.plan !== M.T && !late(x) && !(x.due && x.due < M.T); }).sort(by((x) => [x.due, x.plan].filter((v) => v && v > M.T).sort()[0])),
    'Inbox': () => live().filter((x) => x.where === 'inbox'),
    '日付なし': () => my().filter((x) => !x.due && !x.plan && !x.bad),
    '遅延': () => my().filter((x) => late(x) && !(x.due && x.due <= M.T)).sort((a, b) => late(b)[0] - late(a)[0]),
    '期限切れ': () => my().filter((x) => x.due && x.due < M.T && !(x.plan && (x.plan > M.T || (x.plan === M.T && !late(x))))).sort(by((x) => x.due))
  };
  const cnt = (a) => a.filter((x) => !x.done).length, TIDY = ['Inbox', '日付なし', '遅延', '期限切れ'], rest = () => TIDY.reduce((s, k) => s + cnt(G[k]()), 0);
  const sub = (x, bare) => {
    if (x.bad) return '日付が読めません';
    const a = [], l = late(x);
    if (x.due) a.push(x.due < M.T ? `<span class="red">期限 ${md(x.due)}</span>` : x.due === M.T ? (bare ? '' : `<span class="tag">${x.time || '今日'}まで</span>`) : `期限 ${dn(x.due)}${x.time ? ' ' + x.time : ''}`);
    if (x.plan && x.plan > M.T) a.push(`${dn(x.plan)}にやる`);
    if (l) a.push(x.plan < M.T ? md(x.plan) + 'の予定' : `${l[0]}日目${l[1] ? '以上' : ''}`);
    return a.filter(Boolean).join('、');
  };
  /* 丸は本物のスイッチ（見えない）。iPhone では、指で押すと本体がふるえる。 */
  const chk = (x, say) => `<span class="chk"><i>${ic('ok')}</i><input type="checkbox" switch data-a="done" data-v="${E(x.id)}"${x.done ? ' checked' : ''} aria-label="${say}"></span>`;
  /** 押すと iPhone がふるえるボタン。決まる瞬間だけに使う（タブや開く・閉じるには使わない）。 */
  const hx = (b) => `<span class="hx">${b}<input type="checkbox" switch tabindex="-1" aria-hidden="true"></span>`;
  const row = (x, s = sub(x, 1)) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.t)}を完了`)}<button class="b" data-a="sheet" data-v="task" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span>${s ? `<small>${s}</small>` : ''}</span>${x.due === M.T && !x.done ? `<span class="pill">${ic('clock')}${x.time ? x.time + 'まで' : '今日まで'}</span>` : ''}</button></li>`;
  const link = (t, n, a, v, cls = '') => `<li class="row p"><button class="b" data-a="${a}" data-v="${E(v)}"><span class="${cls}">${t}</span>${n !== '' ? `<span class="n">${n}</span>` : ''}${ic('r')}</button></li>`;
  const sec = (h, n, rows, red) => (rows ? `<section><h2${red ? ' class="red"' : ''}>${h}${n !== '' ? `<span>${n}件</span>` : ''}</h2><ul class="card">${rows}</ul></section>` : '');
  const banner = () => {
    const say = M.stop || (M.offline && `つながらないモ〜〜。${M.at ? hm(M.at) + ' の内容を出しています。' : ''}${M.waiting ? `まだ送れていない操作が${M.waiting}件あります。` : ''}`);
    return say ? `<div class="off" role="alert"><span>${say}</span><button class="plain" data-a="online">つなぎ直す</button></div>` : '';
  };
  /* VINIX の顔。大きな節目と、何もないときだけに出す（ふだんの画面では、じゃまにならないように）。 */
  /* VINIX（M6-B）。体の下が画像の下の端で切れているので、必ずカードのふちに立たせる。wave=手をふる、joy=両手をあげる、rest=ほおづえ */
  const VX = { wave: 425, joy: 404, rest: 410 };
  /* 季節の着せかえ。[名前, 始まり, 終わり, 絵の高さ]。日本の日付で自動で変わる。絵（vx-名前-ポーズ.webp）ができた季節から足す。
     決めた期間：お正月 1/1〜1/7、桜 3/25〜4/7、夏 7/20〜8/31、ハロウィン 10/25〜10/31、クリスマス 12/18〜12/25 */
  const SEASONS = [['newyear', '01-01', '01-07', VX], ['xmas', '12-18', '12-25', VX]];
  const season = () => SEASONS.find((s) => (M.season ? s[0] === M.season : M.T.slice(5) >= s[1] && M.T.slice(5) <= s[2]));
  const pic = (mood, s = season()) => `vx-${s ? s[0] + '-' : ''}${mood}.webp`;
  const vx = (mood = 'wave', s = season()) => `<img class="vx ${mood}${s ? ' ' + s[0] : ''}" src="${pic(mood, s)}" width="420" height="${(s ? s[3] : VX)[mood]}" alt="" draggable="false">`;
  setTimeout(() => { for (const k in VX) new Image().src = pic(k); }); // 出す時に、遅れて現れないように
  const none = (t, mood) => `<div class="card none${mood ? ' perch' : ''}">${mood ? vx(mood) : ''}<p>${t}</p></div>`;
  const gauge = (done, all, say) => `<div class="gauge" role="progressbar" aria-label="${say}" aria-valuemax="${all}" aria-valuenow="${done}"><b style="width:${Math.max(done / all * 100, 4)}%"></b></div>`;
  /** れんぞく記録。1日に1つでも終わらせた日を数える。今日がまだなら、きのうまでの数。 */
  const streak = () => { const on = M.days.includes(M.T); let n = 0, k = on ? 0 : -1; while (M.days.includes(day(k))) { n++; k--; } return { on, n }; };
  /* 右上：押しまちがいを戻す（どのタブからでも）と、そのほか */
  const tools = (more) => `<div class="tools">${M.hist.length || M.redo ? `<button class="x" data-a="sheet" data-v="hist" aria-label="さっきの操作を戻す">${ic('undo')}</button>` : ''}${more ? `<button class="x" data-a="sheet" data-v="more" aria-label="そのほか">${ic('dots')}</button>` : ''}</div>`;
  const top = (t, p, say, more) => `${banner()}<div class="top"><div>${p ? `<p>${p}</p>` : ''}<h1>${t}</h1>${say ? `<p class="say">${say}</p>` : ''}</div>${tools(more)}</div>`;
  const past = (x) => x.z <= Date.now();
  const er = (x) => {
    const ask = !past(x) && x.k === 'unknown', p = past(x) ? E(x.place) : ask ? '場所はどこモ〜〜？' : x.k === 'undecided' ? '場所は未定' : [E(x.place), x.go && `<b>${x.go}に出発</b>`].filter(Boolean).join('、');
    return `<li class="row${past(x) ? ' dim' : ''}"><button class="b" data-a="sheet" data-v="place" data-i="${E(x.id)}"><span class="tm">${x.s}</span><span style="flex:1">${E(x.t)}${p ? `<small${ask ? ' class="ask"' : ''}>${p}</small>` : ''}</span></button></li>`;
  };
  const fin = () => M.items.filter((x) => x.done && x.where !== 'pay');
  /** 今日の分：終わった数と、全部の数 */
  const score = () => { const left = cnt(G.due()) + cnt(G.plan()), done = fin().length; return { left, done, all: left + done }; };

  /* ---- 精算の数え方。もらう分とはらう分は、混ぜずに両方見せる ---- */
  const sum = (a, d) => { const l = a.filter((x) => x.dir === d && !x.done); return { sum: l.reduce((t, x) => t + (x.amt || 0), 0), un: l.filter((x) => x.amt == null).length }; };
  const people = (a, f = '') => {
    const all = a.filter((x) => x.who && (!f || x.dir === f));
    return [...new Set(all.map((x) => x.who))].map((n) => {
      const l = all.filter((x) => x.who === n), p = sum(l, '請求'), q = sum(l, '支払い'), net = p.sum - q.sum, un = p.un + q.un, more = un ? `＋未定${un}件` : '';
      return { n, l, net, way: net > 0 ? 'もらう' : net < 0 ? 'はらう' : p.sum ? '差し引き' : '', say: net || !un || p.sum ? yen(Math.abs(net)) : '未定', both: p.sum && q.sum ? `もらう ${yen(p.sum)}、はらう ${yen(q.sum)}${more && '、' + more}` : net ? more : '' };
    }).sort((x, y) => Math.abs(y.net) - Math.abs(x.net));
  };
  /** 貼り付け用の文字。n が空なら全員分 */
  const payText = (n) => people(live().filter((x) => x.where === 'pay' && !x.done), DIR[M.by] ? M.by : '').filter((p) => !n || p.n === n).map((p) => [p.n, ...p.l.map((x) => `・${x.what || DIR[x.dir]}${x.reg ? `（${+x.reg.slice(5, 7)}/${+x.reg.slice(8)}）` : ''} ${x.amt == null ? '未定' : (x.dir === '支払い' ? '−' : '') + yen(x.amt)}`), `合計 ${p.way ? p.way + ' ' : ''}${p.say}${p.both && /未定/.test(p.both) ? '（未定をのぞく）' : ''}`].join('\n')).join('\n\n');

  /* ---- リストの一言。とっておいたものを、VINIX が思い出す ---- */
  const LIKE = { なりたい: 'に|なりたい', 鑑賞: 'を|観たい', 近場: 'に|行きたい', 料理: 'を|料理したい', 旅行: 'に|旅したい', 売却: 'を|売りたい', 購入: 'が|ほしい', 読書: 'を|読みたい', 交流: 'に|会いたい', 体験: 'を|やりたい' };
  const kept = () => live().filter((x) => !x.done && M.lists.some((l) => l.i === x.where && l.n !== 'メモ'));
  /* 一言は横にならび、払うと次・戻すと前。M.tells=出した順（先の分も）、M.ti=いまの場所。日が決まったものは飛ばす */
  const tells = () => { const ok = new Map(kept().map((x) => [x.id, x])); return M.tells.map((i, n) => ({ x: ok.get(i), n })).filter((q) => q.x); };
  const words = (x) => {
    const n = name(x.where), k = LIKE[n] || Object.values(LIKE).find((v) => v.endsWith('|' + n)), end = /[ぁ-ん。！!？?…]$/.test(x.t);
    return `<button class="bub" data-a="sheet" data-v="date" data-y="1" data-i="${E(x.id)}"><b>${E(x.t)}</b><span>${k && !end ? k.replace('|', '') + 'って言ってた' : k ? 'って言ってた' : '、覚えてる'}モ〜〜</span>${ic('today')}<i class="sr">日を決める</i></button>`;
  };
  /** 日が過ぎて、日付なしに戻ったもの。期限のあるものは、リストに戻さず、やる日だけ外してある */
  const backs = () => {
    const l = M.back.map((b) => find(b.id)).filter((x) => x && !x.done && !x.plan); if (!l.length) return '';
    const say = (x) => (x.where === 'my' ? 'のやる日を外したモ〜〜' : 'を日付なしに戻したモ〜〜'), go = (x) => `<button class="plain" data-a="plan" data-f="plan" data-y="1" data-i="${E(x.id)}" data-v="${M.T}">今日やる</button>`;
    return `<div class="off back" role="status">${l.length < 2 ? `<span>「${E(l[0].t)}」${say(l[0])}</span>${go(l[0])}` : `<span>${l.length}件${l.some((x) => x.where === 'my') ? 'のやる日を外したモ〜〜' : 'を日付なしに戻したモ〜〜'}</span><ul>${l.map((x) => `<li><span>${E(x.t)}</span>${go(x)}</li>`).join('')}</ul>`}</div>`;
  };
  const tell = () => {
    const a = tells();
    return `<div class="tell">${vx('wave')}<div class="reel">${a.length ? a.map((q) => words(q.x)).join('') : `<button class="bub" data-a="sheet" data-v="add" data-w="${E(M.lists[0]?.i || 'inbox')}"><b>とっておきたいこと</b><span>、教えてモ〜〜</span></button>`}</div></div>`;
  };

  /** k番目の操作を戻すとき、一緒に戻さないと食いちがうもの：同じタスクを、あとから変えた操作 */
  const chain = (k) => {
    const ids = new Set(M.hist[k].b.map((q) => q[0])), out = [k];
    for (let j = k - 1; j >= 0; j--) if (M.hist[j].b.some((q) => ids.has(q[0]))) { out.push(j); M.hist[j].b.forEach((q) => ids.add(q[0])); }
    return out;
  };

  const V = {
    今日() {
      const ev = M.evs, { left, done, all } = score(), ask = ev.some((x) => x.k === 'unknown' && x.d > M.T);
      const seg = `<div class="sw" style="--at:${M.span === '今日' ? 0 : 1}"><b></b>${['今日', 'これから'].map((k) => `<button data-a="span" data-v="${k}" aria-pressed="${k === M.span}">${k}${k === 'これから' && ask ? '<em aria-label="場所を聞きたい予定があります"></em>' : ''}</button>`).join('')}</div>`;
      const date = `${+M.T.slice(5, 7)}月${+M.T.slice(8)}日（${'日月火水木金土'[new Date(num(M.T)).getUTCDay()]}）`, blank = M.loading && !M.at;
      const say = blank ? '読んでいるモ〜〜' : left ? (done ? `${done}つ終わったモ〜〜！ あと${left}つ` : `あと${left}つだモ〜〜`) : done ? '全部終わったモ〜〜' : '今日はのんびりだモ〜〜';
      const head = top(date, '', say, 1) + (!blank && (all || M.days.length) ? `<div class="prog">${all ? gauge(done, all, '今日の進み') : '<span></span>'}${M.days.length ? `<button class="fire${streak().on ? ' on' : ''}" data-a="sheet" data-v="streak" aria-label="${streak().n}日れんぞく">${ic('fire')}${streak().n}</button>` : ''}</div>` : '') + seg;
      if (blank) return head + '<div class="card"><div class="sk" style="width:62%"></div><div class="sk" style="width:44%"></div><div class="sk" style="width:55%"></div></div>';
      if (M.span !== '今日') {
        const soon = G.soon(), when = (x) => [x.due, x.plan].filter((v) => v && v > M.T).sort()[0];
        const days = [1, 2, 3, 4, 5, 6, 7].map((n) => { const d = day(n); return [n, d, ev.filter((x) => x.d === d), soon.filter((x) => when(x) === d)]; }).filter((a) => a[2].length || a[3].length);
        return head + (days.map(([n, d, e, t]) => `<section><h2>${n < 2 ? '明日' : md(d)}</h2><ul class="card">${e.map(er).join('')}${t.map((x) => row(x, x.due === d ? `期限${x.time ? ' ' + x.time : ''}` : x.due ? `期限 ${dn(x.due)}` : '')).join('')}</ul></section>`).join('') || none('1週間、何もないモ〜〜', 'calm'));
      }
      const todo = G.due().concat(G.plan()), rows = M.all ? todo : todo.slice(0, 7), e = ev.filter((x) => x.d === M.T && !past(x)), gone = ev.filter((x) => x.d === M.T && past(x)), old = G['期限切れ'](), late = G['遅延'](), f = fin().filter((x) => !x.hold).sort(by((x) => String(x.done).padStart(5, '0'))), nf = f.length + gone.length;
      return head + (e.length ? `<section><h2>予定</h2><ul class="card">${e.map(er).join('')}</ul></section>` : '') +
        `<section><h2>やること</h2>${todo.length ? `<ul class="card">${rows.map((x) => row(x)).join('')}${todo.length > rows.length ? `<li class="row p"><button class="b" data-a="all"><span class="ask">残り${todo.length - rows.length}件を表示</span></button></li>` : ''}</ul>` : none(done ? 'おつかれさまだモ〜〜' : '何もないモ〜〜', done ? 'joy' : 'calm')}</section>` +
        (cnt(old) + cnt(late) ? `<ul class="card gap">${link('遅れているもの', `<span class="cnt">${cnt(old) + cnt(late)}</span>`, 'tidy', cnt(old) ? '期限切れ' : '遅延')}</ul>` : '') +
        (nf ? `<details class="card gap"><summary><span>終わったもの</span><span class="n" style="flex:none">${nf}</span>${ic('r')}</summary><ul>${gone.map(er).join('')}${f.map((x) => row(x, '')).join('')}</ul></details>` : '');
    },
    整理() {
      const { tidy, sel, mode, skip } = M, tot = rest();
      M.peak = Math.max(M.peak, tot);
      let q = G[tidy](), b;
      const seg = `<div class="seg">${TIDY.map((k) => `<button data-a="tidy" data-v="${k}" aria-pressed="${k === tidy}">${k}<span>${cnt(G[k]())}</span></button>`).join('')}</div>`;
      const bar = !q.length ? '' : `<div class="bar">${sel ? `<button class="plain" data-a="selall">全部選ぶ</button><span class="num" role="status">${sel.size ? sel.size + '件' : ''}</span>` : `<button class="plain" data-a="mode">${mode === 'one' ? '一覧で見る' : '1件ずつ見る'}</button>`}${mode === 'one' ? '' : `<button class="plain" data-a="select">${sel ? 'やめる' : '選択'}</button>`}</div>`;
      if (mode === 'one') q = q.filter((x) => !x.done);
      if (!q.length) b = M.loading && !M.at ? none('読んでいるモ〜〜') : none(tidy === 'Inbox' ? 'Inbox は空っぽだモ〜〜' : tidy + 'はないモ〜〜', 'rest');
      else if (mode === 'one' && q.every((y) => skip.includes(y.id) && y.id !== M.front)) {
        const to = TIDY.slice(TIDY.indexOf(tidy) + 1).concat(TIDY).find((k) => k !== tidy && G[k]().some((y) => !y.done && !skip.includes(y.id)));
        b = `<div class="card lap perch">${vx('wave')}<p class="big">ひとまわりしたモ〜〜</p><p class="meta">スキップした${q.length}件は、そのまま残っています</p>${to ? `<button class="btn go" data-a="tidy" data-v="${to}">次は「${to}」</button>` : ''}<button class="btn${to ? '' : ' go'}" data-a="lap">もう一周する</button></div>`;
      } else if (mode === 'one') {
        const x = [...q.filter((y) => y.id === M.front), ...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)][0], u = sub(x), id = E(x.id), hint = M.lists.find((l) => l.i === x.hint), mm = memo();
        const m = mm ? `<button class="btn" data-a="to" data-i="${id}" data-v="${E(mm)}">メモ</button>` : '';
        const li = (hint ? `<button class="btn" data-a="to" data-i="${id}" data-v="${E(hint.i)}">${E(hint.n)}</button>` : '') + m + `<button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${hint && m ? '' : ` style="grid-column:span ${hint || m ? 2 : 3}"`}>${hint ? 'その他' : 'リストを選ぶ'}</button>`;
        const lst = `<p class="or">または</p><span class="lab">リストに入れる</span><div class="g3">${li}</div>`;
        const nx = [...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)].find((y) => y !== x);
        b = `<div class="deck"><div class="card one"><div class="ttl"><p class="big${x.t.length > 28 ? ' long' : ''}">${E(x.t)}</p>${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}</div>${{
          'Inbox': () => `<span class="lab">いつやる？</span>${dates(x.id, '日付なし')}${lst}`,
          '日付なし': () => `<span class="lab">いつやる？</span>${dates(x.id)}${lst}`,
          '遅延': () => `<span class="lab">いつやる？</span>${dates(x.id, x.rep ? '' : '日付なし')}`,
          '期限切れ': () => `${x.kl || x.rep ? '' : `<span class="lab">期限を延ばす</span>${dates(x.id, '', 'due')}`}<span class="lab">いつやる？</span>${dates(x.id)}`
        }[tidy]()}<div class="${tidy === 'Inbox' ? 'g2' : 'g3'}" style="margin-top:18px">${tidy === 'Inbox' ? '' : `<button class="btn" data-a="done" data-v="${id}">完了</button>`}<button class="btn" data-a="skip" data-i="${id}">スキップ</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button></div></div>${nx ? `<div class="card next" aria-hidden="true"><p class="big">${E(nx.t)}</p></div>` : ''}</div>`;
      } else b = `<ul class="card">${q.map((x) => (sel ? `<li class="row pick${sel.has(x.id) ? ' on' : ''}"><button class="b" style="padding-left:0" data-a="tick" data-v="${E(x.id)}" aria-pressed="${sel.has(x.id)}"><span class="chk" style="flex:none"><i>${ic('ok')}</i></span><span style="flex:1;overflow-wrap:anywhere">${E(x.t)}${sub(x) ? `<small>${sub(x)}</small>` : ''}</span></button></li>` : row(x))).join('')}</ul>`;
      return top('整理', '', tot ? (M.at && M.peak > tot ? `${M.peak - tot}件片づいたモ〜〜！ あと${tot}件` : `あと${tot}件だモ〜〜`) : 'すっきりしたモ〜〜') + (M.at && M.peak ? gauge(M.peak - tot, M.peak, '整理の進み') : '') + `<div class="stk">${seg}${bar}</div>` + b;
    },
    リスト() {
      if (M.list) {
        const a = live().filter((x) => x.where === M.list), n = E(name(M.list));
        return banner() + `<div class="top" style="align-items:center"><button class="plain" data-a="list" data-v="" style="flex:1;display:flex;align-items:center;margin:8px 0 0 -8px">${ic('back')}リスト</button>${tools()}</div><div style="padding:4px 4px 16px"><h1>${n}</h1></div>` + (a.length ? `<ul class="card">${a.map((x) => row(x)).join('')}</ul>` : none('＋を押すと、ここに入るモ〜〜', 'rest'));
      }
      return top('リスト', '', '') + backs() + tell() + `<input type="search" id="q" aria-label="リストとタスクを探す" placeholder="リストとタスクを探す" autocomplete="off"><div id="res"></div><div id="ls"><ul class="card">${M.lists.map((l) => link(E(l.n), cnt(live().filter((y) => y.where === l.i)), 'list', l.i)).join('')}</ul><button class="btn" style="margin-top:14px" data-a="sheet" data-v="newlist">新しいリスト</button></div>`;
    },
    精算() {
      const a = live().filter((x) => x.where === 'pay'), f = DIR[M.by] ? M.by : '', rest = a.filter((x) => !x.who && !f), at = (x) => (x.reg ? `${+x.reg.slice(5, 7)}/${+x.reg.slice(8)}` : '');
      const li = (x, t, amt) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.who || x.t)}の精算を済みにする`)}<button class="b" data-a="sheet" data-v="${x.who ? 'pay' : 'task'}" data-i="${E(x.id)}"><span><span class="t">${E(t)}</span>${at(x) ? `<small>${at(x)}</small>` : ''}</span>${amt}</button></li>`;
      const amt = (x) => `<span class="amt ${x.dir === '請求' ? 'in' : 'out'}">${x.amt == null ? (x.what ? DIR[x.dir] + '・' : '') + '未定' : (x.dir === '請求' ? '+' : '−') + yen(x.amt)}</span>`;
      const t = { 請求: sum(a, '請求'), 支払い: sum(a, '支払い') }, un = t.請求.un + t.支払い.un, net = t.請求.sum - t.支払い.sum;
      const tile = (d) => `<button class="tile ${d === '請求' ? 'in' : 'out'}" data-a="by" data-v="${d}" aria-pressed="${f === d}"><small>${DIR[d]}</small><b data-n="${t[d].sum}">${yen(t[d].sum)}</b>${un ? `<small>${t[d].un ? `＋未定${t[d].un}件` : '&nbsp;'}</small>` : ''}</button>`;
      const cards = people(a, f).map(({ n, l, net: k, way, say, both }) => `<section class="card pp"><h2><span class="who">${E(n)}${both ? `<small class="both">${both}</small>` : ''}</span><span class="sum ${k > 0 ? 'in' : k < 0 ? 'out' : ''}">${way ? `<small>${way}</small>` : ''}${say}</span><button class="x" data-a="copy" data-v="${E(n)}" aria-label="${E(n)}の一覧をコピー">${ic('copy')}</button></h2><ul>${l.map((x) => li(x, x.what || '内容なし', amt(x))).join('')}</ul></section>`).join('');
      return top('精算', '', cnt(a) ? `あと${cnt(a)}件だモ〜〜` : '全部すんだモ〜〜') + (a.some((x) => x.who) ? `<div class="card money"><p><small>差し引き</small><span>${net ? `<small class="${net > 0 ? 'in' : 'out'}">${net > 0 ? 'もらう' : 'はらう'}</small>` : ''}<b data-n="${Math.abs(net)}">${yen(Math.abs(net))}</b></span></p><div class="tiles">${tile('請求')}${tile('支払い')}</div></div>` : '') + cards + sec('そのほか', '', rest.map((x) => li(x, x.t, '')).join('')) +
        (cards ? '<button class="btn" style="margin-top:20px" data-a="copy" data-v="">全員分をコピー</button>' : a.length ? '' : none('＋を押すと、記録できるモ〜〜', 'rest'));
    }
  };

  /* ---- 下から出る画面 ---- */
  const one = (i) => (String(i).includes(',') ? null : find(i));
  /** now=1（タスクの画面）では、いま決まっている日を緑で見せる */
  const dates = (i, no, f = 'plan', now = 0) => {
    const x = one(i), cur = now && x && x.where === 'my' ? x[f] || '' : '', on = (v) => (cur && cur === v ? ' aria-pressed="true"' : ''), far = cur > day(1);
    const skip = !now && x && f === 'plan' && x.plan === M.T && x.where === 'my', id = E(i), n = 3 - (skip ? 1 : 0) + (no ? 1 : 0);
    const b = (v, t) => `<button class="btn" data-a="plan" data-f="${f}" data-i="${id}" data-v="${v}"${v && on(v)}>${t}</button>`;
    return `<div class="${n === 4 ? 'g2 d' : n === 3 ? 'g3' : 'g2'}">${skip ? '' : b(M.T, '今日')}${b(day(1), '明日')}<button class="btn" data-a="sheet" data-v="${f === 'due' ? 'ddate' : 'date'}" data-i="${id}"${far ? ' aria-pressed="true"' : ''}>${far ? md(cur) : 'その他'}</button>${no ? b('', no) : ''}</div>`;
  };
  const err = '<p class="err" id="er" role="alert"></p>';
  /** どこに入れるか。いちばん下に固定し、選んでも上の中身だけが入れかわる */
  const kindOf = (w) => (['inbox', 'my', 'pay'].includes(w) ? w : 'list');
  const kinds = (w) => {
    const l = [['inbox', 'Inbox'], ['my', 'タスク'], ...(M.lists.length ? [['list', 'リスト']] : []), ['pay', '精算']];
    return `<div class="sw to" style="--n:${l.length};--at:${Math.max(l.findIndex(([v]) => v === kindOf(w)), 0)}"><b></b>${l.map(([v, t]) => `<button data-a="where" data-v="${v}" aria-pressed="${kindOf(w) === v}">${t}</button>`).join('')}</div>`;
  };
  /** 月を1回押せば、その月の日が全部見えるカレンダー。先の日でも、2回押せば選べる。at：日の札に付けるもの */
  const cal = (cur, mon, at, lead = '', end = '') => {
    const m0 = M.T.slice(0, 7), m = mon || (cur || M.T).slice(0, 7), add = (n) => iso(new Date(Date.UTC(+m0.slice(0, 4), +m0.slice(5) - 1 + n, 1))).slice(0, 7), all = Array.from({ length: 13 }, (_, n) => add(n));
    const f = m === m0 ? num(M.T) : num(m + '-01'), s0 = f - new Date(f).getUTCDay() * 864e5;
    const cell = (k) => { const d = iso(new Date(s0 + k * 864e5)), y = k % 7, one = d.endsWith('-01'); return `<button class="${y === 0 ? 'sun' : y === 6 ? 'sat' : ''}${d === M.T ? ' now' : ''}${d.slice(0, 7) !== m ? ' oth' : ''}" ${at} data-v="${d}"${d < M.T ? ' disabled' : ''} aria-pressed="${d === cur}" aria-label="${md(d)}">${one ? `<small>${+d.slice(5, 7)}月</small>` : ''}${+d.slice(8)}</button>`; };
    return `<div class="mon">${lead}<div class="ms">${all.map((v, k) => `<button data-a="mon" data-v="${v}" aria-pressed="${v === m}">${k && v.endsWith('-01') ? v.slice(0, 4) + '年' : ''}${+v.slice(5)}月</button>`).join('')}<label class="dt"><span>もっと先</span><input type="date" id="far" min="${M.T}" aria-label="もっと先の日"></label></div>${end}</div><div class="wk" aria-hidden="true">${[...'日月火水木金土'].map((t) => `<span>${t}</span>`).join('')}</div><div class="dg">${Array.from({ length: 42 }, (_, k) => cell(k)).join('')}</div>`;
  };
  /** 追加の画面の日付えらび。キーボードを出したまま、上に重ねる */
  const pickCal = (s, plan) => { const v = s.tmp, t = s.pick === 'dl' ? '期限' : 'やる日'; return cal(v, s.mon, 'data-a="strip"', `<button class="bk" data-a="strip" data-v="" aria-label="${t}をえらぶのをやめる">${ic('back')}${t}</button>`, v ? '<button class="bk" data-a="strip" data-v="none">外す</button>' : '') + `<button class="btn go" data-a="strip" data-v="ok"${v === (s.pick === 'dl' ? s.dl : plan) ? ' disabled' : ''}>決定</button>`; };
  /** やる日と期限の札 */
  const chips = (w, plan, dl) => {
    if (kindOf(w) === 'list') return M.lists.map((l) => `<button data-a="where" data-v="${E(l.i)}" aria-pressed="${w === l.i}">${E(l.n)}</button>`).join('');
    const on = w === 'my', far = on && plan && diff(plan) > 1;
    return `<button data-a="aplan" data-v="${M.T}" aria-pressed="${on && plan === M.T}">今日</button><button data-a="aplan" data-v="${day(1)}" aria-pressed="${on && plan === day(1)}">明日</button><button data-a="pick" data-v="plan" aria-pressed="${!!far}">${far ? md(plan).replace(/\(.\)/, '') : 'その他'}</button><button data-a="pick" data-v="dl" aria-pressed="${!!dl}">${dl ? '期限 ' + dn(dl).replace(/\(.\)/, '') : '期限'}</button>`;
  };
  /** この画面で入れたもの。押すと、書く欄に戻して直せる */
  const gotRows = () => M.sh.got.map((i) => find(i)).filter(Boolean).map((x) => { const p = x.where === 'pay', t = p ? [x.who, x.what].filter(Boolean).join('　') : x.t; return `<li><button data-a="regot" data-v="${E(x.id)}" aria-label="${E(t)}を直す"><i>${ic('ok')}</i><span>${E(t)}</span><small>${p ? DIR[x.dir] + '・' + (x.amt == null ? '未定' : yen(x.amt)) : [x.plan && dn(x.plan), x.due && '期限 ' + dn(x.due), !x.plan && !x.due && name(x.where)].filter(Boolean).join('・')}</small></button><button class="rm" data-a="rm" data-v="${E(x.id)}" aria-label="${E(t)}を消す">${ic('x')}</button></li>`; }).join('');
  const payForm = (f, end) => `<div class="duo"><input id="who" autocomplete="off" maxlength="60" aria-label="だれ" value="${E(f.who)}" placeholder="だれ"><input id="what" autocomplete="off" maxlength="200" aria-label="なに" value="${E(f.what)}" placeholder="なに"></div>
<div class="sw dir" data-d="${f.dir}" style="--at:${f.dir === '支払い' ? 1 : 0}"><b></b>${Object.entries(DIR).map(([v, t]) => `<button data-a="dir" data-v="${v}" aria-pressed="${f.dir === v}"><i aria-hidden="true">${v === '請求' ? '＋' : '−'}</i>${t}</button>`).join('')}</div>
<div class="yen"><label><i aria-hidden="true"></i><input id="amt" inputmode="numeric" autocomplete="off" aria-label="いくら" value="${E(f.put)}" placeholder="いくら"><span>円</span></label><button class="un" data-a="un" aria-pressed="${!f.put}">未定</button>${end}</div>`;
  const S = {
    task(x) {
      const id = E(x.id), l = x.where !== 'my', d = M.drafts['task' + x.id], f = d || { t: x.t, due: x.due || '' }, u = sub(x);
      const end = `<button class="btn" data-a="done" data-v="${id}">${x.done ? '戻す' : '完了'}</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button>`;
      if (x.bad || x.where === 'pay') return [x.t, `<p>${x.bad ? '日付が読めないので、' : ''}中身は Google タスクで直してほしいモ〜〜</p><div class="g2" style="margin-top:14px">${end}</div>`];
      const why = x.kl ? 'K-LMS の課題なので、名前と期限は変えられません。' : x.rep ? 'くり返しのタスクなので、名前と期限は Google タスクで変えます。' : '';
      return [x.t, `${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}<span class="lab">いつやる？</span>${dates(x.id, x.rep ? '' : x.plan ? 'やる日を外す' : l ? '日付なし' : '', 'plan', 1)}
${why ? `<p class="meta" style="margin-top:18px">${why}</p>` : `<div class="fld" style="margin-top:20px"><label>名前<input id="tn" autocomplete="off" maxlength="500" value="${E(f.t)}"></label><label>期限<input id="td" type="date" value="${E(f.due)}"></label></div>`}${err}
<div class="g3" style="margin-top:14px"><button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${x.rep ? ' disabled' : ''}>リストへ</button>${end}</div>${why ? '' : `<div class="foot"><button class="btn go" data-a="save" data-i="${id}"${d ? '' : ' disabled'}>保存</button></div>`}`];
    },
    /* やる日と期限を、1つのカレンダーで。日を押しても選ぶだけで、「決定」で決まる（M.sh.v が選んでいるもの、v0 が元の日） */
    date(x, i) {
      const s = M.sh, n = i.split(',').length, both = i.split(',').every((k) => { const y = find(k); return y && !y.kl && !y.rep; }), d = s.v[s.side], q = (v, t) => `<button class="btn" data-a="plan" data-f="plan" data-i="${E(i)}" data-v="${v}">${t}</button>`;
      const tab = (k, t) => `<button data-a="side" data-v="${k}" aria-pressed="${s.side === k}">${t}<small>${s.v[k] ? md(s.v[k]) : 'なし'}</small></button>`;
      return [n > 1 ? n + '件まとめて' : x.t, `${M.sel ? `<div class="g3" style="margin-bottom:14px">${q(M.T, '今日')}${q(day(1), '明日')}${q('', '日付なし')}</div>` : ''}${both ? `<div class="sw two" style="--at:${s.side === 'due' ? 1 : 0}"><b></b>${tab('plan', 'やる日')}${tab('due', '期限')}</div>` : ''}<div class="cal">${cal(d, s.mon, 'data-a="day"', '', d ? '<button class="bk" data-a="day" data-v="">外す</button>' : '')}</div>${err}<div class="foot"><button class="btn go" data-a="fix"${s.v.plan === s.v0.plan && s.v.due === s.v0.due ? ' disabled' : ''}>決定</button></div>`];
    },
    ddate: (x, i) => S.date(x, i),
    pick(x, i) {
      const n = i.split(',').length, h = n < 2 && M.lists.find((l) => l.i === x.hint);
      return ['どのリスト？', `<p style="margin-bottom:14px">${n > 1 ? n + '件まとめて' : E(x.t)}</p>${h ? `<button class="btn go" style="margin-bottom:10px" data-a="to" data-i="${E(i)}" data-v="${E(h.i)}">${E(h.n)}</button>` : ''}<div class="g2">${M.lists.map((l) => `<button class="btn" data-a="to" data-i="${E(i)}" data-v="${E(l.i)}">${E(l.n)}</button>`).join('')}</div><button class="btn" style="margin-top:10px" data-a="sheet" data-v="newlist" data-i="${E(i)}">新しいリスト</button>`];
    },
    newlist: (x, i) => ['新しいリスト', `<label class="lab" for="nl">リストの名前</label><input id="nl" maxlength="30" autocomplete="off">${err}<button class="btn go" style="margin-top:14px" data-a="mklist" data-i="${E(i || '')}">作る</button>`],
    /* 追加と精算は1つの画面。高さも、↑と行き先の場所も、どれを選んでも同じ。 */
    add: () => ['追加', `<ul id="got">${gotRows()}</ul>${err}
<div class="face1" id="fa"${M.sh.w === 'pay' ? ' hidden' : ''}><textarea id="ad" autocomplete="off" enterkeyhint="send" maxlength="500" aria-label="追加すること" placeholder="牛乳を買う">${E(M.sh.text)}</textarea><div class="end"><div class="chips" id="ch"></div><button class="send" data-a="add" aria-label="追加する">${ic('up')}</button></div></div>
<div class="face1" id="fp"${M.sh.w === 'pay' ? '' : ' hidden'}>${payForm(M.sh.f, `<button class="send" data-a="add" aria-label="記録する">${ic('up')}</button>`)}</div><div id="ak">${kinds(M.sh.w)}</div><div class="cal" id="cal" hidden></div>`],
    pay: (x) => ['精算を直す', `${payForm(M.sh.f, '')}${err}<button class="btn go" data-a="pay" data-i="${E(x.id)}">保存</button><button class="btn del" style="margin-top:12px" data-a="del" data-i="${E(x.id)}">削除</button>`],
    place(x) {
      const id = E(x.id), when = `<span class="n">${md(x.d)} ${x.s}〜${x.e}</span>`, trip = x.go || x.from || x.back;
      if (!M.ask || x.a <= Date.now()) return [x.t, `<p>${when}${x.place ? '<br>' + E(x.place) : ''}</p>${x.a <= Date.now() ? '' : '<p class="meta" style="margin-top:14px">いまは、場所を変えられません。</p>'}`];
      const ask = x.k === 'unknown';
      return [ask ? '場所はどこモ〜〜？' : x.t, `<p>${ask ? E(x.t) + '<br>' : ''}${when}</p>
${ask && (x.same || M.sh.same) ? `<button class="btn go" style="margin-top:14px" data-a="place" data-i="${id}" data-v="same">${x.same ? '前と同じ：' + E(x.same) : '前と同じ場所'}</button>` : ''}<label class="lab" for="pl">駅やお店の名前</label><input id="pl" autocomplete="off" maxlength="100" value="${E(M.drafts['place' + x.id] ?? (x.k === 'place' ? x.place : ''))}" placeholder="下北沢駅">${err}<div id="opt"></div><button class="btn${ask && (x.same || M.sh.same) ? '' : ' go'}" style="margin-top:12px" data-a="place" data-i="${id}">この場所にする</button>
<div class="g2" style="margin-top:22px">${[['home', '家'], ['online', 'オンライン'], ['none', '移動なし'], ['undecided', 'まだ未定']].map(([k, v]) => `<button class="btn" data-a="place" data-i="${id}" data-v="${k}">${v}</button>`).join('')}</div>
${trip ? `<span class="lab">行き帰り</span><ul class="card">${[['行き', 'from'], ['帰り', 'back']].map(([t, k]) => link(t, E(x[k] || '自動'), 'sheet', 'trip:' + k + ':' + x.id)).join('')}</ul>` : ''}`];
    },
    trip(x) {
      const k = M.sh.k, go = k === 'from', cur = x[k];
      return [(go ? '行き' : '帰り') + 'を変える', `<p>${E(x.t)}</p><div style="display:grid;gap:10px;margin-top:16px">${[['auto', '自動'], ['home', go ? '家から' : '家へ']].map(([v, t]) => `<button class="btn" data-a="trip" data-i="${E(x.id)}" data-v="${v}" aria-pressed="${v === 'auto' ? !cur : cur === '家'}">${t}</button>`).join('')}</div><label class="lab" for="pl">${go ? '別の場所から' : '別の場所へ'}</label><input id="pl" autocomplete="off" maxlength="100" value="${E(cur && cur !== '家' ? cur : '')}" placeholder="駅やお店の名前">${err}<div id="opt"></div><button class="btn go" style="margin-top:12px" data-a="trip" data-i="${E(x.id)}">この場所にする</button>`];
    },
    hist: () => ['元に戻す', (M.redo ? `<ul class="card his" style="margin-bottom:14px"><li class="row p"><div class="b">${note(M.redo.n, 'いま元に戻したもの')}${hx('<button class="mini" data-a="redo">戻さない</button>')}</div></li></ul>` : '') + (M.hist.length ? `<ul class="card his">${M.hist.map((h, k) => {
      const c = chain(k), n = c.length - 1, o = M.sh.open === k && n;
      return `<li class="row p"><div class="b">${note(h.n || { i: 'undo', a: h.t }, [h.ms && hm(h.ms), n && `あとの${n}つも一緒に戻る`].filter(Boolean).join('・'))}${n ? `<button class="mini" data-a="undo" data-v="${k}" aria-expanded="${!!o}">${o ? '閉じる' : '戻す'}</button>` : hx(`<button class="mini" data-a="undo" data-v="${k}">戻す</button>`)}</div>${o ? `<div class="with"><p>同じものを、あとでも変えています。一緒に戻るのは：</p><ul>${c.slice(1).map((j) => `<li>${E(M.hist[j].t)}</li>`).join('')}</ul>${hx(`<button class="btn go" data-a="undo" data-v="${k}" data-f="all">${n + 1}つまとめて戻す</button>`)}</div>` : ''}</li>`;
    }).join('')}</ul>` : M.redo ? '' : '<p>戻すものはないモ〜〜</p>')],
    more: () => ['そのほか', `<ul class="card">${link('Google タスクを開く', '', 'gt', '')}${link('使い方', '', 'sheet', 'help')}</ul>`],
    streak: () => {
      const { on, n } = streak(), w = (new Date(num(M.T)).getUTCDay() + 6) % 7;
      return ['', `<div class="fest"><p class="huge">${n}<small>日れんぞく</small></p>${vx(on ? 'joy' : 'rest')}<div class="week">${[...'月火水木金土日'].map((t, k) => { const d = day(k - w), y = M.days.includes(d); return `<span class="${y ? 'on' : ''}${d === M.T ? ' now' : ''}">${t}<i>${y ? ic('ok') : ''}</i></span>`; }).join('')}</div><p>${on ? 'また明日も会いたいモ〜〜' : n ? `今日1つ終わらせると、${n + 1}日だモ〜〜` : '1つ終わらせて、始めるモ〜〜'}</p></div>`];
    },
    help: () => ['Makiba の使い方', `<div class="card" style="padding:4px 18px 14px">${[['今日', '丸を押すと完了。名前を押すと、日付や期限を変えられます。'], ['整理', '1件ずつ片づけます。カードを右へ払うと「今日」、左なら「スキップ」。一覧で選べば、まとめて動かせます。'], ['リスト', '行きたい所やほしい物を、とっておく場所です。VINIX の一言は、押すと日を決められ、横に払うと次に変わります。'], ['精算', 'もらうお金と、はらうお金を、人ごとにまとめます。上の金額を押すと、その分だけ出ます。'], ['＋', '続けて入れられます。「今日 牛乳を買う」と書くと、今日のタスクになります。「明日 」も使えます。'], ['↩', '押しまちがえたら、右上のこのボタン。その日のうちは、1つずつ選んで戻せます。'], ['話して追加', 'トークのマイクで話すと、用件ごとに分けて Inbox に入れます。']].map(([a, b]) => `<p style="margin-top:12px"><b>${a}</b><br><span class="n">${b}</span></p>`).join('')}</div>`]
  };
  return { note, memo, M, V, S, G, E, tells, ic, cnt, rest, TIDY, kindOf, chips, pickCal, gotRows, chain, hx, payText, kept, sub, row, score, DIR, vx, season, streak, fin, live, late, find, name, day, dayOf, hm, md, dn, diff, yen };
})();
