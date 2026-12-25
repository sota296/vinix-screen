/* 1枚画面の見た目（SPEC-006）。中身 M を受け取って HTML を返すだけで、何も変えない。 */
window.View = (() => {
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const pad = (n) => String(n).padStart(2, '0');
  /* 日付は、どこにいても日本の日付で数える */
  const jst = (ms) => new Date(ms + 324e5), iso = (d) => d.toISOString().slice(0, 10);
  const dayOf = (ms) => iso(jst(ms)), hm = (ms) => { const d = jst(ms); return d.getUTCHours() + ':' + pad(d.getUTCMinutes()); };
  const M = { T: dayOf(Date.now()), items: [], evs: [], lists: [], ask: false, hist: [], tab: '今日', tidy: 'Inbox', list: null, skip: [], sel: null, mode: 'one', all: false, sh: null, drafts: {}, offline: false, loading: true, at: 0, waiting: 0, stop: '' };
  const num = (s) => Date.parse(s + 'T00:00:00Z'), diff = (s) => Math.round((num(s) - num(M.T)) / 864e5), day = (n) => iso(new Date(num(M.T) + n * 864e5));
  const md = (s) => { const d = new Date(num(s)); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'日月火水木金土'[d.getUTCDay()]})`; };
  const dn = (s) => ({ 0: '今日', 1: '明日' }[diff(s)] ?? md(s));
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`, yen = (n) => (n == null ? '金額は未定' : n.toLocaleString('ja-JP') + '円');
  const name = (w) => ({ my: 'タスク', inbox: 'Inbox', pay: '精算' }[w] || (M.lists.find((l) => l.i === w) || {}).n || 'リスト');
  const memo = () => (M.lists.find((l) => l.n === 'メモ') || {}).i;
  const find = (i) => M.items.find((x) => x.id === i) || M.evs.find((x) => x.id === i);

  /* ---- 仕分け ---- */
  const live = () => M.items.filter((x) => !x.done || x.hold), my = () => live().filter((x) => x.where === 'my');
  const late = (x) => x.late || (x.plan && x.plan < M.T ? [1 - diff(x.plan), 0] : null);
  const by = (f) => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
  const G = {
    due: () => my().filter((x) => x.due === M.T).sort(by((x) => (x.time || '99').padStart(5, '0'))),
    plan: () => my().filter((x) => x.plan === M.T && x.due !== M.T && !late(x)),
    soon: () => my().filter((x) => { const s = [x.due, x.plan].filter((v) => v && v > M.T).sort()[0]; return s && diff(s) <= 3 && x.due !== M.T && x.plan !== M.T && !late(x) && !(x.due && x.due < M.T); }).sort(by((x) => [x.due, x.plan].filter((v) => v && v > M.T).sort()[0])),
    'Inbox': () => live().filter((x) => x.where === 'inbox'),
    '日付なし': () => my().filter((x) => !x.due && !x.plan && !x.bad),
    '遅延': () => my().filter((x) => late(x) && !(x.due && x.due <= M.T)).sort((a, b) => late(b)[0] - late(a)[0]),
    '期限切れ': () => my().filter((x) => x.due && x.due < M.T && !(x.plan && (x.plan > M.T || (x.plan === M.T && !late(x))))).sort(by((x) => x.due))
  };
  const cnt = (a) => a.filter((x) => !x.done).length, TIDY = ['Inbox', '日付なし', '遅延', '期限切れ'];
  const sub = (x) => {
    if (x.bad) return '日付が読めません';
    const a = [], l = late(x);
    if (x.due) a.push(x.due < M.T ? `<span class="red">期限 ${md(x.due)}</span>` : x.due === M.T ? (x.time ? `<span class="red">${x.time}まで</span>` : '') : `期限 ${dn(x.due)}${x.time ? ' ' + x.time : ''}`);
    if (x.plan && x.plan > M.T) a.push(`${dn(x.plan)}にやる`);
    if (l) a.push(`${x.plan < M.T ? md(x.plan) + 'の予定、' : 'やると決めて'}${l[0]}日目${l[1] ? '以上' : ''}`);
    return a.filter(Boolean).join('、');
  };
  const row = (x, s0 = sub(x)) => {
    const s = [s0, Net.pending(x.id) && '<span class="sv">保存中</span>'].filter(Boolean).join('、');
    return `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}"><button class="chk" data-a="done" data-v="${E(x.id)}" aria-label="${E(x.t)}を${x.done ? '未完了に戻す' : '完了にする'}"><i>${ic('ok')}</i></button><button class="b" data-a="sheet" data-v="task" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span>${s ? `<small>${s}</small>` : ''}</span></button></li>`;
  };
  const link = (t, n, a, v, cls = '') => `<li class="row p"><button class="b" data-a="${a}" data-v="${E(v)}"><span class="${cls}">${t}</span>${n !== '' ? `<span class="n">${n}</span>` : ''}${ic('r')}</button></li>`;
  const sec = (h, n, rows, red) => (rows ? `<section><h2${red ? ' class="red"' : ''}>${h}${n !== '' ? `<span>${n}件</span>` : ''}</h2><ul class="card">${rows}</ul></section>` : '');
  const banner = () => {
    const say = M.stop || (M.offline && `つながらないモ〜〜。${M.at ? hm(M.at) + ' の内容を出しています。' : ''}${M.waiting ? `まだ送れていない操作が${M.waiting}件あります。` : ''}`);
    return say ? `<div class="off" role="alert"><span>${say}</span><button class="plain" data-a="online">つなぎ直す</button></div>` : '';
  };
  const top = (t, p, say) => `${banner()}<div class="top"><div>${p ? `<p>${p}</p>` : ''}<h1>${t}</h1><p class="say">${say}</p></div></div>`;

  const V = {
    今日() {
      const now = Date.now(), d = G.due(), p = G.plan(), l = G['遅延'](), o = G['期限切れ'](), nd = cnt(d), np = cnt(p) + cnt(l), ev = M.evs, blank = M.loading && !M.at;
      const say = M.loading ? '新しくしているモ〜〜' : nd + np ? `${[nd && `<span class="now">期限${nd}件</span>`, np && `<span class="now">実施${np}件</span>`].filter(Boolean).join('、')}<span class="now">だモ〜〜</span>` : '<span class="now">今日の分は、</span><span class="now">全部終わったモ〜〜</span>';
      const past = (x) => x.z <= now;
      const er = (x, w) => { const ask = !past(x) && x.k === 'unknown'; return `<li class="row p${past(x) ? ' dim' : ''}"><button class="b" data-a="sheet" data-v="place" data-i="${E(x.id)}"><span class="tm">${x.s}</span><span style="flex:1">${E(x.t)}<small${ask ? ' class="ask"' : ''}>${w && x.d !== M.T ? (x.place || x.go || ask || x.k === 'undecided' ? '明日、' : '明日') : ''}${past(x) ? E(x.place) : ask ? '場所はどこモ〜〜？' : x.k === 'undecided' ? '場所は未定' : E(x.place) + (x.go ? `${x.place ? '、' : ''}${w ? '<b>' : ''}${x.go}に出発${w ? '</b>' : ''}` : '')}</small></span>${ic('r')}</button></li>`; };
      const next = ev.find((x) => x.d === M.T && x.a > now) || ev.find((x) => x.d === day(1));
      const evs = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n, ev.filter((x) => x.d === day(n) && x !== next && !past(x))]).filter((a) => a[1].length);
      const fin = M.items.filter((x) => x.done && !x.hold && x.where !== 'pay').sort(by((x) => String(x.done).padStart(5, '0'))), ps = M.all ? p : p.slice(0, 5);
      return top('今日', `${+M.T.slice(5, 7)}月${+M.T.slice(8)}日 ${'日月火水木金土'[new Date(num(M.T)).getUTCDay()]}曜日`, say) + (blank ? '<div class="card"><div class="sk" style="width:62%"></div><div class="sk" style="width:44%"></div><div class="sk" style="width:55%"></div></div>' :
        (next ? `<ul class="card" aria-label="次の予定">${er(next, 1)}</ul>` : '') +
        sec('本日期限', nd, d.map((x) => row(x)).join(''), 1) +
        sec('本日実施', np, ps.map((x) => row(x)).join('') + (p.length > ps.length ? `<li class="row p"><button class="b" data-a="all"><span class="ask" style="color:var(--go)">残り${p.length - 5}件を表示</span></button></li>` : '') + (l.length ? link(`遅延が${cnt(l)}件`, '', 'tidy', '遅延') : '')) +
        (o.length ? `<section><h2>期限切れ<span>${cnt(o)}件</span></h2><ul class="card">${link(E(o[0].t) + (o.length > 1 ? ` ほか${o.length - 1}件` : ''), '', 'tidy', '期限切れ')}</ul></section>` : '') +
        (evs.length ? `<section><h2>ほかの予定</h2>${evs.map(([n, a], i) => `<h3 class="lab" style="margin-top:${i ? 16 : 0}px">${n > 1 ? md(day(n)) : n ? '明日' : '今日'}</h3><ul class="card">${a.map((x) => er(x)).join('')}</ul>`).join('')}</section>` : '') +
        sec('3日以内', cnt(G.soon()), G.soon().map((x) => row(x)).join('')) +
        (ev.some((x) => x.d === M.T && past(x)) ? `<section><h2>終わった予定</h2><ul class="card">${ev.filter((x) => x.d === M.T && past(x)).map((x) => er(x)).join('')}</ul></section>` : '') +
        (fin.length ? `<section><h2>完了</h2><details class="card"><summary><span>今日終わったもの</span><span class="n" style="flex:none">${fin.length}件</span>${ic('r')}</summary><ul>${fin.map((x) => row(x, E(x.done) + 'に完了')).join('')}</ul></details></section>` : '') +
        `<section><h2>そのほか</h2><ul class="card">${link('Google タスクを開く', '', 'gt', '')}${link('さっきの操作を取り消す', M.hist.length || '', 'sheet', 'hist')}${link('使い方', '', 'sheet', 'help')}</ul></section>`);
    },
    整理() {
      const { tidy, sel, mode, skip } = M, tot = TIDY.reduce((s, k) => s + cnt(G[k]()), 0);
      let q = G[tidy](), b;
      const seg = `<div class="seg">${TIDY.map((k) => `<button data-a="tidy" data-v="${k}" aria-pressed="${k === tidy}">${k}<span>${cnt(G[k]())}</span></button>`).join('')}</div>`;
      const bar = q.length && mode === 'list' ? `<div class="bar"><button class="plain" data-a="mode">1件ずつ見る</button><button class="plain" data-a="select">${sel ? '選択をやめる' : '選択'}</button></div>${sel ? `<div class="bar"><span class="meta">${sel.size}件を選択中</span><button class="plain" data-a="selall">全部選ぶ</button></div>` : ''}` : '';
      if (mode === 'one') q = q.filter((x) => !x.done);
      if (!q.length) b = `<div class="card none">${M.loading && !M.at ? '読んでいるモ〜〜' : tidy === 'Inbox' ? 'Inbox は空っぽだモ〜〜' : tidy + 'はないモ〜〜'}</div>`;
      else if (mode === 'one') {
        const x = [...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)][0], u = sub(x), id = E(x.id), hint = M.lists.find((l) => l.i === x.hint), mm = memo();
        const m = mm ? `<button class="btn" data-a="to" data-i="${id}" data-v="${E(mm)}">メモ</button>` : '';
        const li = (hint ? `<button class="btn go" data-a="to" data-i="${id}" data-v="${E(hint.i)}">${E(hint.n)}</button>` : '') + m + `<button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${hint && m ? '' : ` style="grid-column:span ${hint || m ? 2 : 3}"`}>${hint ? 'ほか' : 'リストを選ぶ'}</button>`;
        const lst = `<span class="lab">リスト化</span><div class="g3">${li}</div>`;
        b = `<div class="card one"><div class="bar" style="margin:-8px 0 0"><span class="meta">残り${q.length}件</span><button class="plain" data-a="mode">一覧で見る</button></div><div class="ttl"><p class="big">${E(x.t)}</p>${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}</div>${{
          'Inbox': () => `<span class="lab">タスク化（いつやる？）</span>${dates(x.id, '日付なし')}${lst}`,
          '日付なし': () => `<span class="lab">いつやる？</span>${dates(x.id)}${lst}`,
          '遅延': () => `<span class="lab">いつやる？</span>${dates(x.id, x.rep ? '' : '日付なし')}`,
          '期限切れ': () => `${x.kl || x.rep ? '' : `<span class="lab">期限を延ばす</span>${dates(x.id, '', 'due')}`}<span class="lab">期限はそのまま、やる日を決める</span>${dates(x.id)}`
        }[tidy]()}<div class="${tidy === 'Inbox' ? 'g2' : 'g3'}" style="margin-top:22px">${tidy === 'Inbox' ? '' : `<button class="btn" data-a="done" data-v="${id}">完了</button>`}<button class="btn" data-a="skip" data-i="${id}">スキップ</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button></div></div>`;
      } else b = `<ul class="card">${q.map((x) => (sel ? `<li class="row pick${sel.has(x.id) ? ' on' : ''}"><button class="b" style="padding-left:0" data-a="tick" data-v="${E(x.id)}" aria-pressed="${sel.has(x.id)}"><span class="chk" style="flex:none"><i>${ic('ok')}</i></span><span style="flex:1;overflow-wrap:anywhere">${E(x.t)}${sub(x) ? `<small>${sub(x)}</small>` : ''}</span></button></li>` : row(x))).join('')}</ul>`;
      return top('整理', '', tot ? `<span class="now">Inbox と期限切れで${cnt(G.Inbox()) + cnt(G['期限切れ']())}件だモ〜〜</span>` : 'すっきりしたモ〜〜') + `<div class="stk">${seg}${bar}</div>` + b + `<ul class="card" style="margin-top:28px">${link('さっきの操作を取り消す', M.hist.length || '', 'sheet', 'hist')}</ul>`;
    },
    リスト() {
      if (M.list) {
        const a = live().filter((x) => x.where === M.list), n = E(name(M.list));
        return banner() + `<button class="plain" data-a="list" data-v="" style="display:flex;align-items:center;margin:8px 0 0 -8px">${ic('back')}リスト</button><div style="padding:4px 4px 16px"><h1>${n}</h1></div>` + (a.length ? `<ul class="card">${a.map((x) => row(x)).join('')}</ul>` : '<div class="card none">まだ何もないモ〜〜</div>') + `<button class="btn" style="margin-top:14px" data-a="sheet" data-v="add" data-w="${E(M.list)}">「${n}」に追加</button>`;
      }
      const kept = live().filter((x) => M.lists.some((l) => l.i === x.where && l.n !== 'メモ')), x = kept[num(M.T) / 864e5 % (kept.length || 1)];
      const say = !x ? 'とっておきたいこと、教えてモ〜〜' : `「${E(x.t)}」${['近場', '旅行'].includes(name(x.where)) ? 'に行きたいって言ってたモ〜〜' : '、覚えているモ〜〜'}`;
      return top('リスト', 'とっておきたいこと', say) + `<input type="search" id="q" aria-label="リストとタスクを探す" placeholder="リストとタスクを探す" autocomplete="off"><div id="res"></div><div id="ls"><ul class="card">${M.lists.map((l) => link(E(l.n), cnt(live().filter((y) => y.where === l.i)), 'list', l.i)).join('')}</ul><button class="btn" style="margin-top:14px" data-a="sheet" data-v="newlist">新しいリスト</button></div>`;
    },
    精算() {
      const a = live().filter((x) => x.where === 'pay'), of = (d) => a.filter((x) => (x.dir || '') === d), s = (d) => of(d).filter((x) => !x.done).reduce((t, x) => t + (x.amt || 0), 0);
      const r = (d) => of(d).map((x) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}"><button class="chk" data-a="done" data-v="${E(x.id)}" aria-label="${E(x.who || x.t)}の精算を済みにする"><i>${ic('ok')}</i></button><button class="b" data-a="sheet" data-v="${x.who ? 'pay' : 'task'}" data-i="${E(x.id)}"><span><span class="t">${E(x.who || x.t)}</span><small>${E(x.what)}${Net.pending(x.id) ? `${x.what ? '、' : ''}<span class="sv">保存中</span>` : ''}</small></span>${x.who ? `<span style="flex:none;font-weight:600">${yen(x.amt)}</span>` : ''}</button></li>`).join('');
      return top('精算', 'お金のやりとり', cnt(a) ? `残りは${cnt(a)}件だモ〜〜` : '全部すんだモ〜〜') + `<div class="card money"><div><small>請求（もらう）</small><b>${yen(s('請求'))}</b></div><div><small>支払い（はらう）</small><b>${yen(s('支払い'))}</b></div></div>` + ['請求', '支払い'].map((d) => sec(d, cnt(of(d)), r(d))).join('') + sec('そのほか', cnt(of('')), r('')) + '<button class="btn go" style="margin-top:20px" data-a="sheet" data-v="pay">精算を記録する</button>';
    }
  };

  /* ---- 下から出る画面 ---- */
  const one = (i) => (String(i).includes(',') ? null : find(i));
  const dates = (i, no, f = 'plan') => {
    const x = one(i), skip = x && f === 'plan' && x.plan === M.T && x.where === 'my', id = E(i), n = 3 - (skip ? 1 : 0) + (no ? 1 : 0);
    return `<div class="${n === 4 ? 'g2 d' : n === 3 ? 'g3' : 'g2'}">${skip ? '' : `<button class="btn" data-a="plan" data-f="${f}" data-i="${id}" data-v="${M.T}">今日</button>`}<button class="btn" data-a="plan" data-f="${f}" data-i="${id}" data-v="${day(1)}">明日</button><button class="btn" data-a="sheet" data-v="${f === 'due' ? 'ddate' : 'date'}" data-i="${id}">選ぶ</button>${no ? `<button class="btn" data-a="plan" data-f="${f}" data-i="${id}" data-v="">${no}</button>` : ''}</div>`;
  };
  const err = '<p class="err" id="er" role="alert"></p>';
  const S = {
    task(x) {
      const id = E(x.id), l = x.where !== 'my', d = M.drafts['task' + x.id], f = d || { t: x.t, due: x.due || '' }, u = sub(x);
      const end = `<button class="btn" data-a="done" data-v="${id}">${x.done ? '戻す' : '完了'}</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button>`;
      if (x.bad || x.where === 'pay') return [x.t, `<p>${x.bad ? '日付が読めないので、' : ''}中身は Google タスクで直してほしいモ〜〜</p><div class="g2" style="margin-top:14px">${end}</div>`];
      const why = x.kl ? 'K-LMS の課題なので、名前と期限は変えられません。' : x.rep ? 'くり返しのタスクなので、名前と期限は Google タスクで変えます。' : '';
      return [x.t, `${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}${d ? '<p class="meta">書きかけがあります。まだ保存していません。</p>' : ''}<span class="lab">${l ? 'タスク化（いつやる？）' : 'やる日'}</span>${dates(x.id, x.rep ? '' : x.plan ? 'やる日を外す' : l ? '日付なし' : '')}
${why ? `<p class="meta" style="margin-top:18px">${why}</p>` : `<span class="lab">書きかえる</span><div class="fld"><label>名前<input id="tn" autocomplete="off" maxlength="500" value="${E(f.t)}"></label><label>期限<input id="td" type="date" value="${E(f.due)}"></label></div>`}${err}
<div class="g3" style="margin-top:14px"><button class="btn" data-a="sheet" data-v="pick" data-i="${id}"${x.rep ? ' disabled' : ''}>リスト化</button>${end}</div>${why ? '' : `<div class="foot"><button class="btn go" data-a="save" data-i="${id}">書きかえを保存</button></div>`}`];
    },
    date(x, i, due) {
      const n = i.split(',').length;
      return [due ? '期限を延ばす' : '日付を選ぶ', `<p>${n > 1 ? n + '件まとめて' : E(x.t)}</p>${!due && M.sel ? `<div style="margin-top:14px">${dates(i, '日付なし')}</div>` : ''}<label class="lab" for="dt">${due ? '新しい期限' : 'やる日'}</label><input type="date" id="dt" min="${M.T}" value="${day(2)}">${err}<button class="btn go" style="margin-top:18px" data-a="plandt" data-f="${due ? 'due' : 'plan'}" data-i="${E(i)}">この日にする</button>`];
    },
    ddate: (x, i) => S.date(x, i, 1),
    pick(x, i) {
      const n = i.split(',').length, h = n < 2 && M.lists.find((l) => l.i === x.hint);
      return ['どのリスト？', `<p style="margin-bottom:14px">${n > 1 ? n + '件まとめて' : E(x.t)}</p>${h ? `<button class="btn go" style="margin-bottom:10px" data-a="to" data-i="${E(i)}" data-v="${E(h.i)}">${E(h.n)}</button>` : ''}<div class="g2">${M.lists.map((l) => `<button class="btn" data-a="to" data-i="${E(i)}" data-v="${E(l.i)}">${E(l.n)}</button>`).join('')}</div><button class="btn" style="margin-top:10px" data-a="sheet" data-v="newlist" data-i="${E(i)}">新しいリスト</button>`];
    },
    newlist: (x, i) => ['新しいリスト', `<label class="lab" for="nl">リストの名前</label><input id="nl" maxlength="30" autocomplete="off">${err}<button class="btn go" style="margin-top:14px" data-a="mklist" data-i="${E(i || '')}">作る</button>`],
    add() {
      const w = M.sh.w, o = !['inbox', 'my'].includes(w), m = memo() || (M.lists[0] || {}).i;
      return ['追加', `<label class="lab" for="ad" style="margin-top:4px">1行に1つずつ書けます</label><textarea id="ad" placeholder="牛乳を買う">${E(M.sh.text)}</textarea>${err}
<span class="lab" style="margin-top:8px">入れるところ</span><div class="g3">${[['inbox', 'Inbox'], ['my', 'タスク']].concat(m ? [[o ? w : m, o && w !== m ? name(w) : memo() ? 'メモ' : name(m)]] : []).map(([v, t]) => `<button class="btn" data-a="where" data-v="${E(v)}" aria-pressed="${w === v}">${E(t)}</button>`).join('')}</div>
${o ? `<span class="lab">どのリスト？</span><div class="chips">${M.lists.map((l) => `<button data-a="where" data-v="${E(l.i)}" aria-pressed="${w === l.i}"${w === l.i ? ' style="background:var(--go);color:var(--ongo);font-weight:600"' : ''}>${E(l.n)}</button>`).join('')}</div>` : ''}
${w === 'my' ? `<span class="lab">いつやる？</span><div class="g3">${[[M.T, '今日'], [day(1), '明日'], ['', '日付なし']].map(([v, t]) => `<button class="btn" data-a="aplan" data-v="${v}" aria-pressed="${M.sh.plan === v}">${t}</button>`).join('')}</div>` : ''}
<button class="plain" style="width:100%;text-align:center;margin-top:8px" data-a="sheet" data-v="pay">お金のことは、精算に記録する</button><div class="foot"><button class="btn go" data-a="add">追加する</button></div>`];
    },
    pay(x) {
      const f = M.sh.f;
      return [x ? '精算を直す' : '精算を記録する', `<div class="g2">${[['請求', 'もらう'], ['支払い', 'はらう']].map(([v, t]) => `<button class="btn" data-a="dir" data-v="${v}" aria-pressed="${f.dir === v}">${v}（${t}）</button>`).join('')}</div>
<div class="fld" style="margin-top:16px"><label>だれ<input id="who" autocomplete="off" maxlength="60" value="${E(f.who)}" placeholder="はなこ"></label><label>何のお金<input id="what" autocomplete="off" maxlength="200" value="${E(f.what)}" placeholder="昼ごはん"></label><label>いくら<input id="amt" inputmode="numeric" autocomplete="off" value="${E(f.put)}" placeholder="未定なら空のまま"></label></div>${err}
<button class="btn go" style="margin-top:18px" data-a="pay" data-i="${E(x?.id || '')}">${x ? '直す' : '登録'}</button>${x ? `<button class="btn del" style="margin-top:10px" data-a="del" data-i="${E(x.id)}">削除</button>` : ''}`];
    },
    place(x) {
      const id = E(x.id), when = `<span class="n">${md(x.d)} ${x.s}〜${x.e}</span>`, trip = x.go || x.from || x.back;
      if (!M.ask || x.a <= Date.now()) return [x.t, `<p>${when}${x.place ? '<br>' + E(x.place) : ''}</p>${x.a <= Date.now() ? '' : '<p class="meta" style="margin-top:14px">いまは、場所を変えられません。</p>'}`];
      const ask = x.k === 'unknown';
      return [ask ? '場所はどこモ〜〜？' : x.t, `<p>${ask ? E(x.t) + '<br>' : ''}${when}</p>
<label class="lab" for="pl">駅やお店の名前</label><input id="pl" autocomplete="off" maxlength="100" value="${E(M.drafts['place' + x.id] ?? (x.k === 'place' ? x.place : ''))}" placeholder="下北沢駅">${err}<div id="opt"></div><button class="btn go" style="margin-top:12px" data-a="place" data-i="${id}">この場所にする</button>
<span class="lab">外に出ないとき</span><div class="g2">${[['home', '家'], ['online', 'オンライン']].map(([k, v]) => `<button class="btn" data-a="place" data-i="${id}" data-v="${k}">${v}</button>`).join('')}</div>
<span class="lab">外に出るけれど、移動の時間を入れないとき</span><button class="btn" data-a="place" data-i="${id}" data-v="none">移動はいらない</button>
<span class="lab">決まっていないとき</span><button class="btn" data-a="place" data-i="${id}" data-v="undecided">まだ未定</button>
${trip ? `<span class="lab">行き帰り</span><ul class="card">${[['行き', 'from'], ['帰り', 'back']].map(([t, k]) => link(t, E(x[k] || '自動'), 'sheet', 'trip:' + k + ':' + x.id)).join('')}</ul>` : ''}`];
    },
    trip(x) {
      const k = M.sh.k, go = k === 'from', cur = x[k];
      return [(go ? '行き' : '帰り') + 'を変える', `<p>${E(x.t)}</p><div style="display:grid;gap:10px;margin-top:16px">${[['auto', '自動'], ['home', go ? '家から' : '家へ']].map(([v, t]) => `<button class="btn" data-a="trip" data-i="${E(x.id)}" data-v="${v}" aria-pressed="${v === 'auto' ? !cur : cur === '家'}">${t}</button>`).join('')}</div><label class="lab" for="pl">${go ? '別の場所から' : '別の場所へ'}</label><input id="pl" autocomplete="off" maxlength="100" value="${E(cur && cur !== '家' ? cur : '')}" placeholder="駅やお店の名前">${err}<div id="opt"></div><button class="btn go" style="margin-top:12px" data-a="trip" data-i="${E(x.id)}">この場所にする</button>`];
    },
    hist: () => ['さっきの操作', M.hist.length ? `<ul class="card">${M.hist.map((h, i) => `<li class="row p"><div class="b"><span>${E(h.t)}</span>${i ? '' : '<button class="plain" data-a="undo" data-v="0">元に戻す</button>'}</div></li>`).join('')}</ul><p class="meta" style="margin:10px 4px">新しいものから順に戻せます。画面を閉じると、この一覧は消えます。</p>` : '<p>まだ何もしていないモ〜〜</p>'],
    help: () => ['使い方', `<div class="card" style="padding:4px 18px 14px">${[['今日', '丸を押すと完了。名前を押すと、日付や期限を変えられます。'], ['整理', 'たまったものを1件ずつ片づけます。一覧で選んで、まとめて動かすこともできます。'], ['リスト', '行きたい所やほしい物を、とっておく場所です。'], ['精算', '請求と支払いを記録します。'], ['＋', 'どの画面からでも追加できます。'], ['話して追加', 'トークのマイクで話すと、用件ごとに分けて Inbox に入れます。']].map(([a, b]) => `<p style="margin-top:12px"><b>${a}</b><br><span class="n">${b}</span></p>`).join('')}</div>`]
  };
  return { M, V, S, G, E, ic, cnt, sub, row, live, late, find, name, day, dayOf, hm, md, dn, diff, yen };
})();
