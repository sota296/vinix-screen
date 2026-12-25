/* 1枚画面の見た目（SPEC-006）。中身 M を受け取って HTML を返すだけで、何も変えない。 */
window.View = (() => {
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const pad = (n) => String(n).padStart(2, '0');
  /* 日付は、どこにいても日本の日付で数える */
  const jst = (ms) => new Date(ms + 324e5), iso = (d) => d.toISOString().slice(0, 10);
  const dayOf = (ms) => iso(jst(ms)), hm = (ms) => { const d = jst(ms); return d.getUTCHours() + ':' + pad(d.getUTCMinutes()); };
  const M = { span: '今日', T: dayOf(Date.now()), items: [], evs: [], lists: [], ask: false, hist: [], tab: '今日', tidy: 'Inbox', list: null, skip: [], sel: null, mode: 'one', all: false, sh: null, drafts: {}, offline: false, loading: true, at: 0, days: [], peak: 0, by: 'dir', front: null, waiting: 0, stop: '' };
  const num = (s) => Date.parse(s + 'T00:00:00Z'), diff = (s) => Math.round((num(s) - num(M.T)) / 864e5), day = (n) => iso(new Date(num(M.T) + n * 864e5));
  const md = (s) => { const d = new Date(num(s)); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'日月火水木金土'[d.getUTCDay()]})`; };
  const dn = (s) => ({ 0: '今日', 1: '明日' }[diff(s)] ?? md(s));
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`, yen = (n) => (n == null ? '金額は未定' : n.toLocaleString('ja-JP') + '円');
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
  const row = (x, s = sub(x, 1)) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.t)}を完了`)}<button class="b" data-a="sheet" data-v="task" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span>${s ? `<small>${s}</small>` : ''}</span>${x.due === M.T && !x.done ? `<span class="pill">${ic('clock')}${x.time ? x.time + 'まで' : '今日まで'}</span>` : ''}</button></li>`;
  const link = (t, n, a, v, cls = '') => `<li class="row p"><button class="b" data-a="${a}" data-v="${E(v)}"><span class="${cls}">${t}</span>${n !== '' ? `<span class="n">${n}</span>` : ''}${ic('r')}</button></li>`;
  const sec = (h, n, rows, red) => (rows ? `<section><h2${red ? ' class="red"' : ''}>${h}${n !== '' ? `<span>${n}件</span>` : ''}</h2><ul class="card">${rows}</ul></section>` : '');
  const banner = () => {
    const say = M.stop || (M.offline && `つながらないモ〜〜。${M.at ? hm(M.at) + ' の内容を出しています。' : ''}${M.waiting ? `まだ送れていない操作が${M.waiting}件あります。` : ''}`);
    return say ? `<div class="off" role="alert"><span>${say}</span><button class="plain" data-a="online">つなぎ直す</button></div>` : '';
  };
  /* VINIX の顔。大きな節目と、何もないときだけに出す（ふだんの画面では、じゃまにならないように）。 */
  const vx = (mood = 'joy') => `<svg class="vx ${mood}" viewBox="0 0 120 112" aria-hidden="true"><defs><linearGradient id="neon"><stop stop-color="#6a5cff"/><stop offset=".5" stop-color="#c04bff"/><stop offset="1" stop-color="#ff5fa8"/></linearGradient></defs>
<path d="M33 27C20 25 13 15 15 4c8 9 15 11 26 13zM87 27c13-2 20-12 18-23-8 9-15 11-26 13z" fill="#f3e2bd"/><g class="ear"><path d="M28 34C14 28 5 33 3 41c7 7 17 7 25 3zM92 34c14-6 23-1 25 7-7 7-17 7-25 3z" fill="#26242e"/></g>
<path d="M60 14c22 0 35 13 35 33 0 14-4 24-7 34-4 15-14 23-28 23s-24-8-28-23c-3-10-7-20-7-34 0-20 13-33 35-33z" fill="#fff" stroke="#26242e" stroke-width="3"/><path d="M60 15c-21 0-33 13-33 32 0 4 0 8 1 11 13 1 22-6 22-18 0-10 3-18 10-25z" fill="#26242e"/><path d="M50 16q10 10 20 0l-5 12-5-5-5 5z" fill="#26242e"/>
<rect x="22" y="40" width="76" height="27" rx="13" fill="url(#neon)"/><rect x="26" y="44" width="68" height="19" rx="9.500" fill="#15121f"/><g class="eyes" fill="none" stroke="#8ff7ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${{ joy: '<path d="M39 57l6-6 6 6M69 57l6-6 6 6"/>', calm: '<path d="M39 53q6 6 12 0M69 53q6 6 12 0"/>', wow: '<circle cx="45" cy="53.500" r="4"/><circle cx="75" cy="53.500" r="4"/>' }[mood]}</g>
<ellipse cx="60" cy="86" rx="25" ry="16" fill="#ffb3c4" stroke="#26242e" stroke-width="3"/><ellipse cx="51" cy="82" rx="2.800" ry="3.600" fill="#26242e"/><ellipse cx="69" cy="82" rx="2.800" ry="3.600" fill="#26242e"/><path d="M51 91q9 7 18 0" fill="none" stroke="#26242e" stroke-width="3" stroke-linecap="round"/></svg>`;
  const none = (t, mood) => `<div class="card none">${mood ? vx(mood) : ''}<p>${t}</p></div>`;
  const gauge = (done, all, say) => `<div class="gauge" role="progressbar" aria-label="${say}" aria-valuemax="${all}" aria-valuenow="${done}"><b style="width:${Math.max(done / all * 100, 4)}%"></b></div>`;
  /** れんぞく記録。1日に1つでも終わらせた日を数える。今日がまだなら、きのうまでの数。 */
  const streak = () => { const on = M.days.includes(M.T); let n = 0, k = on ? 0 : -1; while (M.days.includes(day(k))) { n++; k--; } return { on, n }; };
  /* 右上：押しまちがいを戻す（どのタブからでも）と、そのほか */
  const tools = (more) => `<div class="tools">${M.hist.length ? `<button class="x" data-a="sheet" data-v="hist" aria-label="さっきの操作を戻す">${ic('undo')}</button>` : ''}${more ? `<button class="x" data-a="sheet" data-v="more" aria-label="そのほか">${ic('dots')}</button>` : ''}</div>`;
  const top = (t, p, say, more) => `${banner()}<div class="top"><div>${p ? `<p>${p}</p>` : ''}<h1>${t}</h1>${say ? `<p class="say">${say}</p>` : ''}</div>${tools(more)}</div>`;
  const past = (x) => x.z <= Date.now();
  const er = (x) => {
    const ask = !past(x) && x.k === 'unknown', p = past(x) ? E(x.place) : ask ? '場所はどこモ〜〜？' : x.k === 'undecided' ? '場所は未定' : [E(x.place), x.go && `<b>${x.go}に出発</b>`].filter(Boolean).join('、');
    return `<li class="row${past(x) ? ' dim' : ''}"><button class="b" data-a="sheet" data-v="place" data-i="${E(x.id)}"><span class="tm">${x.s}</span><span style="flex:1">${E(x.t)}${p ? `<small${ask ? ' class="ask"' : ''}>${p}</small>` : ''}</span></button></li>`;
  };
  const fin = () => M.items.filter((x) => x.done && x.where !== 'pay');
  /** 今日の分：終わった数と、全部の数 */
  const score = () => { const left = cnt(G.due()) + cnt(G.plan()), done = fin().length; return { left, done, all: left + done }; };

  const V = {
    今日() {
      const ev = M.evs, { left, done, all } = score(), ask = ev.some((x) => x.k === 'unknown' && x.d > M.T);
      const seg = `<div class="sw" style="--at:${M.span === '今日' ? 0 : 1}"><b></b>${['今日', 'これから'].map((k) => `<button data-a="span" data-v="${k}" aria-pressed="${k === M.span}">${k}${k === 'これから' && ask ? '<em aria-label="場所を聞きたい予定があります"></em>' : ''}</button>`).join('')}</div>`;
      const date = `${+M.T.slice(5, 7)}月${+M.T.slice(8)}日（${'日月火水木金土'[new Date(num(M.T)).getUTCDay()]}）`, blank = M.loading && !M.at;
      const say = blank ? '読んでいるモ〜〜' : left ? `あと${left}つだモ〜〜` : done ? '全部終わったモ〜〜' : '今日はのんびりだモ〜〜';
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
      const bar = !q.length ? '' : `<div class="bar"><button class="plain" data-a="mode">${mode === 'one' ? '一覧で見る' : '1件ずつ見る'}</button>${mode === 'one' ? '' : `<button class="plain" data-a="select">${sel ? '選択をやめる' : '選択'}</button>`}</div>${sel ? `<div class="bar"><span class="meta">${sel.size}件を選択中</span><button class="plain" data-a="selall">全部選ぶ</button></div>` : ''}`;
      if (mode === 'one') q = q.filter((x) => !x.done);
      if (!q.length) b = M.loading && !M.at ? none('読んでいるモ〜〜') : none(tidy === 'Inbox' ? 'Inbox は空っぽだモ〜〜' : tidy + 'はないモ〜〜', 'joy');
      else if (mode === 'one') {
        const x = [...q.filter((y) => y.id === M.front), ...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)][0], u = sub(x), id = E(x.id), hint = M.lists.find((l) => l.i === x.hint), mm = memo();
        const m = mm ? `<button class="btn" data-a="to" data-i="${id}" data-v="${E(mm)}">メモ</button>` : '';
        const li = (hint ? `<button class="btn" data-a="to" data-i="${id}" data-v="${E(hint.i)}">${E(hint.n)}</button>` : '') + m + `<button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${hint && m ? '' : ` style="grid-column:span ${hint || m ? 2 : 3}"`}>${hint ? 'ほか' : 'リストを選ぶ'}</button>`;
        const lst = `<p class="or">または</p><span class="lab">リストに入れる</span><div class="g3">${li}</div>`;
        b = `<div class="card one"><div class="ttl"><p class="big">${E(x.t)}</p>${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}</div>${{
          'Inbox': () => `<span class="lab">いつやる？</span>${dates(x.id, '日付なし')}${lst}`,
          '日付なし': () => `<span class="lab">いつやる？</span>${dates(x.id)}${lst}`,
          '遅延': () => `<span class="lab">いつやる？</span>${dates(x.id, x.rep ? '' : '日付なし')}`,
          '期限切れ': () => `${x.kl || x.rep ? '' : `<span class="lab">期限を延ばす</span>${dates(x.id, '', 'due')}`}<span class="lab">いつやる？</span>${dates(x.id)}`
        }[tidy]()}<div class="${tidy === 'Inbox' ? 'g2' : 'g3'}" style="margin-top:28px">${tidy === 'Inbox' ? '' : `<button class="btn" data-a="done" data-v="${id}">完了</button>`}<button class="btn" data-a="skip" data-i="${id}">スキップ</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button></div></div>`;
      } else b = `<ul class="card">${q.map((x) => (sel ? `<li class="row pick${sel.has(x.id) ? ' on' : ''}"><button class="b" style="padding-left:0" data-a="tick" data-v="${E(x.id)}" aria-pressed="${sel.has(x.id)}"><span class="chk" style="flex:none"><i>${ic('ok')}</i></span><span style="flex:1;overflow-wrap:anywhere">${E(x.t)}${sub(x) ? `<small>${sub(x)}</small>` : ''}</span></button></li>` : row(x))).join('')}</ul>`;
      return top('整理', '', tot ? `あと${tot}件だモ〜〜` : 'すっきりしたモ〜〜') + (M.at && M.peak ? gauge(M.peak - tot, M.peak, '整理の進み') : '') + `<div class="stk">${seg}${bar}</div>` + b;
    },
    リスト() {
      if (M.list) {
        const a = live().filter((x) => x.where === M.list), n = E(name(M.list));
        return banner() + `<div class="top" style="align-items:center"><button class="plain" data-a="list" data-v="" style="flex:1;display:flex;align-items:center;margin:8px 0 0 -8px">${ic('back')}リスト</button>${tools()}</div><div style="padding:4px 4px 16px"><h1>${n}</h1></div>` + (a.length ? `<ul class="card">${a.map((x) => row(x)).join('')}</ul>` : '<div class="card none">まだ何もないモ〜〜</div>') + `<button class="btn" style="margin-top:14px" data-a="sheet" data-v="add" data-w="${E(M.list)}">追加</button>`;
      }
      const kept = live().filter((x) => M.lists.some((l) => l.i === x.where && l.n !== 'メモ')), x = kept[num(M.T) / 864e5 % (kept.length || 1)];
      const say = !x ? 'とっておきたいこと、教えてモ〜〜' : `「${E(x.t)}」${['近場', '旅行'].includes(name(x.where)) ? 'に行きたいって言ってたモ〜〜' : '、覚えているモ〜〜'}`;
      return top('リスト', '', say) + `<input type="search" id="q" aria-label="リストとタスクを探す" placeholder="リストとタスクを探す" autocomplete="off"><div id="res"></div><div id="ls"><ul class="card">${M.lists.map((l) => link(E(l.n), cnt(live().filter((y) => y.where === l.i)), 'list', l.i)).join('')}</ul><button class="btn" style="margin-top:14px" data-a="sheet" data-v="newlist">新しいリスト</button></div>`;
    },
    精算() {
      const a = live().filter((x) => x.where === 'pay'), who = M.by === 'who', of = (d) => a.filter((x) => (x.dir || '') === d), s = (l) => l.filter((x) => !x.done).reduce((t, x) => t + (x.amt || 0), 0);
      const one = (x, t, small) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.who || x.t)}の精算を済みにする`)}<button class="b" data-a="sheet" data-v="${x.who ? 'pay' : 'task'}" data-i="${E(x.id)}"><span><span class="t">${E(t)}</span>${small ? `<small>${small}</small>` : ''}</span>${x.who ? `<span class="amt">${yen(x.amt)}</span>` : ''}</button></li>`;
      const at = (x) => (x.reg ? `${+x.reg.slice(5, 7)}/${+x.reg.slice(8)}` : ''), dot = (...l) => l.filter(Boolean).join('・');
      const sect = (t, sum, rows) => (rows ? `<section><h2>${t}<span class="sum">${sum}</span></h2><ul class="card">${rows}</ul></section>` : '');
      const box = (d) => sect(DIR[d], yen(s(of(d))), of(d).map((x) => one(x, x.who, dot(E(x.what), at(x)))).join(''));
      /* 人ごと：もらう分からはらう分を引いた、その人との残り。大きい順 */
      const net = (n) => s(of('請求').filter((x) => x.who === n)) - s(of('支払い').filter((x) => x.who === n));
      const people = () => [...new Set(a.filter((x) => x.who).map((x) => x.who))].map((n) => [n, net(n)]).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).map(([n, v]) => {
        const l = a.filter((x) => x.who === n), un = l.some((x) => !x.done && x.amt == null);
        return sect(E(n), v ? `${v > 0 ? 'もらう' : 'はらう'} ${yen(Math.abs(v))}` : un ? '未定' : '0円', l.map((x) => one(x, x.what || DIR[x.dir], dot(x.what && DIR[x.dir], at(x)))).join(''));
      }).join('');
      return top('精算', '', cnt(a) ? `あと${cnt(a)}件だモ〜〜` : '全部すんだモ〜〜') + (a.length ? `<div class="sw" style="--at:${who ? 1 : 0}"><b></b>${[['dir', 'もらう・はらう'], ['who', '人ごと']].map(([v, t]) => `<button data-a="by" data-v="${v}" aria-pressed="${M.by === v}">${t}</button>`).join('')}</div>` : '') + (who ? people() : box('請求') + box('支払い')) + sec('そのほか', '', of('').map((x) => one(x, x.t, at(x))).join('')) + `<button class="btn go" style="margin-top:24px" data-a="sheet" data-v="pay">記録する</button>`;
    }
  };

  /* ---- 下から出る画面 ---- */
  const one = (i) => (String(i).includes(',') ? null : find(i));
  /** now=1（タスクの画面）では、いま決まっている日を緑で見せる */
  const dates = (i, no, f = 'plan', now = 0) => {
    const x = one(i), cur = now && x && x.where === 'my' ? x[f] || '' : '', on = (v) => (cur && cur === v ? ' aria-pressed="true"' : ''), far = cur > day(1);
    const skip = !now && x && f === 'plan' && x.plan === M.T && x.where === 'my', id = E(i), n = 3 - (skip ? 1 : 0) + (no ? 1 : 0);
    const b = (v, t) => `<button class="btn" data-a="plan" data-f="${f}" data-i="${id}" data-v="${v}"${v && on(v)}>${t}</button>`;
    return `<div class="${n === 4 ? 'g2 d' : n === 3 ? 'g3' : 'g2'}">${skip ? '' : b(M.T, '今日')}${b(day(1), '明日')}<button class="btn" data-a="sheet" data-v="${f === 'due' ? 'ddate' : 'date'}" data-i="${id}"${far ? ' aria-pressed="true"' : ''}>${far ? md(cur) : '選ぶ'}</button>${no ? b('', no) : ''}</div>`;
  };
  const err = '<p class="err" id="er" role="alert"></p>';
  /** どこに入れるか。追加と精算の両方に同じ並びで出し、行き来できるようにする */
  const kinds = (w) => {
    const o = !['inbox', 'my', 'pay'].includes(w), m = memo() || (M.lists[0] || {}).i;
    return `<div class="kind">${[['inbox', 'Inbox', 'tidy'], ['my', 'タスク', 'today'], ...(m ? [[o ? w : m, 'リスト', 'list']] : [])].map(([v, t, i]) => `<button class="btn" ${w === 'pay' ? `data-a="sheet" data-v="add" data-w="${E(v)}"` : `data-a="where" data-v="${E(v)}"`} aria-pressed="${w === v}">${ic(i)}${t}</button>`).join('')}<button class="btn" data-a="sheet" data-v="pay" aria-pressed="${w === 'pay'}">${ic('yen')}精算</button></div>`;
  };
  /** 追加の下半分。ここだけ描き直せば、書いている欄とキーボードはそのまま動かない */
  const addOpts = () => {
    const w = M.sh.w, o = !['inbox', 'my'].includes(w), dl = M.sh.dl;
    const chip = (a, v, t, on) => `<button data-a="${a}" data-v="${E(v)}" aria-pressed="${on}">${t}</button>`;
    return `${kinds(w)}
${o ? `<div class="chips">${M.lists.map((l) => chip('where', l.i, E(l.n), w === l.i)).join('')}</div>`
    : `<div class="chips">${w === 'my' ? [[M.T, '今日'], [day(1), '明日'], ['', '日付なし']].map(([v, t]) => chip('aplan', v, t, M.sh.plan === v)).join('') : ''}${chip('dl', '', '期限', dl != null)}</div>`}
${!o && dl != null ? `<div class="fld due"><label>期限<input id="ddl" type="date" min="${M.T}" value="${E(dl)}"></label></div>` : ''}`;
  };
  const S = {
    task(x) {
      const id = E(x.id), l = x.where !== 'my', d = M.drafts['task' + x.id], f = d || { t: x.t, due: x.due || '' }, u = sub(x);
      const end = `<button class="btn" data-a="done" data-v="${id}">${x.done ? '戻す' : '完了'}</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button>`;
      if (x.bad || x.where === 'pay') return [x.t, `<p>${x.bad ? '日付が読めないので、' : ''}中身は Google タスクで直してほしいモ〜〜</p><div class="g2" style="margin-top:14px">${end}</div>`];
      const why = x.kl ? 'K-LMS の課題なので、名前と期限は変えられません。' : x.rep ? 'くり返しのタスクなので、名前と期限は Google タスクで変えます。' : '';
      return [x.t, `${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}<span class="lab">いつやる？</span>${dates(x.id, x.rep ? '' : x.plan ? 'やる日を外す' : l ? '日付なし' : '', 'plan', 1)}
${why ? `<p class="meta" style="margin-top:18px">${why}</p>` : `<div class="fld" style="margin-top:20px"><label>名前<input id="tn" autocomplete="off" maxlength="500" value="${E(f.t)}"></label><label>期限<input id="td" type="date" value="${E(f.due)}"></label></div>`}${err}
<div class="g3" style="margin-top:14px"><button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${x.rep ? ' disabled' : ''}>リストへ</button>${end}</div>${why ? '' : `<div class="foot"><button class="btn go" data-a="save" data-i="${id}">保存</button></div>`}`];
    },
    date(x, i, due) {
      const n = i.split(',').length;
      return [due ? '期限を延ばす' : '日付を選ぶ', `<p>${n > 1 ? n + '件まとめて' : E(x.t)}</p>${!due && M.sel ? `<div style="margin-top:14px">${dates(i, '日付なし')}</div>` : ''}<label class="lab" for="dt">${due ? '新しい期限' : 'やる日'}</label><input type="date" id="dt" min="${M.T}" value="${x && n < 2 && x.plan > M.T ? x.plan : day(2)}">${err}<button class="btn go" style="margin-top:18px" data-a="plandt" data-f="${due ? 'due' : 'plan'}" data-i="${E(i)}">この日にする</button>`];
    },
    ddate: (x, i) => S.date(x, i, 1),
    pick(x, i) {
      const n = i.split(',').length, h = n < 2 && M.lists.find((l) => l.i === x.hint);
      return ['どのリスト？', `<p style="margin-bottom:14px">${n > 1 ? n + '件まとめて' : E(x.t)}</p>${h ? `<button class="btn go" style="margin-bottom:10px" data-a="to" data-i="${E(i)}" data-v="${E(h.i)}">${E(h.n)}</button>` : ''}<div class="g2">${M.lists.map((l) => `<button class="btn" data-a="to" data-i="${E(i)}" data-v="${E(l.i)}">${E(l.n)}</button>`).join('')}</div><button class="btn" style="margin-top:10px" data-a="sheet" data-v="newlist" data-i="${E(i)}">新しいリスト</button>`];
    },
    newlist: (x, i) => ['新しいリスト', `<label class="lab" for="nl">リストの名前</label><input id="nl" maxlength="30" autocomplete="off">${err}<button class="btn go" style="margin-top:14px" data-a="mklist" data-i="${E(i || '')}">作る</button>`],
    add: () => ['追加', `<textarea id="ad" aria-label="追加すること。1行に1つずつ" placeholder="牛乳を買う&#10;1行に1つずつ">${E(M.sh.text)}</textarea><div id="wt" aria-live="polite"></div>${err}<div id="ak">${addOpts()}</div><div class="foot"><button class="btn go" data-a="add">追加する</button></div>`],
    pay(x) {
      const f = M.sh.f;
      return ['精算', `<div class="sw" style="--at:${f.dir === '請求' ? 0 : 1}"><b></b>${Object.entries(DIR).map(([v, t]) => `<button data-a="dir" data-v="${v}" aria-pressed="${f.dir === v}">${t}</button>`).join('')}</div>
<label class="big-yen"><input id="amt" inputmode="numeric" autocomplete="off" aria-label="いくら" value="${E(f.put)}" placeholder="未定"><span>円</span></label>
<div class="fld"><label>だれ<input id="who" autocomplete="off" maxlength="60" value="${E(f.who)}" placeholder="はなこ"></label><label>なに<input id="what" autocomplete="off" maxlength="200" value="${E(f.what)}" placeholder="昼ごはん"></label></div>${err}${x ? '' : kinds('pay')}
<button class="btn go" style="margin-top:18px" data-a="pay" data-i="${E(x?.id || '')}">${x ? '保存' : '記録する'}</button>${x ? `<button class="btn del" style="margin-top:12px" data-a="del" data-i="${E(x.id)}">削除</button>` : ''}`];
    },
    place(x) {
      const id = E(x.id), when = `<span class="n">${md(x.d)} ${x.s}〜${x.e}</span>`, trip = x.go || x.from || x.back;
      if (!M.ask || x.a <= Date.now()) return [x.t, `<p>${when}${x.place ? '<br>' + E(x.place) : ''}</p>${x.a <= Date.now() ? '' : '<p class="meta" style="margin-top:14px">いまは、場所を変えられません。</p>'}`];
      const ask = x.k === 'unknown';
      return [ask ? '場所はどこモ〜〜？' : x.t, `<p>${ask ? E(x.t) + '<br>' : ''}${when}</p>
<label class="lab" for="pl">駅やお店の名前</label><input id="pl" autocomplete="off" maxlength="100" value="${E(M.drafts['place' + x.id] ?? (x.k === 'place' ? x.place : ''))}" placeholder="下北沢駅">${err}<div id="opt"></div><button class="btn go" style="margin-top:12px" data-a="place" data-i="${id}">この場所にする</button>
<div class="g2" style="margin-top:22px">${[['home', '家'], ['online', 'オンライン'], ['none', '移動なし'], ['undecided', 'まだ未定']].map(([k, v]) => `<button class="btn" data-a="place" data-i="${id}" data-v="${k}">${v}</button>`).join('')}</div>
${trip ? `<span class="lab">行き帰り</span><ul class="card">${[['行き', 'from'], ['帰り', 'back']].map(([t, k]) => link(t, E(x[k] || '自動'), 'sheet', 'trip:' + k + ':' + x.id)).join('')}</ul>` : ''}`];
    },
    trip(x) {
      const k = M.sh.k, go = k === 'from', cur = x[k];
      return [(go ? '行き' : '帰り') + 'を変える', `<p>${E(x.t)}</p><div style="display:grid;gap:10px;margin-top:16px">${[['auto', '自動'], ['home', go ? '家から' : '家へ']].map(([v, t]) => `<button class="btn" data-a="trip" data-i="${E(x.id)}" data-v="${v}" aria-pressed="${v === 'auto' ? !cur : cur === '家'}">${t}</button>`).join('')}</div><label class="lab" for="pl">${go ? '別の場所から' : '別の場所へ'}</label><input id="pl" autocomplete="off" maxlength="100" value="${E(cur && cur !== '家' ? cur : '')}" placeholder="駅やお店の名前">${err}<div id="opt"></div><button class="btn go" style="margin-top:12px" data-a="trip" data-i="${E(x.id)}">この場所にする</button>`];
    },
    hist: () => ['さっきの操作', M.hist.length ? `<button class="btn go" data-a="undo" data-v="0"><small>${E(M.hist[0].t)}</small>元に戻す</button>${M.hist.length > 1 ? `<span class="lab">その前</span><ul class="card">${M.hist.slice(1, 8).map((h) => `<li class="row p"><div class="b"><span class="n">${E(h.t)}</span></div></li>`).join('')}</ul>` : ''}` : '<p>戻すものはないモ〜〜</p>'],
    more: () => ['そのほか', `<ul class="card">${link('Google タスクを開く', '', 'gt', '')}${link('使い方', '', 'sheet', 'help')}</ul>`],
    streak: () => {
      const { on, n } = streak(), w = (new Date(num(M.T)).getUTCDay() + 6) % 7;
      return ['', `<div class="fest">${vx(on ? 'joy' : 'wow')}<p class="huge">${n}<small>日れんぞく</small></p><div class="week">${[...'月火水木金土日'].map((t, k) => { const d = day(k - w), y = M.days.includes(d); return `<span class="${y ? 'on' : ''}${d === M.T ? ' now' : ''}">${t}<i>${y ? ic('ok') : ''}</i></span>`; }).join('')}</div><p>${on ? 'また明日も会いたいモ〜〜' : n ? `今日1つ終わらせると、${n + 1}日だモ〜〜` : '1つ終わらせて、始めるモ〜〜'}</p></div>`];
    },
    help: () => ['使い方', `<div class="card" style="padding:4px 18px 14px">${[['今日', '丸を押すと完了。名前を押すと、日付や期限を変えられます。'], ['整理', 'たまったものを1件ずつ片づけます。カードを右に払うと「今日」、左に払うと「スキップ」。一覧で選んで、まとめて動かすこともできます。'], ['リスト', '行きたい所やほしい物を、とっておく場所です。'], ['精算', 'もらうお金と、はらうお金を記録します。金額は、決まっていなければ空のままで大丈夫です。'], ['＋', 'どの画面からでも追加できます。「今日 牛乳を買う」のように書くと、今日のタスクに入ります。「明日 」も使えます。'], ['↩', '押しまちがえたら右上のこのボタン。タブを移っても、開き直しても、その日のうちは戻せます。'], ['話して追加', 'トークのマイクで話すと、用件ごとに分けて Inbox に入れます。']].map(([a, b]) => `<p style="margin-top:12px"><b>${a}</b><br><span class="n">${b}</span></p>`).join('')}</div>`]
  };
  return { M, V, S, G, E, ic, cnt, rest, TIDY, addOpts, sub, row, score, DIR, vx, streak, fin, live, late, find, name, day, dayOf, hm, md, dn, diff, yen };
})();
