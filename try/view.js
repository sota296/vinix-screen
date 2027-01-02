/* 1枚画面の見た目（SPEC-006）。中身 M を受け取って HTML を返すだけで、何も変えない。 */
window.View = (() => {
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
  const pad = (n) => String(n).padStart(2, '0');
  /* 日付は、どこにいても日本の日付で数える */
  const jst = (ms) => new Date(ms + 324e5), iso = (d) => d.toISOString().slice(0, 10);
  const dayOf = (ms) => iso(jst(ms)), hm = (ms) => { const d = jst(ms); return d.getUTCHours() + ':' + pad(d.getUTCMinutes()); };
  const atOf = (ms) => { const d = jst(ms); return `${iso(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const M = { yaguraLink: '', countdowns: [], notices: [], readNotices: new Set(), readMail: new Set(), T: dayOf(Date.now()), items: [], evs: [], lists: [], ask: false, hist: [], tab: '今日', memoView: 'メモ', memoSel: null, memoQ: '', tidy: '遅延', tidyOpen: false, tidyIds: null, tidyDone: [], list: null, skip: [], sel: null, mode: 'one', all: false, sh: null, drafts: {}, offline: false, loading: true, at: 0, days: [], streak: null, peak: 0, open: new Set(), openLists: new Set(), pinOpen: false, tidySeen: [], peek: null, tells: [], ti: 0, back: [], front: null, waiting: 0, stop: '', app: false, pair: false, install: false, inst: false, flt: { open: '', on: false, span: '', from: '', to: '', list: '', st: '' } };
  const num = (s) => Date.parse(s + 'T00:00:00Z'), diff = (s) => Math.round((num(s) - num(M.T)) / 864e5), day = (n) => iso(new Date(num(M.T) + n * 864e5));
  const md = (s) => { const d = new Date(num(s)); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'日月火水木金土'[d.getUTCDay()]})`; };
  const wcls = (w) => (w === 0 ? 'sun' : w === 6 ? 'sat' : '');
  const mdH = (s) => { const d = new Date(num(s)), w = d.getUTCDay(), c = wcls(w), wd = '日月火水木金土'[w]; return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${c ? `<i class="wd ${c}">${wd}</i>` : wd})`; };
  const dayHeading = (s, n) => {
    const d = new Date(num(s)), w = d.getUTCDay();
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}<span class="${wcls(w)}">${'日月火水木金土'[w]}</span>${n === 1 ? '<span>明日</span>' : ''}`;
  };
  const dn = (s) => ({ 0: '今日', 1: '明日' }[diff(s)] ?? md(s));
  const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`, yen = (n) => (n == null ? '金額は未定' : n.toLocaleString('ja-JP') + '円');
  /* 知らせ {i 絵, a 結果, t どれのことか, x 添えること, w どこから→どこへ}。絵が日付なら、カレンダーの形にする。文だけなら、うまくいかなかった知らせ。 */
  const pic2 = (i) => (i?.d ? `<i class="ni n-day" aria-hidden="true"><u>${+i.d.slice(5, 7)}月</u>${+i.d.slice(8, 10)}</i>` : `<i class="ni n-${i}" aria-hidden="true">${i === 'spin' ? '<i class="spin-place"></i>' : i === 'bad' ? '!' : ic(i)}</i>`);
  const note = (m, more) => {
    if (typeof m === 'string') { const k = m.indexOf('。'); m = { i: 'bad', a: k < 0 ? m : m.slice(0, k), t: k < 0 ? '' : m.slice(k + 1) }; }
    const s = [m.x && `<em>${E(m.x)}</em>`, m.t && E(m.t)].filter(Boolean).join('');
    const head = m.w && !more
      ? `<span class="nt1"><strong>${E(m.a)}</strong>${s ? `<small>${s}</small>` : ''}</span><span class="way">${m.w}</span>`
      : `<strong>${E(m.a)}</strong>${s ? `<small>${s}</small>` : ''}${m.w ? `<span class="way">${m.w}</span>` : ''}`;
    return `${pic2(m.i)}<span class="nt">${head}${more ? `<small class="mo">${E(more)}</small>` : ''}</span>`;
  };
  const name = (w) => ({ my: 'タスク', inbox: 'Inbox', pay: '精算' }[w] || (M.lists.find((l) => l.i === w) || {}).n || 'リスト');
  const DIR = { 請求: 'もらう', 支払い: 'はらう' };
  const memo = () => (M.lists.find((l) => l.n === 'メモ') || {}).i;
  const find = (i) => M.items.find((x) => x.id === i) || M.evs.find((x) => x.id === i);

  /* ---- 仕分け ---- */
  const live = () => M.items.filter((x) => x.where !== 'mail' && (!x.done || x.hold)), my = () => live().filter((x) => x.where === 'my');
  const late = (x) => x.late || (x.plan && x.plan < M.T ? [1 - diff(x.plan), 0] : null);
  const by = (f) => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
  const isMemoItem = (x) => !!x && !x.bad && (x.where === 'my' || x.where === 'inbox') && !x.due && !x.plan;
  M.finishing = new Map();
  const isArchItem = (x) => !!x && (x.arch === 1 || x.arch === true || (x.hold && M.finishing.get(x.id)?.arch));
  // 移動の保存は即時。印を見せる間だけ元の一覧に置く。
  const shownInArchive = (x) => M.finishing.get(x.id)?.fromArchive ?? isArchItem(x);
  const canMemoPin = (x) => isMemoItem(x) && !x.done && !x.arch;
  const canMemoArch = (x) => !!x && !x.done && !x.bad && !x.rep && !x.kl && isMemoItem(x) && !isArchItem(x) && !x.pin;
  const canMemoUnarch = (x) => !!x && !x.done && !x.bad && !x.rep && !x.kl && isMemoItem(x) && isArchItem(x);
  const canMemoDone = (x) => !!x && !x.done;
  const canMemoDel = (x) => !!x && !x.rep;
  const memoSort = (a) => {
    const base = a.filter((x) => !x.addedAt).reverse(), added = a.filter((x) => x.addedAt).sort(by((x) => x.addedAt));
    const key = (x) => (!x.at ? '' : x.at.length >= 16 ? x.at.slice(0, 16) : x.at.slice(0, 10) + 'T');
    return base.concat(added).sort((p, q) => { const kp = key(p), kq = key(q); return !kp && !kq ? 0 : !kp ? -1 : !kq ? 1 : kp < kq ? -1 : kp > kq ? 1 : 0; });
  };
  const G = {
    due: () => my().filter((x) => x.due === M.T).sort(by((x) => (x.time || '99').padStart(5, '0'))),
    plan: () => my().filter((x) => x.plan === M.T && x.due !== M.T && !late(x)),
    soon: () => my().filter((x) => { const s = [x.due, x.plan].filter((v) => v && v > M.T).sort()[0]; return s && diff(s) <= 7 && x.due !== M.T && x.plan !== M.T && !late(x) && !(x.due && x.due < M.T); }).sort(by((x) => [x.due, x.plan].filter((v) => v && v > M.T).sort()[0])),
    'メモ': () => memoSort(live().filter((x) => isMemoItem(x) && !shownInArchive(x))),
    'アーカイブ': () => memoSort(live().filter((x) => isMemoItem(x) && shownInArchive(x))),
    '遅延': () => my().filter((x) => late(x) && !(x.due && x.due <= M.T)).sort((a, b) => late(b)[0] - late(a)[0]),
    '期限切れ': () => my().filter((x) => x.due && x.due < M.T && !(x.plan && (x.plan > M.T || (x.plan === M.T && !late(x))))).sort(by((x) => x.due))
  };
  const cnt = (a) => a.filter((x) => !x.done).length, TIDY = ['遅延', '期限切れ'], rest = () => TIDY.reduce((s, k) => s + cnt(G[k]()), 0);
  const dueBadge = () => M.items.filter((x) => !x.done && x.where === 'my' && x.due && x.due <= M.T).length;
  const pastDays = (x) => {
    if (x.due && x.due < M.T) return { d: Math.max(1, -diff(x.due)), due: true };
    const l = late(x);
    if (l) return { d: x.plan && x.plan < M.T ? Math.max(1, -diff(x.plan)) : Math.max(1, l[0] - 1), due: false };
    return null;
  };
  const sub = (x, bare, flg) => {
    if (x.bad) return '日付が読めません';
    const a = [], l = late(x);
    if (x.due) a.push(x.due < M.T ? (bare ? '' : `<span class="red${flg ? ' dl' : ''}">${flg ? ic('flag') + '<i class="sr">期限 </i>' : '期限 '}${md(x.due)}</span>`) : x.due === M.T ? (bare ? '' : `<span class="tag">${x.time ? x.time + '期限' : '本日期限'}</span>`) : `${flg ? `<span class="red dl">${ic('flag')}<i class="sr">期限 </i>${dn(x.due)}${x.time ? ' ' + x.time : ''}</span>` : `期限 ${dn(x.due)}${x.time ? ' ' + x.time : ''}`}`);
    if (x.plan && x.plan > M.T) a.push(`${dn(x.plan)}にやる`);
    if (l && !bare) a.push(x.plan < M.T ? md(x.plan) + 'の予定' : `${l[0]}日目${l[1] ? '以上' : ''}`);
    return a.filter(Boolean).join('、');
  };
  /* 丸は本物のスイッチ（見えない）。iPhone では、指で押すと本体がふるえる。 */
  const checkMark = '<i><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5 11-11"/></svg></i>';
  const chk = (x, say) => {
    const effect = M.finishing.get(x.id), archive = effect?.fromArchive;
    if (effect && archive == null && x.done && x.hold) {
      return `<span class="sw-bg sw-ok hit completed" aria-hidden="true">${ic('ok')}</span><span class="chk">${checkMark}</span>`;
    }
    const bg = archive == null ? '' : `<span class="sw-bg sw-${archive ? 'unarch' : 'arch'} hit completed" aria-hidden="true">${ic(archive ? 'undo' : 'arch')}</span>`;
    return bg + `<span class="chk">${checkMark}<input type="checkbox" switch data-a="done" data-v="${E(x.id)}"${x.done ? ' checked' : ''} aria-label="${say}"></span>`;
  };
  /** 押すと iPhone がふるえるボタン。決まる瞬間だけに使う（タブや開く・閉じるには使わない）。 */
  const hx = (b) => `<span class="hx">${b}<input type="checkbox" switch tabindex="-1" aria-hidden="true"></span>`;
  const rowBadge = (x) => {
    if (x.done && !(x.hold && M.finishing.has(x.id))) return '';
    if (x.due === M.T) return `<span class="pill">${ic('clock')}${x.time ? x.time + '期限' : '本日期限'}</span>`;
    const p = pastDays(x);
    return p ? `<span class="pill-past${p.due ? '' : ' pill-past-plan'}">${p.d}日過ぎ</span>` : '';
  };
  const row = (x, s = sub(x, 1)) => `<li class="row${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.t)}を完了`)}<button class="b" data-a="sheet" data-v="task" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span>${s ? `<small>${s}</small>` : ''}</span>${rowBadge(x)}</button></li>`;
  const link = (t, n, a, v, cls = '') => `<li class="row p"><button class="b" data-a="${a}" data-v="${E(v)}"><span class="${cls}">${t}</span>${n !== '' ? `<span class="n">${n}</span>` : ''}${ic('r')}</button></li>`;
  const sec = (h, n, rows, red) => (rows ? `<section><h2${red ? ' class="red"' : ''}>${h}${n !== '' ? `<span>${n}件</span>` : ''}</h2><ul class="card">${rows}</ul></section>` : '');
  const banner = () => {
    const say = M.stop || (M.offline && `つながらないモ〜〜。${M.at ? hm(M.at) + ' の内容を出しています。' : ''}${M.waiting ? `まだ送れていない操作が${M.waiting}件あります。` : ''}`);
    const held = window.Net?.held?.();
    const notice = held ? `<div class="off" role="alert"><span>保存できなかった操作が${held}件</span><button class="plain" data-a="retryHeld">もう一度送る</button></div>` : '';
    return notice + (say ? `<div class="off" role="alert"><span>${say}</span><button class="plain" data-a="online">つなぎ直す</button></div>` : '');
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
  // 再描画で入れ替わる画像にも、読み込み開始前から対応する。
  if (typeof document !== 'undefined') {
    document.addEventListener('error', ({ target: img }) => {
      if (!img.matches?.('img.vx')) return;
      img.style.visibility = 'hidden';
      if (img.dataset.retry) { img.hidden = true; return; }
      img.dataset.retry = '1';
      setTimeout(() => {
        if (img.isConnected) img.src += '?retry=1';
      }, 350);
    }, true);
    document.addEventListener('load', ({ target: img }) => {
      if (img.matches?.('img.vx') && img.dataset.retry) img.style.visibility = '';
    }, true);
  }
  const none = (t, mood) => `<div class="card none${mood ? ' perch' : ''}">${mood ? vx(mood) : ''}<p>${t}</p></div>`;
  const gauge = (done, all, say) => `<div class="gauge" role="progressbar" aria-label="${say}" aria-valuemax="${all}" aria-valuenow="${done}"><b style="width:${done ? Math.max(done / all * 100, 4) : 0}%"></b></div>`;
  /** 連続日数。サーバーの Google タスク完了日から数え、記録開始日より前は端末の days でつなぐ。 */
  const streak = () => {
    if (M.streak) {
      const on = M.at && dayOf(M.at) === M.T ? fin().length > 0 : !!M.streak.on;
      let past = M.streak.past || 0;
      if (M.streak.reachesStart && M.streak.since && M.days.length) {
        let k = diff(M.streak.since) - 1;
        while (M.days.includes(day(k))) { past++; k--; }
      }
      return { on, n: on ? past + 1 : past };
    }
    const on = M.days.includes(M.T); let n = 0, k = on ? 0 : -1; while (M.days.includes(day(k))) { n++; k--; } return { on, n };
  };
  /* 右上：戻す・炎と連続日数・今日の進みの輪・そのほか */
  const letters = () => M.items.filter(x => x.where === 'mail' && !x.done);
  const envelope = () => {
    const n = letters().length;
    return `<button class="x envelope" data-a="mailbox" aria-label="メール 未完了${n}件">${ic('mail')}${n ? `<span class="cnt" aria-hidden="true">${n}</span>` : ''}</button>`;
  };
  const bell = () => {
    const n = M.notices.filter(x => !M.readNotices.has(x.id)).length;
    return `<button class="x bell" data-a="notices" aria-label="お知らせ${n ? ' 未読' + n + '件' : ''}">${ic('bell')}${n ? `<span class="cnt" aria-hidden="true">${n}</span>` : ''}</button>`;
  };
  const tools = (more, end = '') => {
    const isToday = more && M.tab === '今日';
    const st = isToday ? streak() : null;
    const sc = isToday ? score() : null;
    const dash = sc && sc.all ? 100 - sc.done / sc.all * 100 : 100;
    const yagura = isToday && M.yaguraLink ? `<a class="x yagura" href="${E(M.yaguraLink)}" target="_blank" rel="noopener noreferrer" aria-label="Yaguraを開く">${ic('yagura')}</a>` : '';
    return `<div class="tools">${yagura}${M.hist.length || M.redo ? `<button class="x" data-a="sheet" data-v="hist" aria-label="さっきの操作を戻す">${ic('undo')}</button>` : ''}${isToday ? `<button class="fi${st.on ? ' on' : ''}" id="r" data-a="stats" aria-label="${st.n}日連続。記録を開く"><svg class="f" aria-hidden="true"><use href="#i-fire2"/></svg>${st.n}</button><button class="ring" id="r2" data-a="stats" aria-label="今日の進み。記録を開く"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14"/><circle id="arc" cx="18" cy="18" r="14" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${dash}" style="opacity:${sc.done ? 1 : 0}"/></svg></button>` : ''}${more ? `${envelope()}${bell()}<button class="x" data-a="sheet" data-v="more" aria-label="そのほか">${ic('dots')}</button>` : ''}${end}</div>`;
  };
  const top = (t, p, say, more, end) => `${banner()}<div class="top"><div>${p ? `<p>${p}</p>` : ''}<h1>${t}</h1>${say ? `<p class="say">${say}</p>` : ''}</div>${tools(more, end)}</div>`;
  const past = (x) => x.z <= Date.now();
  /** 予定＝ミニマムなタイムライン。1件＝短い線1本、移動は向かう予定のすぐ上に独立した行。 */
  const placeJob = x => M.drafts?.places?.find(j => j.id === x.id);
  const placeMark = x => {
    const j = placeJob(x);
    if (!j) return '';
    const busy = j.state === 'busy', ok = j.state === 'saved', later = j.state === 'later';
    const mark = busy ? '<i class="spin-place"></i>' : ic(ok ? 'ok' : later ? 'clock' : 'x');
    const label = busy ? '調べているモ〜〜' : ok ? '保存' : later ? '移動はあとで' : '場所を保存できなかったモ〜〜';
    return `<span class="place-state err" data-state="${j.state}" role="img" aria-label="${label}">${busy && j.retrying ? ic('x') : ''}${mark}</span>`;
  };
  const evs = (l, dim) => {
    const now = Date.now(), h = (v) => v.replace(/^0/, ''), sorted = [...l].sort((p, q) => p.a - q.a || p.z - q.z);
    return `<ul class="tl${dim ? ' dim' : ''}">${sorted.map((x) => {
      const old = past(x), id = E(x.id), hasGo = !!(x.go && !old && x.k !== 'unknown' && x.a > now);
      const go = hasGo ? `<li class="tgo"><button data-a="sheet" data-v="place" data-i="${id}"><span class="tt">${h(x.go)}</span><span class="tr"></span><span class="tb">${ic('go')}<i class="sr">${E(x.t)}へ出発</i></span></button></li>` : '';
      const pl = x.k === 'unknown' ? '' : x.k === 'undecided' && !old ? '<small>場所は未定</small>' : x.place ? `<small>${E(x.place)}</small>` : '';
      return `${go}<li class="tev${old && !dim ? ' dim' : ''}"><button data-a="sheet" data-v="place" data-i="${id}"><span class="tt"><span>${h(x.s)}</span><span><i class="sr">から</i>${h(x.e)}</span></span><span class="tr"><i class="d1"></i><i class="ln"></i><i class="d2"></i></span><span class="tb"><span class="tbi"><b>${E(x.t)}</b>${pl}</span>${placeMark(x)}</span></button></li>`;
    }).join('')}</ul>`;
  };
  const finishedRows = () => M.items.filter((x) => x.done && (x.where === 'my' || x.where === 'inbox'));
  const fin = () => finishedRows().filter(x => !x.noCount);
  /** 今日の分：終わった数と、全部の数（今日タブの今日まで・やることの未完了を数える。整理ボタンの分は含めない） */
  const score = () => { const left = cnt(my().filter((x) => !x.noCount && ((x.due && x.due <= M.T) || (x.plan === M.T && !late(x))))), done = fin().length; return { left, done, all: left + done }; };

  /* ---- 精算の数え方。もらう分とはらう分は、混ぜずに両方見せる ---- */
  const sum = (a, d) => { const l = a.filter((x) => x.dir === d && !x.done); return { sum: l.reduce((t, x) => t + (x.amt || 0), 0), un: l.filter((x) => x.amt == null).length }; };
  const people = (a, f = '') => {
    const all = a.filter((x) => x.who && (!f || x.dir === f));
    return [...new Set(all.map((x) => x.who))].map((n) => {
      const l = all.filter((x) => x.who === n), p = sum(l, '請求'), q = sum(l, '支払い'), net = p.sum - q.sum, un = p.un + q.un;
      const udir = p.un && !q.un ? 'in' : q.un && !p.un ? 'out' : '';
      return { n, l, net, un, udir, pSum: p.sum, qSum: q.sum, way: net > 0 ? 'もらう' : net < 0 ? 'はらう' : p.sum ? '差し引き' : '', say: net || !un || p.sum ? yen(Math.abs(net)) : '未定', both: p.sum && q.sum ? `もらう ${yen(p.sum)}、はらう ${yen(q.sum)}` : '' };
    }).sort((x, y) => Math.abs(y.net) - Math.abs(x.net));
  };
  /** 貼り付け用の文字（人ごと） */
  const payText = (n) => people(live().filter((x) => x.where === 'pay' && !x.done)).filter((p) => p.n === n).map((p) => [p.n, ...p.l.map((x) => `・${x.what || DIR[x.dir]}${x.reg ? `（${+x.reg.slice(5, 7)}/${+x.reg.slice(8)}）` : ''} ${x.amt == null ? '未定' : (x.dir === '支払い' ? '−' : '') + yen(x.amt)}`), `合計 ${p.way ? p.way + ' ' : ''}${p.say}${p.un && p.say !== '未定' ? '（未定をのぞく）' : ''}`].join('\n')).join('\n\n');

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
    const say = (x) => (x.where === 'my' ? 'の実施日を外したモ〜〜' : 'を日付なしに戻したモ〜〜'), go = (x) => `<button class="plain" data-a="plan" data-f="plan" data-y="1" data-i="${E(x.id)}" data-v="${M.T}">今日やる</button>`;
    return `<div class="off back" role="status">${l.length < 2 ? `<span>「${E(l[0].t)}」${say(l[0])}</span>${go(l[0])}` : `<span>${l.length}件${l.some((x) => x.where === 'my') ? 'の実施日を外したモ〜〜' : 'を日付なしに戻したモ〜〜'}</span><ul>${l.map((x) => `<li><span>${E(x.t)}</span>${go(x)}</li>`).join('')}</ul>`}</div>`;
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

  const fltActive = (f = M.flt) => !!(f && ((f.span && (f.span !== 'range' || f.from || f.to)) || f.list || f.st));
  const fltRange = (f = M.flt) => {
    if (!f || !f.span) return null;
    if (f.span === 'today') return [M.T, M.T];
    if (f.span === 'week') { const w = new Date(num(M.T)).getUTCDay(); return [day(-w), day(6 - w)]; }
    if (f.span === 'month') return [M.T.slice(0, 7) + '-01', iso(new Date(Date.UTC(+M.T.slice(0, 4), +M.T.slice(5, 7), 0)))];
    if (f.span === 'range' && (f.from || f.to)) return f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from || '', f.to || ''];
    return null;
  };
  const filterItems = (q = '', f = M.flt) => {
    const k = String(q || '').trim().toLowerCase(), rng = fltRange(f);
    const pool = f?.st === 'done' ? M.items.filter((x) => !!x.done) : f?.st === 'open' ? M.items.filter((x) => !x.done) : live();
    return pool.filter((x) => {
      if (x.where === 'pay' || x.where === 'mail') return false;
      if (k && !x.t.toLowerCase().includes(k)) return false;
      if (f?.list && x.where !== f.list) return false;
      if (rng) {
        const ds = [];
        if (x.plan) ds.push(x.plan);
        if (x.due) ds.push(x.due);
        if (!ds.length && x.at) ds.push(x.at.slice(0, 10));
        if (!ds.some((d) => (!rng[0] || d >= rng[0]) && (!rng[1] || d <= rng[1]))) return false;
      }
      return true;
    });
  };
  const smd = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const fltBarHtml = (f = M.flt) => {
    const rng = fltRange(f);
    const spOn = !!(f.span && (f.span !== 'range' || rng));
    const spTxt = !spOn ? '期間' : f.span === 'today' ? '今日' : f.span === 'week' ? '今週' : f.span === 'month' ? '今月' : rng[0] && rng[1] ? (rng[0] === rng[1] ? smd(rng[0]) : `${smd(rng[0])}〜${smd(rng[1])}`) : rng[0] ? `${smd(rng[0])}〜` : `〜${smd(rng[1])}`;
    const lsOn = !!f.list, lsTxt = lsOn ? name(f.list) : 'リスト';
    const stOn = !!f.st, stTxt = f.st === 'open' ? '未完了' : f.st === 'done' ? '完了' : '状態';
    return `<button type="button" class="qfb" data-a="flt" data-v="span" aria-pressed="${spOn}" aria-expanded="${f.open === 'span'}">${E(spTxt)}</button><button type="button" class="qfb" data-a="flt" data-v="list" aria-pressed="${lsOn}" aria-expanded="${f.open === 'list'}"${M.lists.length || lsOn ? '' : ' disabled'}>${E(lsTxt)}</button><button type="button" class="qfb" data-a="flt" data-v="st" aria-pressed="${stOn}" aria-expanded="${f.open === 'st'}">${E(stTxt)}</button>`;
  };
  const fltPopHtml = (f = M.flt) => {
    if (f.open === 'span') {
      const opts = [['today', '今日'], ['week', '今週'], ['month', '今月'], ['range', '日を指定']].map(([v, t]) => `<button type="button" class="qopt" data-a="fltOpt" data-f="span" data-v="${v}" aria-pressed="${f.span === v}">${t}</button>`).join('');
      const range = f.span === 'range' ? `<div class="qrange"><input type="date" id="qf-from" aria-label="開始日" value="${E(f.from || '')}"><span>〜</span><input type="date" id="qf-to" aria-label="終了日" value="${E(f.to || '')}"></div>` : '';
      return `<div class="qopts">${opts}</div>${range}`;
    }
    if (f.open === 'list') return `<div class="qopts">${M.lists.map((l) => `<button type="button" class="qopt" data-a="fltOpt" data-f="list" data-v="${E(l.i)}" aria-pressed="${f.list === l.i}">${E(l.n)}</button>`).join('')}</div>`;
    if (f.open === 'st') return `<div class="qopts">${[['open', '未完了'], ['done', '完了']].map(([v, t]) => `<button type="button" class="qopt" data-a="fltOpt" data-f="st" data-v="${v}" aria-pressed="${f.st === v}">${t}</button>`).join('')}</div>`;
    return '';
  };
  const qwrapHtml = (inView) => {
    const f = M.flt, show = !!(f.on || f.open || fltActive(f));
    const bar = `<div class="qflt"${show ? '' : ' hidden'}>${fltBarHtml(f)}</div>`;
    const pop = `<div class="qpop"${f.open ? '' : ' hidden'}>${fltPopHtml(f)}</div>`;
    const box = `<div class="qbox"><input type="search" id="q" aria-label="リストとタスクを探す" placeholder="検索" autocomplete="off"><button type="button" class="qclr" data-a="qclr" aria-label="検索を消す" hidden>${ic('x')}</button></div>`;
    if (inView) return `<div class="qwrap">${pop + bar + box}</div>`;
    const isArch = M.memoView === 'アーカイブ';
    const sw = `<button type="button" class="memo-arch-btn" data-a="memoView" aria-pressed="${isArch}" aria-label="${isArch ? 'Inboxに戻る' : 'アーカイブを見る'}">${ic('arch')}</button>`;
    const selBtn = `<button type="button" class="memo-sel-btn" data-a="memoSel" aria-label="まとめて選ぶ">${ic('sel')}</button>`;
    return `<div class="qwrap">${pop + bar}<div class="qrow">${box + sw + selBtn}</div></div>`;
  };
  const memoBulkHtml = () => {
    const isArch = M.memoView === 'アーカイブ', ids = M.memoSel ? [...M.memoSel] : [], xs = ids.map(find).filter(Boolean), n = xs.length;
    const pins = xs.filter(canMemoPin);
    const unpin = pins.length && pins.every(x => x.pin);
    const pin = isArch ? '' : `<button type="button" class="mb-btn" data-a="memoBulk" data-v="pin" aria-label="${unpin ? '固定を外す' : '固定'}"${pins.length ? '' : ' disabled'}>${ic('tack')}</button>`;
    const canPrimary = n > 0 && xs.some(isArch ? canMemoUnarch : canMemoArch);
    const canDone = n > 0 && xs.some(canMemoDone);
    const canDel = n > 0 && xs.some(canMemoDel);
    const primary = isArch
      ? `<button type="button" class="mb-btn" data-a="memoBulk" data-v="unarchive" aria-label="Inboxに戻す"${canPrimary ? '' : ' disabled'}>${ic('undo')}</button>`
      : `<button type="button" class="mb-btn" data-a="memoBulk" data-v="archive" aria-label="アーカイブ"${canPrimary ? '' : ' disabled'}>${ic('arch')}</button>`;
    return `<div class="memo-bulk" role="toolbar" aria-label="まとめて操作"><button type="button" class="mb-btn mb-close" data-a="memoSelClose" aria-label="選ぶのをやめる">${ic('x')}</button><span class="mb-cnt" role="status" aria-label="${n}件選択">${n}</span>${pin}${primary}<button type="button" class="mb-btn mb-ok" data-a="memoBulk" data-v="done" aria-label="完了"${canDone ? '' : ' disabled'}>${ic('ok')}</button><button type="button" class="mb-btn mb-del" data-a="memoBulk" data-v="del" aria-label="削除"${canDel ? '' : ' disabled'}>${ic('del')}</button></div>`;
  };
  const tidyButton = () => {
    if (M.tab !== '今日' || M.tidyOpen || (M.loading && !M.at)) return '';
    const n = cnt(G['遅延']());
    return n ? `<button class="leftover" data-a="tidyOpen" data-v="遅延"><span>整理</span><span class="n">${n}件</span>${ic('r')}</button>` : '';
  };
  const countdownTiles = () => {
    const rows = M.countdowns.filter(x => x.date >= M.T).sort((a, b) => a.date.localeCompare(b.date));
    if (!rows.length) return '';
    const tile = x => {
      const n = diff(x.date);
      const tone = n <= 2 ? 'red' : n <= 7 ? 'orange' : 'gray';
      return `<button data-a="countdown" data-tone="${tone}" data-v="${E(x.id)}" aria-label="${E(x.name)}、${n ? 'あと' + n + '日' : '本日'}" class="${!n ? 'now' : n >= 10000 ? 'far' : n >= 1000 ? 'long' : ''}"><span>${E(x.name)}</span><strong>${n ? n + '<small>日</small>' : '本日'}</strong></button>`;
    };
    return `<div class="countdowns" role="group" aria-label="残り日数"><div class="countdown-strip${rows.length > 4 ? ' scrollable' : ''}">${rows.map(tile).join('')}</div></div>`;
  };
  const V = {
    メモ() {
      const isArch = M.memoView === 'アーカイブ', blank = M.loading && !M.at, a = G[isArch ? 'アーカイブ' : 'メモ'](), selecting = !!M.memoSel;
      const head = top(isArch ? 'アーカイブ' : 'Inbox', '', '');
      if (blank) return head + '<div class="card"><div class="sk" style="width:62%"></div><div class="sk" style="width:44%"></div><div class="sk" style="width:55%"></div></div>';
      if (!a.length) return head + `<div id="res"></div><div id="ls">${none(isArch ? 'アーカイブはないモ〜〜' : 'Inboxは空だモ〜〜', 'rest')}</div>`;
      const memoDayH = (d) => ({ 0: '今日', '-1': '昨日' }[diff(d)] ?? mdH(d));
      const memoTm = (x) => (x.at && x.at.length >= 16 ? x.at.slice(11, 16) : '');
      const memoRow = (x, inPin) => {
        if (selecting && !(x.hold && M.finishing.has(x.id))) {
          if (inPin) return `<li class="row memo-row memo-nosel${x.done ? ' on' : ''}${!isArch && x.pin ? ' pinned' : ''}" data-id="${E(x.id)}" data-memo="1"><span class="chk">${checkMark}</span><div class="b"><span><span class="t">${E(x.t)}</span></span>${memoTm(x) ? `<span class="memo-tm">${E(memoTm(x))}</span>` : ''}</div></li>`;
          const picked = M.memoSel.has(x.id);
          return `<li class="row memo-row pick${picked ? ' picked' : ''}${x.done ? ' on' : ''}${!isArch && x.pin ? ' pinned' : ''}" data-id="${E(x.id)}" data-memo="1"><button class="b" style="padding-left:0" data-a="memoTick" data-v="${E(x.id)}" aria-pressed="${picked}"><span class="chk" style="flex:none">${checkMark}</span><span><span class="t">${E(x.t)}</span></span>${!isArch && x.pin ? `<span class="memo-pin" aria-label="固定済み">${ic('tack')}</span>` : ''}${memoTm(x) ? `<span class="memo-tm">${E(memoTm(x))}</span>` : ''}</button></li>`;
        }
        return `<li class="row memo-row${x.done ? ' on' : ''}${!isArch && x.pin ? ' pinned' : ''}" data-id="${E(x.id)}" data-memo="1">${chk(x, `${E(x.t)}を完了`)}<button class="b" data-a="sheet" data-v="task" data-i="${E(x.id)}"><span><span class="t">${E(x.t)}</span></span>${!isArch && !inPin && x.pin ? `<span class="memo-pin" aria-label="固定済み">${ic('tack')}</span>` : ''}${memoTm(x) ? `<span class="memo-tm">${E(memoTm(x))}</span>` : ''}</button></li>`;
      };
      const pinned = isArch ? [] : a.filter((x) => x.pin && (!x.done || x.hold)), pinCnt = cnt(pinned);
      const lead = pinned.find((x) => !x.done) || pinned[0];
      const pinBar = pinned.length ? `<section class="pin-bar${M.pinOpen ? ' open' : ''}"><button class="pin-hd" data-a="pinOpen" aria-expanded="${!!M.pinOpen}"><span class="pin-ic" aria-hidden="true">${ic('tack')}</span><span class="pin-lead">${E(lead.t)}</span><span class="pin-cnt">${pinCnt}件</span>${ic('r')}</button>${M.pinOpen ? `<ul class="pin-list">${pinned.map((x) => memoRow(x, 1)).join('')}</ul>` : ''}</section>` : '';
      const groups = [];
      for (const x of a) {
        const d = x.at ? x.at.slice(0, 10) : '';
        if (!groups.length || groups.at(-1).d !== d) groups.push({ d, items: [x] });
        else groups.at(-1).items.push(x);
      }
      const body = groups.map((g) => `${g.d ? `<div class="memo-day">${memoDayH(g.d)}</div>` : ''}<div class="memo-cards">${g.items.map((x) => `<ul class="card memo-card${selecting && M.memoSel.has(x.id) ? ' picked' : ''}">${memoRow(x, 0)}</ul>`).join('')}</div>`).join('');
      return head + `<div id="res"></div><div id="ls">${pinBar + body}</div>`;
    },
    今日() {
      const ev = M.evs, { done } = score();
      const wd0 = new Date(num(M.T)).getUTCDay(), wc0 = wcls(wd0);
      const date = `${+M.T.slice(5, 7)}/${+M.T.slice(8)} <small${wc0 ? ` class="${wc0}"` : ''}>${'日月火水木金土'[wd0]}</small>`, blank = M.loading && !M.at;
      const head = top(date, '', '', 1);
      if (blank) return head + '<div class="card"><div class="sk" style="width:62%"></div><div class="sk" style="width:44%"></div><div class="sk" style="width:55%"></div></div>';
      const dueList = my().filter((x) => x.due && x.due <= M.T).sort(by((x) => `${x.due} ${(x.time || '99').padStart(5, '0')}`)), overList = dueList.filter((x) => x.due < M.T), todayList = dueList.filter((x) => x.due === M.T), planList = my().filter((x) => x.plan === M.T && !(x.due && x.due <= M.T) && !late(x)), rows = M.all ? planList : planList.slice(0, 7), e = ev.filter((x) => x.d === M.T && !past(x)), lateCnt = cnt(G['遅延']()), overCnt = cnt(G['期限切れ']()), tidyRow = !lateCnt && overCnt ? `<li class="row p tidy-enter"><button class="b tidy-enter-btn" data-a="tidyOpen"><span class="ask">整理</span>${ic('r')}</button></li>` : '', f = finishedRows().filter((x) => !x.hold).sort(by((x) => String(x.done).padStart(5, '0'))), nf = f.length;
      const dueCard = (x, c = '') => `<ul class="card task-card due-card${c}">${row(x)}</ul>`;
      /* 明日から1週間は、タスクだけ（カレンダーの予定は出さない） */
      const soon = G.soon(), when = (x) => [x.due, x.plan].filter((v) => v && v > M.T).sort()[0];
      const dueSoon = (t) => `<span class="dl-soon">${ic('flag')}${t}</span>`;
      const later = [1, 2, 3, 4, 5, 6, 7].map((n) => { const d = day(n); return [n, d, soon.filter((x) => when(x) === d)]; }).filter((a) => a[2].length)
        .map(([n, d, t]) => `<section class="day"><h2>${dayHeading(d, n)}</h2><div class="task-cards">${t.map((x) => `<ul class="card task-card">${row(x, x.due === d ? dueSoon(`期限${x.time ? ' ' + x.time : ''}`) : x.due ? dueSoon(`期限 ${dn(x.due)}`) : '')}</ul>`).join('')}</div></section>`).join('');
      return head + countdownTiles() + '<h2 class="today-h">今日</h2>' + (e.length ? `<section class="agenda"><h2 class="sr">予定</h2>${evs(e)}</section>` : '') +
        (overList.length ? `<details class="overdue"><summary><span>期限超過</span><b class="cnt">${cnt(overList)}</b>${ic('r')}</summary><div class="task-cards">${overList.map((x) => dueCard(x, ' over-card')).join('')}${tidyRow ? `<ul class="card">${tidyRow}</ul>` : ''}</div></details>` : '') +
        (todayList.length ? `<section class="due"><h2 class="sr">本日期限</h2><div class="task-cards">${todayList.map((x) => dueCard(x)).join('')}</div></section>` : '') +
        (planList.length || !dueList.length ? `<section class="todo"><h2 class="sr">やること</h2>${planList.length ? `<div class="task-cards">${rows.map((x) => `<ul class="card task-card">${row(x)}</ul>`).join('')}${planList.length > rows.length ? `<ul class="card"><li class="row p"><button class="b" data-a="all"><span class="ask">残り${planList.length - rows.length}件を表示</span></button></li></ul>` : ''}</div>` : none(done ? 'おつかれさまだモ〜〜' : '何もないモ〜〜', done ? 'joy' : 'rest')}</section>` : '') +
        (nf ? `<details class="done-list gap"><summary>${ic('ok')}<span>完了 ${nf}</span>${ic('r')}</summary><ul class="card">${f.map((x) => row(x, '')).join('')}</ul></details>` : '') + later;
    },
    整理() {
      const p = tidyParts();
      return p.head + p.body;
    },
    リスト() {
      if (M.list) {
        const a = live().filter((x) => x.where === M.list), n = E(name(M.list));
        return banner() + `<div class="top" style="align-items:center"><button class="plain" data-a="list" data-v="" style="flex:1;display:flex;align-items:center;margin:8px 0 0 -8px">${ic('back')}リスト</button>${tools()}</div><div style="padding:4px 4px 16px"><h1>${n}</h1></div>` + (a.length ? `<ul class="card">${a.map((x) => row(x)).join('')}</ul>` : none('＋を押すと、ここに入るモ〜〜', 'rest'));
      }
      const groups = (window.ListOrder?.sorted(M.lists) ?? M.lists).map((l) => {
        const items = live().filter((y) => y.where === l.i), activeCnt = cnt(items), op = M.openLists.has(l.i);
        return `<section class="card ls${op ? ' open' : ''}" data-card-key="ls-${E(l.i)}"><div class="pp-hd ls-hd"><button class="pp-toggle ls-toggle" data-a="lsOpen" data-v="${E(l.i)}" aria-expanded="${op}"><span class="pp-who-line"><span class="pp-name">${E(l.n)}</span><span class="pp-cnt">${activeCnt}件</span></span></button><button class="copy-btn ls-go" data-a="list" data-v="${E(l.i)}" aria-label="${E(l.n)}を開く">${ic('r')}</button></div>${op ? `<ul class="pp-items">${items.length ? items.map((x) => row(x)).join('') : '<li class="none" style="padding:16px">なし</li>'}</ul>` : ''}</section>`;
      }).join('');
      return top('リスト', '', '') + backs() + `<div id="res"></div><div id="ls">${tell()}<div class="list-groups">${groups}</div><button class="btn newlist-btn" style="margin-top:14px" data-a="sheet" data-v="newlist">新しいリスト</button></div>`;
    },
    精算() {
      const a = live().filter((x) => x.where === 'pay'), restPay = a.filter((x) => !x.who), at = (x) => (x.reg ? `${x.reg.slice(0, 4)}/${+x.reg.slice(5, 7)}/${+x.reg.slice(8)}` : '');
      const li = (x, t, amt) => `<li class="row${at(x) ? ' reg' : ''}${x.done ? ' on' : ''}" data-id="${E(x.id)}">${chk(x, `${E(x.who || x.t)}の精算を済みにする`)}<button class="b" data-a="sheet" data-v="${x.who ? 'pay' : 'task'}" data-i="${E(x.id)}"><span><span class="t">${E(t)}</span>${at(x) ? `<small>${at(x)}</small>` : ''}</span>${amt}</button></li>`;
      const amt = (x) => `<span class="pay-amt${x.amt == null ? '' : x.dir === '請求' ? ' in' : ' out'}">${x.amt == null ? '<span class="amt-un">未定</span>' : (x.dir === '請求' ? '+' : '−') + yen(x.amt)}</span>`;
      const groups = people(a);
      const getSum = groups.filter((g) => g.net > 0).reduce((s, g) => s + g.net, 0);
      const paySum = groups.filter((g) => g.net < 0).reduce((s, g) => s + (-g.net), 0);
      const net = getSum - paySum, unAll = a.filter((x) => !x.done && x.who && x.amt == null).length;
      const cards = groups.map(({ n, l, net: k, un, pSum, qSum }) => {
        const op = M.open.has(n), onlyUn = un > 0 && !pSum && !qSum, hasUn = !onlyUn && un > 0;
        const sumCls = onlyUn ? '' : k > 0 ? ' in' : k < 0 ? ' out' : '';
        const sumVal = onlyUn ? '<span class="amt-un">未定</span>' : `<span class="pp-sum-val">${k > 0 ? '<i class="sr">もらう </i>+' : k < 0 ? '<i class="sr">はらう </i>−' : ''}${yen(Math.abs(k))}</span>`;
        const sumSub = hasUn ? `<span class="pp-sum-un">未定${un}件</span>` : '';
        return `<section class="card pp${op ? ' open' : ''}" data-card-key="pp-${E(n)}"><div class="pp-hd"><button class="pp-toggle" data-a="who" data-v="${E(n)}" aria-expanded="${op}"><span class="pp-who-line"><span class="pp-name">${E(n)}</span><span class="pp-cnt">${l.length}件</span></span><span class="pp-sum${sumCls}">${sumVal}${sumSub}</span></button><button class="copy-btn" data-a="copy" data-v="${E(n)}" aria-label="${E(n)}の一覧をコピー">${ic('copy')}</button></div>${op ? `<ul class="pp-items">${l.map((x) => li(x, x.what || '内容なし', amt(x))).join('')}</ul>` : ''}</section>`;
      }).join('');
      const hero = groups.length ? `<div class="money-net"><b class="money-hero${net > 0 ? ' in' : net < 0 ? ' out' : ''}" data-n="${net}">${net > 0 ? '+' : net < 0 ? '−' : ''}${yen(Math.abs(net))}</b>${unAll ? `<div class="money-un">未定 ${unAll}件</div>` : ''}<div class="money-pair"><span>請求 <em class="in">${yen(getSum)}</em></span><span>支払い <em class="out">${yen(paySum)}</em></span></div></div>` : '';
      return top('精算', '', '') + hero + (cards ? `<div class="pay-groups">${cards}</div>` : '') + sec('そのほか', '', restPay.map((x) => li(x, x.t, '')).join('')) +
        (a.length ? '' : none('＋を押すと、記録できるモ〜〜', 'rest'));
    },
    pair() {
      const slots = '<span class="code-g"><span class="code-ch cur"></span><span class="code-ch"></span><span class="code-ch"></span><span class="code-ch"></span></span><span class="code-g"><span class="code-ch"></span><span class="code-ch"></span><span class="code-ch"></span><span class="code-ch"></span></span>';
      return `<div class="top"><div><h1>Makiba</h1></div></div><div class="pair"><label class="pair-lab" for="code">LINE の8桁</label><div class="code-box" id="codeBox"><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="20"><div class="code-slots" aria-hidden="true">${slots}</div></div>${err}<button class="btn" data-a="pair" disabled>つなぐ</button></div>`;
    },
    install() {
      if (M.stop) return `<div class="top"><div><h1>Makiba</h1></div></div><div class="card none"><p>${E(M.stop)}</p></div>`;
      return `<div class="top"><div><h1>Makiba</h1></div></div><div class="inst"><div class="inst-step"><div class="inst-bar" aria-hidden="true">${ic('back')}${ic('r')}<span class="inst-ring">${ic('share')}</span>${ic('book')}${ic('tabs')}</div><span class="inst-cap">共有</span></div><span class="inst-arr" aria-hidden="true">${ic('down')}</span><div class="inst-clip inst-menu"><div class="inst-ghost" aria-hidden="true"><i></i><b></b></div><div class="inst-row"><span>ホーム画面に追加</span>${ic('addbox')}</div><div class="inst-ghost" aria-hidden="true"><i></i><b></b></div></div><span class="inst-arr" aria-hidden="true">${ic('down')}</span><div class="inst-clip inst-set"><div class="inst-head"><span class="inst-add">追加</span></div><div class="inst-row"><span>Webアプリとして開く</span><span class="inst-sw" aria-hidden="true"><i></i></span><span class="sr">オン</span></div></div><span class="inst-arr" aria-hidden="true">${ic('down')}</span><div class="inst-app"><span class="inst-ico" aria-hidden="true">M</span><span class="inst-name">Makiba</span></div></div>`;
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
  const kindOf = (w) => (['inbox', 'my', 'pay', 'mutter', 'countdown'].includes(w) ? w : 'list');
  const kinds = (w) => {
    const l = [['inbox', 'Inbox'], ['mutter', 'つぶやき'], ['my', 'タスク'], ...(M.lists.length ? [['list', 'リスト']] : []), ['pay', '精算'], ['countdown', '残り日数']];
    return `<div class="sw to" style="--n:${l.length};--at:${Math.max(l.findIndex(([v]) => v === kindOf(w)), 0)}"><b></b>${l.map(([v, t]) => `<button data-a="where" data-v="${v}" aria-pressed="${kindOf(w) === v}">${t}</button>`).join('')}</div>`;
  };
  /** 月を1回押せば、その月の日が全部見えるカレンダー。先の日でも、2回押せば選べる。at：日の札に付けるもの */
  const cal = (cur, mon, at, lead = '', end = '', inline = false) => {
    const m0 = M.T.slice(0, 7), m = mon || (cur || M.T).slice(0, 7), add = (n) => iso(new Date(Date.UTC(+m0.slice(0, 4), +m0.slice(5) - 1 + n, 1))).slice(0, 7), offset = inline ? (+m.slice(0, 4) - +m0.slice(0, 4)) * 12 + +m.slice(5) - +m0.slice(5) : 0;
    // 残り日数は遠い月も月の札だけで移動できるよう、選択月の前後を並べる。
    const start = Math.max(0, offset - 12);
    const all = Array.from({ length: offset > 0 ? offset - start + 13 : 13 }, (_, n) => add(start + n)).filter(v => !inline || v.length === 7);
    const f = m === m0 ? num(M.T) : num(m + '-01'), s0 = f - new Date(f).getUTCDay() * 864e5;
    const cell = (k) => { const d = iso(new Date(s0 + k * 864e5)), y = k % 7, one = d.endsWith('-01'); return `<button class="${y === 0 ? 'sun' : y === 6 ? 'sat' : ''}${d === M.T ? ' now' : ''}${d.slice(0, 7) !== m ? ' oth' : ''}" ${at} data-v="${d}"${d < M.T || (inline && d.length !== 10) ? ' disabled' : ''} aria-pressed="${d === cur}" aria-label="${md(d)}">${one ? `<small>${+d.slice(5, 7)}月</small>` : ''}${+d.slice(8)}</button>`; };
    return `<div class="mon">${lead}<div class="ms">${all.map((v, k) => `<button data-a="mon" data-v="${v}" aria-pressed="${v === m}">${(k || start) && v.endsWith('-01') ? v.slice(0, 4) + '年' : ''}${+v.slice(5)}月</button>`).join('')}${inline ? '' : `<label class="dt"><span>もっと先</span><input type="date" id="far" min="${M.T}" aria-label="もっと先の日"></label>`}</div>${end}</div><div class="wk" aria-hidden="true">${[...'日月火水木金土'].map((t) => `<span>${t}</span>`).join('')}</div><div class="dg">${Array.from({ length: 42 }, (_, k) => cell(k)).join('')}</div>`;
  };
  /** 追加の画面の日付えらび。キーボードを出したまま、上に重ねる */
  const pickCal = (s, plan) => { const v = s.tmp, isDl = s.pick === 'dl', cd = s.w === 'countdown', t = cd ? '日付' : isDl ? '期限' : '実施日'; return cal(v, s.mon, 'data-a="strip"', `<button class="bk" data-a="strip" data-v="" aria-label="${t}をえらぶのをやめる">${ic('back')}${isDl ? '期限' : ''}</button>`, v ? '<button class="bk" data-a="strip" data-v="none">外す</button>' : '', cd) + `<button class="btn go" data-a="strip" data-v="ok"${v === (isDl ? s.dl : plan) ? ' disabled' : ''}>決定</button>`; };
  /** 精算の「だれ」候補（画面が持っているデータから最近の順） */
  const recentWho = () => {
    const scoreOf = new Map();
    M.items.forEach((x, idx) => {
      if (x.where !== 'pay' || !x.who) return;
      const sc = (x.reg ? num(x.reg) : 0) + idx;
      if ((scoreOf.get(x.who) ?? -1) < sc) scoreOf.set(x.who, sc);
    });
    M.hist.forEach((h) => {
      if (!h.ms) return;
      h.b.forEach(([id]) => {
        const x = find(id);
        if (x && x.where === 'pay' && x.who && (scoreOf.get(x.who) ?? -1) < h.ms) scoreOf.set(x.who, h.ms);
      });
    });
    return [...scoreOf.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
  };
  const whoChips = (cur, cls = '') => {
    const list = recentWho();
    return list.length ? `<div class="who-chips${cls ? ' ' + cls : ''}" role="group" aria-label="最近の相手">${list.map((w) => `<button data-a="whoPick" data-v="${E(w)}" aria-pressed="${cur === w}">${E(w)}</button>`).join('')}</div>` : '';
  };
  /** やる日と期限の札 */
  const chips = (w, plan, dl) => {
    if (w === 'mutter') return '';
    if (kindOf(w) === 'list') return M.lists.map((l) => `<button data-a="where" data-v="${E(l.i)}" aria-pressed="${w === l.i}">${E(l.n)}</button>`).join('');
    const on = w === 'my' || w === 'countdown', far = on && plan && diff(plan) > 1;
    return `<button data-a="aplan" data-v="${M.T}" aria-pressed="${on && plan === M.T}">今日</button><button data-a="aplan" data-v="${day(1)}" aria-pressed="${on && plan === day(1)}">明日</button><button data-a="pick" data-v="plan" aria-pressed="${!!far}">${far ? md(plan).replace(/\(.\)/, '') : 'その他'}</button>` + (w === 'countdown' ? '' : `<button data-a="pick" data-v="dl" aria-pressed="${!!dl}">${dl ? '期限 ' + dn(dl).replace(/\(.\)/, '') : '期限'}</button>`);
  };
  /** この画面で入れたもの。押すと、書く欄に戻して直せる */
  const gotRows = () => M.sh.got.map(id => {
    const task = find(id), x = task || M.countdowns.find(row => row.id === id);
    if (!x) return '';
    const pay = task && x.where === 'pay';
    const t = !task ? x.name : pay ? [x.who, x.what].filter(Boolean).join('　') : x.t;
    const info = !task ? dn(x.date) : pay ? DIR[x.dir] + '・' + (x.amt == null ? '未定' : yen(x.amt))
      : [x.plan && dn(x.plan), x.due && '期限 ' + dn(x.due), !x.plan && !x.due && name(x.where)].filter(Boolean).join('・');
    return `<li><button data-a="regot" data-v="${E(id)}" aria-label="${E(t)}を直す"><i>${ic('ok')}</i><span>${E(t)}</span><small>${info}</small></button><button class="rm" data-a="rm" data-v="${E(id)}" aria-label="${E(t)}を消す">${ic('x')}</button></li>`;
  }).join('');
  const payForm = (f, end, edit) => `<div class="duo"><input id="who" autocomplete="off" maxlength="60" aria-label="だれ" value="${E(f.who)}" placeholder="だれ"><input id="what" autocomplete="off" maxlength="200" aria-label="なに" value="${E(f.what)}" placeholder="なに"></div>${whoChips(f.who, edit ? 'pay-edit-who' : '')}
<div class="sw dir" data-d="${f.dir}" style="--at:${f.dir === '支払い' ? 1 : 0}"><b></b>${Object.entries(DIR).map(([v, t]) => `<button data-a="dir" data-v="${v}" aria-pressed="${f.dir === v}"><i aria-hidden="true">${v === '請求' ? '＋' : '−'}</i>${t}</button>`).join('')}</div>
<div class="yen"><label><i aria-hidden="true"></i><input id="amt" inputmode="numeric" autocomplete="off" aria-label="いくら" value="${E(f.put)}" placeholder="いくら"><span>円</span></label><button class="un" data-a="un" aria-pressed="${!f.put}">未定</button>${end}</div>`;
  /** 場所を書く欄。右の矢印で決まる（追加の画面と同じ形） */
  const placeError = j => {
    if (!j || ['choose', 'saved', 'later'].includes(j.state)) return '';
    if (j.state === 'notfound') return ic('pin') + 'その場所は見つからなかったモ〜〜。町の名前もつけてほしいモ〜〜';
    return ic('x') + (j.state === 'old' ? 'この予定は、変わったか終わっているモ〜〜' : 'つながらなくて、入れられなかったモ〜〜。書いたものは残っています。');
  };
  const placeOptions = (j, id) => {
    if (!j || ['saved', 'later'].includes(j.state)) return '';
    if (j.state !== 'choose') return `<button class="btn" data-a="opt" data-v="retry" data-i="${id}">もう一度</button>`;
    return `<span class="lab">どれモ〜〜？</span><div style="display:grid;gap:10px">${j.options.map((o, n) => `<button class="btn" data-a="opt" data-v="${n}" data-i="${id}">${E(o.name)}<small class="meta">${E(o.address)}</small></button>`).join('')}</div>`;
  };
  const where = (v, a, id, j) => `<div class="pl">${ic('pin')}<input id="pl" autocomplete="off" maxlength="100" enterkeyhint="done" aria-label="場所" value="${E(v)}" placeholder="駅やお店の名前"><button class="send" data-a="${a}" data-i="${id}" aria-label="この場所にする">${ic('up')}</button></div><p class="err place-state" role="status" id="er">${placeError(j)}</p><div id="opt">${placeOptions(j, id)}</div>`;
  const isList = (w) => !['my', 'inbox', 'pay'].includes(w);
  const taskInit = (x) => ({ t: x.t, plan: x.where === 'my' && x.plan ? x.plan : '', due: x.due || '', list: isList(x.where) ? x.where : '' });
  const taskDirty = (ed, ed0) => !!ed && !!ed0 && (ed.t.trim() !== ed0.t || ed.plan !== ed0.plan || ed.due !== ed0.due || ed.list !== ed0.list);
  const subject = (text, unread) => `<span class="subject${unread ? ' unread' : ''}">${unread ? '<span class="sr">未読 </span>' : ''}${E(text)}</span>`;
  const S = {
    mailbox: () => ['メール', !letters().length ? '<p class="mail-empty">未完了のメールはありません</p>' : `<ul class="letters">${letters().map(x => {
      const href = /^(?:https:\/\/[^/\s]+|googlegmail:)/i.test(x.url || '') ? `href="${E(x.url)}"` : 'aria-disabled="true"';
      return `<li class="row"><button class="chk" data-a="mailDone" data-v="${E(x.id)}" aria-label="${E(x.t)}を完了">${checkMark}</button><a class="b" ${href} data-read="${E(x.id)}">${subject(x.t, !x.read && !M.readMail.has(x.id))}<small>${E(x.sender || '')}</small></a></li>`;
    }).join('')}</ul>`],
    countdown() {
      const x = M.sh.countdown;
      return ['残り日数', `<label class="lab" for="cdName">名前</label><input id="cdName" maxlength="100" autocomplete="off" value="${E(x.name)}">
        <label class="lab" for="cdDate">日付</label><input type="date" id="cdDate" min="${M.T}" max="9999-12-31" value="${E(x.date)}">
        ${err}<button class="btn go" data-a="saveCountdown">保存</button>
        <button class="btn del" style="margin-top:12px" data-a="deleteCountdown">削除</button>`];
    },
    task(x) {
      const id = E(x.id);
      if (x.bad || x.where === 'pay') return [x.t, `<p>${x.bad ? '日付が読めないので、' : ''}中身は Google タスクで直してほしいモ〜〜</p>`];
      const why = x.kl ? 'K-LMS の課題なので、名前と期限は変えられません。' : x.rep ? 'くり返しのタスクなので、名前と期限は Google タスクで変えます。' : '';
      const s = M.sh?.n === 'task' && M.sh.i === x.id ? M.sh : null;
      const ed0 = s?.ed0 || taskInit(x), ed = s?.ed || ed0, calMode = s?.cal || '', dirty = taskDirty(ed, ed0), u = sub(x);
      const head = why ? x.t : { input: `<input id="tn" class="ttn" autocomplete="off" maxlength="500" aria-label="名前" value="${E(ed.t)}">` };
      const farPlan = !!(ed.plan && ed.plan !== M.T && ed.plan !== day(1));
      const planRow = `<span class="lab">実施</span><div class="g3"><button class="btn" data-a="tplan" data-v="${M.T}" aria-pressed="${ed.plan === M.T}">今日</button><button class="btn" data-a="tplan" data-v="${day(1)}" aria-pressed="${ed.plan === day(1)}">明日</button><button class="btn" data-a="tcal" data-v="plan" aria-pressed="${farPlan}" aria-expanded="${calMode === 'plan'}">${farPlan ? md(ed.plan) : 'その他'}</button></div>`;
      const planCal = calMode === 'plan' ? `<div class="cal tm-cal">${cal(ed.plan, s?.mon, 'data-a="tday"', '', ed.plan && !x.rep ? '<button class="bk" data-a="tday" data-v="">外す</button>' : '')}</div>` : '';
      const dueTxt = ed.due ? `${dn(ed.due)}${ed.due === x.due && x.time ? ' ' + x.time : ''}` : '期限';
      const dueSec = why
        ? `<p class="meta" style="margin-top:14px">${why}</p>`
        : `<span class="lab">期限</span><button class="btn tm-due" data-a="tcal" data-v="due" aria-pressed="${!!ed.due}" aria-expanded="${calMode === 'due'}">${ic('cal')}<span>${E(dueTxt)}</span></button>${calMode === 'due' ? `<div class="cal tm-cal">${cal(ed.due, s?.mon, 'data-a="tday"', '', ed.due ? '<button class="bk" data-a="tday" data-v="">外す</button>' : '')}</div>` : ''}`;
      const listSec = !x.rep && !x.kl
        ? `<span class="lab">リスト</span><div class="tm-lists">${M.lists.map((l) => `<button class="btn tm-chip" data-a="tlist" data-v="${E(l.i)}" aria-pressed="${ed.list === l.i}">${E(l.n)}</button>`).join('')}<button class="btn tm-chip tm-new" data-a="sheet" data-v="newlist" data-i="${id}">新しいリスト</button></div>`
        : '';
      const canMemoAct = !x.done && !x.rep && !x.kl && isMemoItem(x);
      const archBtn = canMemoAct && !isArchItem(x) && !x.pin ? `<button class="btn tm-arch" data-a="archive" data-v="${id}">アーカイブ</button>` : '';
      const delBtn = canMemoAct ? `<button class="btn del tm-del" data-a="del" data-i="${id}">削除</button>` : '';
      const foot = `<div class="foot tm-foot">${archBtn || delBtn ? `<div class="tm-acts">${archBtn}${delBtn}</div>` : ''}<button class="send" data-a="taskOk" aria-label="確定"${dirty ? '' : ' disabled'}>${ic('up')}</button></div>`;
      return [head, `${u && (why || late(x) || x.due < M.T) ? `<p class="meta" style="font-size:15px">${u}</p>` : ''}${planRow}${planCal}${dueSec}${listSec}${err}${foot}`];
    },
    detail(x) {
      const p = pastDays(x), rows = [
        ['場所', name(x.where)],
        ['実施', x.plan ? md(x.plan) : 'なし'],
        ['期限', x.due ? md(x.due) + (x.time ? ' ' + x.time : '') : 'なし']
      ];
      if (x.done) rows.push(['状態', '完了']);
      else if (isArchItem(x)) rows.push(['状態', 'アーカイブ']);
      else if (p) rows.push(['状態', `${p.due ? '期限超過' : '遅延'}（${p.d}日過ぎ）`]);
      if (x.kl) rows.push(['種別', 'K-LMS']);
      if (x.rep) rows.push(['種別', 'くり返し']);
      return [x.t, `<div class="card det-card">${rows.map(([k, v]) => `<div class="det-row"><span>${E(k)}</span><b>${E(v)}</b></div>`).join('')}</div>`];
    },
    /* やる日と期限を、1つのカレンダーで。日を押しても選ぶだけで、「決定」で決まる（M.sh.v が選んでいるもの、v0 が元の日） */
    date(x, i) {
      const s = M.sh, n = i.split(',').length, both = i.split(',').every((k) => { const y = find(k); return y && !y.kl && !y.rep; }), d = s.v[s.side], q = (v, t) => `<button class="btn" data-a="plan" data-f="plan" data-i="${E(i)}" data-v="${v}">${t}</button>`;
      const tab = (k, t) => `<button data-a="side" data-v="${k}" aria-pressed="${s.side === k}">${t}<small>${s.v[k] ? md(s.v[k]) : 'なし'}</small></button>`;
      return [n > 1 ? n + '件まとめて' : x.t, `${M.sel ? `<div class="g3" style="margin-bottom:14px">${q(M.T, '今日')}${q(day(1), '明日')}${q('', 'Inbox')}</div>` : ''}${both ? `<div class="sw two" style="--at:${s.side === 'due' ? 1 : 0}"><b></b>${tab('plan', '実施')}${tab('due', '期限')}</div>` : ''}<div class="cal">${cal(d, s.mon, 'data-a="day"', '', d ? '<button class="bk" data-a="day" data-v="">外す</button>' : '')}</div>${err}<div class="foot"><button class="btn go" data-a="fix"${s.v.plan === s.v0.plan && s.v.due === s.v0.due ? ' disabled' : ''}>決定</button></div>`];
    },
    ddate: (x, i) => S.date(x, i),
    pick(x, i) {
      const n = i.split(',').length, h = n < 2 && M.lists.find((l) => l.i === x.hint);
      return ['どのリスト？', `<p style="margin-bottom:14px">${n > 1 ? n + '件まとめて' : E(x.t)}</p>${h ? `<button class="btn go" style="margin-bottom:10px" data-a="to" data-i="${E(i)}" data-v="${E(h.i)}">${E(h.n)}</button>` : ''}<div class="g2">${M.lists.map((l) => `<button class="btn" data-a="to" data-i="${E(i)}" data-v="${E(l.i)}">${E(l.n)}</button>`).join('')}</div><button class="btn" style="margin-top:10px" data-a="sheet" data-v="newlist" data-i="${E(i)}">新しいリスト</button>`];
    },
    newlist: (x, i) => ['新しいリスト', `<label class="lab" for="nl">リストの名前</label><input id="nl" maxlength="30" autocomplete="off">${err}<button class="btn go" style="margin-top:14px" data-a="mklist" data-i="${E(i || '')}">作る</button>`],
    /* 追加と精算は1つの画面。高さも、↑と行き先の場所も、どれを選んでも同じ。 */
    add: () => ['', `<ul id="got">${gotRows()}</ul>${err}
<div class="face1" id="fa"${M.sh.w === 'pay' ? ' hidden' : ''}><textarea id="ad" autocomplete="off" enterkeyhint="send" maxlength="500" aria-label="追加すること" placeholder="牛乳を買う">${E(M.sh.text)}</textarea><div class="end"><div class="chips" id="ch"></div><button class="send" data-a="add" aria-label="追加する">${ic('up')}</button></div></div>
<div class="face1" id="fp"${M.sh.w === 'pay' ? '' : ' hidden'}>${payForm(M.sh.f, `<button class="send" data-a="add" aria-label="記録する">${ic('up')}</button>`)}</div><div id="ak">${kinds(M.sh.w)}</div><div class="cal" id="cal" hidden></div>`],
    pay: (x) => ['精算を直す', `${payForm(M.sh.f, '', 1)}${err}<button class="btn go" data-a="pay" data-i="${E(x.id)}">保存</button><button class="btn del" style="margin-top:12px" data-a="del" data-i="${E(x.id)}">削除</button>`],
    place(x) {
      const id = E(x.id), when = `<span class="n">${md(x.d)} ${x.s}〜${x.e}</span>`, trip = x.go || x.from || x.back;
      const j = placeJob(x);
      if (j?.state === 'busy') return [x.t, `<p>${when}</p>${placeMark(x)}`];
      if (!M.ask || x.a <= Date.now()) return [x.t, `<p>${when}${x.place ? '<br>' + E(x.place) : ''}</p>${x.a <= Date.now() ? '' : '<p class="meta" style="margin-top:14px">いまは、場所を変えられません。</p>'}`];
      const ask = x.k === 'unknown', unresolved = j && !['saved', 'later'].includes(j.state);
      const input = M.drafts['place' + x.id] ?? (unresolved ? j.body.text : undefined) ?? (x.k === 'place' ? x.place : '');
      const showJob = unresolved && j.body.text && input.trim() !== j.body.text ? null : j;
      return [x.t, `<p>${when}</p>
${ask && (x.same || M.sh.same) ? `<button class="btn go" style="margin-top:14px" data-a="place" data-i="${id}" data-v="same">${x.same ? '前と同じ：' + E(x.same) : '前と同じ場所'}</button>` : ''}${where(input, 'place', id, showJob)}
<div class="g3" style="margin-top:16px">${[['home', '家'], ['online', 'オンライン'], ['none', '移動なし']].map(([k, v]) => `<button class="btn" data-a="place" data-i="${id}" data-v="${k}">${v}</button>`).join('')}</div><button class="plain und" data-a="place" data-i="${id}" data-v="undecided">まだ未定</button>
${trip && !unresolved ? `<ul class="card" style="margin-top:20px">${[['行き', 'from'], ['帰り', 'back']].map(([t, k]) => link(t, E(x[k] || '自動'), 'sheet', 'trip:' + k + ':' + x.id)).join('')}</ul>` : ''}`];
    },
    trip(x) {
      const k = M.sh.k, go = k === 'from', cur = x[k], j = placeJob(x);
      return [(go ? '行き' : '帰り') + 'を変える', `<p>${E(x.t)}</p><div style="display:grid;gap:10px;margin-top:16px">${[['auto', '自動'], ['home', go ? '家から' : '家へ']].map(([v, t]) => `<button class="btn" data-a="trip" data-i="${E(x.id)}" data-v="${v}" aria-pressed="${v === 'auto' ? !cur : cur === '家'}">${t}</button>`).join('')}</div><label class="lab" for="pl">${go ? '別の場所から' : '別の場所へ'}</label>${where(j?.body.f === k ? M.drafts['place' + x.id] ?? j.body.text ?? cur : cur && cur !== '家' ? cur : '', 'trip', E(x.id), j?.body.f === k ? j : null)}`];
    },
    hist: () => ['元に戻す', (M.redo ? `<ul class="card his" style="margin-bottom:14px"><li class="row p"><div class="b">${note(M.redo.n, 'いま元に戻したもの')}${hx('<button class="mini" data-a="redo">戻さない</button>')}</div></li></ul>` : '') + (M.hist.length ? `<ul class="card his">${M.hist.map((h, k) => {
      const c = chain(k), n = c.length - 1, o = M.sh.open === k && n;
      return `<li class="row p"><div class="b">${note(h.n || { i: 'undo', a: h.t }, [h.ms && hm(h.ms), n && `あとの${n}つも一緒に戻る`].filter(Boolean).join('・'))}${n ? `<button class="mini" data-a="undo" data-v="${k}" aria-expanded="${!!o}">${o ? '閉じる' : '戻す'}</button>` : hx(`<button class="mini" data-a="undo" data-v="${k}">戻す</button>`)}</div>${o ? `<div class="with"><p>同じものを、あとでも変えています。一緒に戻るのは：</p><ul>${c.slice(1).map((j) => `<li>${E(M.hist[j].t)}</li>`).join('')}</ul>${hx(`<button class="btn go" data-a="undo" data-v="${k}" data-f="all">${n + 1}つまとめて戻す</button>`)}</div>` : ''}</li>`;
    }).join('')}</ul>` : M.redo ? '' : '<p>戻すものはないモ〜〜</p>')],
    notices: () => ['お知らせ', `<ul class="card">${M.sh.notices.map((x, index) => {
      const kind = x.kind || x.id;
      const icon = kind === 'mail' ? 'mail' : kind === 'connection' ? 'disconnect' : 'bell';
      return `<li class="row p"><a class="b" href="${E(x.url)}" data-read="${index}"><span>${ic(icon)}${subject(x.title, !M.readNotices.has(x.id))}</span></a></li>`;
    }).join('')}</ul>`],
    more: () => ['そのほか', `<ul class="card">${link('Google タスクを開く', '', 'gt', '')}${M.app ? '' : link('ホーム画面に置く', '', 'sheet', 'home')}${link('使い方', '', 'sheet', 'help')}${M.app ? link('このアプリの接続を切る', '', 'sheet', 'unpair', 'red') : ''}</ul>`],
    home() {
      const s = M.sh, c = s.code, left = c ? Math.max(0, Math.ceil((c.exp - Date.now()) / 1000)) : 0;
      const body = c && left
        ? `<div class="pcode"><b>${E(c.code.slice(0, 4) + ' ' + c.code.slice(4))}</b><p class="meta ptime">${ic('clock')}<span id="codeLeft">あと ${Math.floor(left / 60)}:${pad(left % 60)}</span></p><button class="btn go" data-a="copyCode">${s.copied ? 'コピーしました' : 'コピー'}</button></div>`
        : `<button class="btn${M.inst ? '' : ' go'}" data-a="installUrl">ブラウザーで開く</button><button class="btn${M.inst ? ' go' : ''}" data-a="code">数字を出す</button>`;
      const cut = s.ask ? '<div class="g2" style="margin-top:10px"><button class="btn" data-a="unpairAllAsk" data-v="0">やめる</button><button class="btn del" data-a="unpairAll">すべて切る</button></div>' : '<button class="plain unp" data-a="unpairAllAsk" data-v="1">すべてのアプリの接続を切る</button>';
      return ['ホーム画面に置く', `<div class="home-s">${body}${err}${cut}</div>`];
    },
    unpair: () => ['このアプリの接続を切る', `<div class="home-s">${err}<button class="btn del" data-a="unpair">接続を切る</button><button class="btn" data-a="hide">やめる</button></div>`],
    memoDel: (x, i) => { const n = i ? i.split(',').filter(Boolean).length : 0; return ['', `<button class="btn danger" data-a="del" data-i="${E(i)}">${n}件を削除</button>`]; },
    help: () => Guide.view()
  };
  const batchItems = () => (Array.isArray(M.tidyIds) ? M.tidyIds.map(find).filter((x) => x && !x.done && x.where !== 'mail' && !(M.tidyDone || []).includes(x.id)) : []);
  const tidyParts = () => {
    const { tidy, sel, mode, skip } = M, isBatch = Array.isArray(M.tidyIds) && M.tidyIds.length > 0;
    const peekIdx = M.peek != null ? M.peek : -1;
    const canBack = (isBatch || mode === 'one') && M.tidySeen.length > 0 && (peekIdx < 0 || peekIdx < M.tidySeen.length - 1);
    const backBtn = canBack ? `<button class="x" data-a="tidyBack" aria-label="前のカードを見る">${ic('back')}</button>` : '';
    if (isBatch) {
      const q = batchItems(), tot = q.length, batchTotal = Math.max(M.peak, tot + (M.tidyDone || []).length, M.tidyIds.length);
      let b;
      if (peekIdx >= 0 && M.tidySeen[peekIdx]) {
        const ps = M.tidySeen[peekIdx], cur = find(ps.id), titleTxt = cur ? cur.t : ps.t, metaTxt = cur ? sub(cur, 0, 1) : ps.meta;
        const stTxt = !cur ? '削除済み' : cur.done ? '完了' : cur.where === 'my' ? (cur.plan ? dn(cur.plan) : cur.due ? '期限 ' + dn(cur.due) : '日付なし') : name(cur.where);
        b = `<div class="deck"><div class="card one peek"><div class="mid"><div class="peek-bar"><span>前のカード</span></div><div class="ttl"><p class="big${titleTxt.length > 28 ? ' long' : ''}">${E(titleTxt)}</p>${metaTxt ? `<p class="meta" style="font-size:16px">${metaTxt}</p>` : ''}<p class="meta" style="margin-top:8px">${E(stTxt)}</p></div><div class="g2 act one-acts">${canBack ? `<button class="btn" data-a="tidyBack">さらに前</button>` : '<span></span>'}<button class="btn go" data-a="tidyPeekEnd">今のカードへ</button></div></div></div></div>`;
      } else if (!q.length) {
        b = M.loading ? none('読んでいるモ〜〜') : `<div class="card lap perch">${vx('joy')}<p class="big">終わったモ〜〜</p><p class="meta">今回の分はすべて見終わりました</p><button class="btn go" data-a="tidyClose">閉じる</button></div>`;
      } else {
        const x = [...q.filter((y) => y.id === M.front), ...q.filter((y) => y.id !== M.front)][0], u = sub(x, 0, 1), id = E(x.id);
        const nx = q.find((y) => y !== x);
        const canDue = !x.kl && !x.rep;
        const hero = `<div class="g2 one-hero"><button class="btn go" data-a="plan" data-f="plan" data-i="${id}" data-v="${M.T}">今日</button><button class="btn go" data-a="plan" data-f="plan" data-i="${id}" data-v="${day(1)}">明日</button></div>`;
        const subActs = `<div class="${canDue ? 'g2 ' : ''}one-sub"><button class="btn" data-a="sheet" data-v="date" data-i="${id}">その他</button>${canDue ? `<button class="btn ls" data-a="sheet" data-v="ddate" data-i="${id}">${ic('cal')}期限</button>` : ''}</div>`;
        b = `<div class="deck"><div class="card one" data-tidy-id="${id}"><div class="mid"><div class="ttl"><p class="big${x.t.length > 28 ? ' long' : ''}">${E(x.t)}</p>${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}</div><div class="one-acts">${hero}${subActs}<div class="g3 act"><button class="btn" data-a="skip" data-i="${id}">日付なし</button><button class="btn" data-a="done" data-v="${id}">完了</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button></div></div></div></div>${nx ? `<div class="card next" aria-hidden="true"><p class="big">${E(nx.t)}</p></div>` : ''}</div>`;
      }
      const head = top(`整理${M.at || tot ? `<span class="tidy-tot" aria-label="残り${tot}件">${tot}</span>` : ''}`, '', '', 0, backBtn) + (batchTotal ? gauge(batchTotal - tot, batchTotal, `整理の進み。あと${tot}件`) : '');
      return { head, body: b };
    }
    const tot = rest();
    M.peak = Math.max(M.peak, tot);
    let q = G[tidy](), b;
    const seg = `<div class="seg">${TIDY.map((k) => `<button data-a="tidy" data-v="${k}" aria-pressed="${k === tidy}">${k === '期限切れ' ? '期限超過' : k}<span>${cnt(G[k]())}</span></button>`).join('')}</div>`;
    const sw = `${backBtn}<button class="plain" data-a="mode">${mode === 'one' ? '一覧' : '1件ずつ'}</button>`;
    const bar = mode === 'one' || !q.length ? '' : `<div class="bar">${sel ? `<button class="plain" data-a="selall">全部選ぶ</button><span class="num" role="status">${sel.size ? sel.size + '件' : ''}</span>` : '<span></span>'}<button class="plain" data-a="select">${sel ? 'やめる' : '選択'}</button></div>`;
    if (mode === 'one') q = q.filter((x) => !x.done);
    if (mode === 'one' && peekIdx >= 0 && M.tidySeen[peekIdx]) {
      const ps = M.tidySeen[peekIdx], cur = find(ps.id), titleTxt = cur ? cur.t : ps.t, metaTxt = cur ? sub(cur, 0, 1) : ps.meta;
      const stTxt = !cur ? '削除済み' : cur.done ? '完了' : cur.where === 'my' ? (cur.plan ? dn(cur.plan) : 'タスク') : name(cur.where);
      b = `<div class="deck"><div class="card one peek"><div class="mid"><div class="peek-bar"><span>前のカード</span></div><div class="ttl"><p class="big${titleTxt.length > 28 ? ' long' : ''}">${E(titleTxt)}</p>${metaTxt ? `<p class="meta" style="font-size:16px">${metaTxt}</p>` : ''}<p class="meta" style="margin-top:8px">${E(stTxt)}</p></div><div class="g2 act one-acts">${canBack ? `<button class="btn" data-a="tidyBack">さらに前</button>` : '<span></span>'}<button class="btn go" data-a="tidyPeekEnd">今のカードへ</button></div></div></div></div>`;
    } else if (!q.length) b = M.loading && !M.at ? none('読んでいるモ〜〜') : none(tidy + 'はないモ〜〜', 'rest');
    else if (mode === 'one' && q.every((y) => skip.includes(y.id) && y.id !== M.front)) {
      const to = TIDY.slice(TIDY.indexOf(tidy) + 1).concat(TIDY).find((k) => k !== tidy && G[k]().some((y) => !y.done && !skip.includes(y.id)));
      b = `<div class="card lap perch">${vx('wave')}<p class="big">ひとまわりしたモ〜〜</p><p class="meta">スキップした${q.length}件は、そのまま残っています</p>${to ? `<button class="btn go" data-a="tidy" data-v="${to}">次は「${to}」</button>` : ''}<button class="btn${to ? '' : ' go'}" data-a="lap">もう一周する</button></div>`;
    } else if (mode === 'one') {
      const x = [...q.filter((y) => y.id === M.front), ...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)][0], u = sub(x, 0, 1), id = E(x.id);
      const nx = [...q.filter((y) => !skip.includes(y.id)), ...skip.map((i) => q.find((y) => y.id === i)).filter(Boolean)].find((y) => y !== x);
      const toMemo = tidy === '遅延' && !x.rep, canExt = tidy === '期限切れ' && !x.kl && !x.rep;
      const hero = `<div class="g2 one-hero"><button class="btn go" data-a="plan" data-f="plan" data-i="${id}" data-v="${M.T}">今日</button><button class="btn go" data-a="plan" data-f="plan" data-i="${id}" data-v="${day(1)}">明日</button></div>`;
      const subActs = `<div class="${canExt ? 'g2 ' : ''}one-sub"><button class="btn" data-a="sheet" data-v="date" data-i="${id}">その他</button>${canExt ? `<button class="btn ls" data-a="sheet" data-v="ddate" data-i="${id}">${ic('cal')}期限を延ばす</button>` : ''}</div>`;
      b = `<div class="deck"><div class="card one" data-tidy-id="${id}"><div class="mid"><div class="ttl"><p class="big${x.t.length > 28 ? ' long' : ''}">${E(x.t)}</p>${u ? `<p class="meta" style="font-size:16px">${u}</p>` : ''}</div><div class="one-acts">${hero}${subActs}<div class="${toMemo ? 'g4' : 'g3'} act">${toMemo ? `<button class="btn" data-a="plan" data-f="plan" data-i="${id}" data-v="">Inbox</button>` : ''}<button class="btn" data-a="done" data-v="${id}">完了</button><button class="btn" data-a="skip" data-i="${id}">スキップ</button><button class="btn del" data-a="del" data-i="${id}"${x.rep ? ' disabled' : ''}>削除</button></div></div></div></div>${nx ? `<div class="card next" aria-hidden="true"><p class="big">${E(nx.t)}</p></div>` : ''}</div>`;
    } else b = `<ul class="card">${q.map((x) => (sel ? `<li class="row pick${sel.has(x.id) ? ' on' : ''}"><button class="b" style="padding-left:0" data-a="tick" data-v="${E(x.id)}" aria-pressed="${sel.has(x.id)}"><span class="chk" style="flex:none">${checkMark}</span><span style="flex:1;overflow-wrap:anywhere">${E(x.t)}${sub(x) ? `<small>${sub(x)}</small>` : ''}</span></button></li>` : row(x))).join('')}</ul>`;
    const head = top(`整理${M.at ? `<span class="tidy-tot" aria-label="残り${tot}件">${tot}</span>` : ''}`, '', '', 0, sw) + (M.at && M.peak ? gauge(M.peak - tot, M.peak, `整理の進み。あと${tot}件`) : '') + `<div class="stk">${seg}${bar}</div>`;
    return { head, body: b };
  };

  return { tidyButton, note, memo, M, V, S, G, E, tells, ic, cnt, rest, dueBadge, TIDY, tidyParts, batchItems, kindOf, chips, pickCal, recentWho, gotRows, chain, hx, payText, kept, sub, pastDays, row, score, DIR, vx, season, streak, fin, live, late, find, name, day, dayOf, hm, atOf, md, dn, diff, yen, taskInit, taskDirty, fltActive, fltRange, filterItems, fltBarHtml, fltPopHtml, qwrapHtml, memoBulkHtml, canMemoPin, canMemoArch, canMemoUnarch, canMemoDone, canMemoDel };
})();
