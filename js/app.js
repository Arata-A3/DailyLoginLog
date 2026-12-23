// デイリーログ: ゲームごとの締め切りでチェックが外れるデイリーの管理
(function () {
  'use strict';

  const STORE_KEY = 'dailyloginlog-v1';
  const DAY_MIN = 24 * 60;
  const LOG_KEEP_DAYS = 120;
  const SOON_MIN = 60;

  const CATS = [
    { id: 'must', label: '必修', cls: 'cat-must' },
    { id: 'semi', label: '選択必修', cls: 'cat-semi' },
    { id: 'opt', label: '選択', cls: 'cat-opt' },
    { id: 'done', label: 'クリア済み', cls: 'cat-done' },
  ];
  const TABS = [...CATS.filter((c) => c.id !== 'done'), { id: 'long', label: '週・月・限定', cls: 'cat-long' }, { id: 'today', label: '今日済み', cls: 'cat-today' }];
  const catOf = (id) => CATS.find((c) => c.id === id) || CATS[2];
  // くり返し: 毎日のほかに、毎週・毎月・期間限定（期間中は毎日、または 1 回だけ）
  const KINDS = [
    { id: 'daily', label: '毎日' },
    { id: 'weekly', label: '毎週' },
    { id: 'monthly', label: '毎月' },
    { id: 'event', label: '期間限定' },
  ];
  const WDAYS = '日月火水木金土';
  const kindOf = (g) => (KINDS.some((k) => k.id === g.kind) ? g.kind : 'daily');
  const isDaily = (g) => kindOf(g) === 'daily';

  // 最初の一覧（例。README の「最初の一覧」）。締め切りは 0 時からの分。
  const INITIAL = [
    ['must', 24, ['例: 毎日ログインするRPG', '例: パズルゲーム']],
    ['must', 29, ['例: 放置ゲーム']],
    ['semi', 28, ['例: カードバトル']],
    ['semi', 33, ['例: 育成シミュレーション']],
    ['opt', 24, ['例: 位置情報ゲーム', '例: 漫画アプリ']],
    ['opt', 30, ['例: 対戦アクション']],
    ['done', 24, ['例: クリアしたゲーム']],
  ];

  // ---- アイコン ----
  const ICON_PATHS = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    cloudOff: '<path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3"/><path d="M1 1l22 22"/>',
    refresh: '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
    open: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17v-5"/><path d="M13 17V8"/><path d="M18 17v-8"/>',
    sp: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    pc: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    web: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    cs: '<path d="M6 11h4M8 9v4"/><path d="M15 12h.01M18 10h.01"/><path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.59l-.9 7.92A3 3 0 0 0 4.79 20c1 0 1.9-.6 2.3-1.5L8 16h8l.9 2.5c.4.9 1.3 1.5 2.3 1.5a3 3 0 0 0 2.99-3.49l-.9-7.92A4 4 0 0 0 17.32 5z"/>',
  };
  // 機種（いくつでも付けられる）
  const DEVS = [{ id: 'sp', label: 'スマホ' }, { id: 'pc', label: 'PC' }, { id: 'web', label: 'ブラウザ' }, { id: 'cs', label: 'ゲーム機' }];
  const devsOf = (g) => DEVS.filter((d) => (g.dev || []).includes(d.id));
  const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
  const fillIcons = (root) => root.querySelectorAll('[data-icon]').forEach((el) => { el.outerHTML = icon(el.dataset.icon); });

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---- 保存 ----
  function initialGames() {
    const out = [];
    INITIAL.forEach(([cat, hour, names]) => names.forEach((name) => out.push({ id: newId() + out.length, name, cat, deadline: hour * 60 })));
    return out;
  }
  // 同期: queue は Notion へまだ送っていない操作、checkPages はゲームごとの今の期間の記録のページ
  // prevPages は、ゲームごとの前の期間の記録のページ
  // sent と gone は、送ったばかり・消したばかりの記録のページ（Notion の読み出しに出てくるまでの遅れの分）
  function defaultSync() {
    return { enabled: false, key: '', queue: [], checkPages: {}, prevPages: {}, lastPull: 0, sent: {}, gone: {} };
  }
  function defaultState() {
    return {
      games: initialGames(),
      checks: {},
      prev: {}, // 前の期間のチェック（締め切りのあとで付けた分など）
      log: [],
      notified: {},
      settings: { tab: 'must', notify: false, before: 30, notifyCats: ['must', 'semi'], theme: 'auto' },
      sync: defaultSync(),
      lastVersion: null,
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return { state: defaultState(), fresh: true };
      const s = JSON.parse(raw);
      const d = defaultState();
      return {
        state: {
          games: Array.isArray(s.games) ? s.games : d.games,
          checks: s.checks || {},
          prev: s.prev || {},
          log: Array.isArray(s.log) ? s.log : [],
          notified: s.notified || {},
          settings: Object.assign(d.settings, s.settings || {}),
          sync: Object.assign(defaultSync(), s.sync || {}),
          lastVersion: s.lastVersion || null,
        },
        fresh: false,
      };
    } catch (_) {
      return { state: defaultState(), fresh: true };
    }
  }
  const loaded = load();
  const state = loaded.state;
  state.games.forEach((g, i) => { if (!Number.isFinite(g.order)) g.order = i; });
  // 畳んでいる区分（前の版はクリア済みだけ開け閉めできた）
  if (!Array.isArray(state.settings.folded)) state.settings.folded = [];
  if (!Array.isArray(state.settings.closed)) state.settings.closed = state.settings.doneOpen ? [] : ['done'];
  delete state.settings.doneOpen;
  delete state.settings.view;
  delete state.settings.showDone;
  if (!TABS.some((t) => t.id === state.settings.tab)) state.settings.tab = 'must';
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) { toast('保存できませんでした。'); }
  }

  // ---- 締め切りの計算 ----
  // 締め切りは「その日の 0 時からの分」。29 時なら翌日 5 時。毎日その時刻にチェックが外れる。
  // 毎週は曜日（wday）、毎月は日（mday）の 0 時から、期間限定は終わりの日（until）の 0 時からの分。
  function periodOf(game, now) {
    const k = kindOf(game);
    if (k === 'weekly') return weekPeriod(game, now);
    if (k === 'monthly') return monthPeriod(game, now);
    if (k === 'event' && game.once) return { start: 1, end: eventEnd(game), day: parseYmd(game.until) || new Date(0) };
    return dailyPeriod(game, now);
  }
  const dayOf = (ts) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  function weekPeriod(game, now) {
    const n = new Date(now);
    const w = Number.isFinite(game.wday) ? ((game.wday % 7) + 7) % 7 : 1;
    let end = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() - w + 7) % 7), 0, game.deadline);
    while (end.getTime() <= now) end = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 7, end.getHours(), end.getMinutes());
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 7, end.getHours(), end.getMinutes()).getTime();
    return { start, end: end.getTime(), day: dayOf(start) };
  }
  function monthPeriod(game, now) {
    const md = Math.min(Math.max(Math.round(game.mday) || 1, 1), 31);
    // 月の日数より大きい日は、その月の最後の日
    const endFor = (y, m) => new Date(y, m, Math.min(md, new Date(y, m + 1, 0).getDate()), 0, game.deadline).getTime();
    const n = new Date(now);
    const y = n.getFullYear();
    let m = n.getMonth() - 1;
    while (endFor(y, m) <= now) m++;
    const start = endFor(y, m - 1);
    return { start, end: endFor(y, m), day: dayOf(start) };
  }
  const parseYmd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  function eventEnd(game) {
    const d = parseYmd(game.until);
    return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, game.deadline).getTime() : Infinity;
  }
  // 期間限定で、終わりの時刻を過ぎたもの
  const isOver = (game, now) => kindOf(game) === 'event' && now >= eventEnd(game);
  function dailyPeriod(game, now) {
    const t = ((game.deadline % DAY_MIN) + DAY_MIN) % DAY_MIN;
    const n = new Date(now);
    let end = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 0, t);
    if (end.getTime() <= now) end = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, t);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1, 0, t);
    // この期間が何日の分か（29 時の締め切りなら、締め切りの前の日）
    const back = Math.floor(game.deadline / DAY_MIN);
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate() - back);
    return { start: start.getTime(), end: end.getTime(), day };
  }
  const isChecked = (game, now) => (state.checks[game.id] || 0) >= periodOf(game, now).start;
  // 前の期間（締め切りを過ぎたばかりの期間）
  const prevPeriodOf = (game, now) => { const p = periodOf(game, now); return p.start > 1 ? periodOf(game, p.start - 1) : { start: 0, end: 0, day: p.day }; };
  const inPeriod = (t, p) => t >= p.start && t < p.end;
  function prevDone(game, now) {
    const pp = prevPeriodOf(game, now);
    return inPeriod(state.checks[game.id] || 0, pp) || inPeriod(state.prev[game.id] || 0, pp);
  }
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hm = (ts) => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function deadlineLabel(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h}時${String(m).padStart(2, '0')}分` : `${h}時`;
  }
  // くり返しに合わせた締め切りの書き方（毎週は曜日、毎月は日、期間限定は終わりの日を付ける）
  function whenLabel(g) {
    const t = deadlineLabel(g.deadline);
    const k = kindOf(g);
    if (k === 'weekly') return `${WDAYS[Number.isFinite(g.wday) ? ((g.wday % 7) + 7) % 7 : 1]}曜${t}`;
    if (k === 'monthly') return `${(g.mday || 1) >= 31 ? '月末' : `${g.mday || 1}日`}${t}`;
    if (k === 'event' && g.once) { const d = parseYmd(g.until); return d ? `${d.getMonth() + 1}/${d.getDate()} ${t}` : t; }
    return t;
  }
  function leftLabel(ms) {
    const total = Math.max(1, Math.ceil(ms / 60000));
    const h = Math.floor(total / 60), m = total % 60;
    if (h >= 48) return h % 24 ? `あと${Math.floor(h / 24)}日${h % 24}時間` : `あと${h / 24}日`;
    if (!h) return `あと${m}分`;
    return m ? `あと${h}時間${m}分` : `あと${h}時間`;
  }

  // 前の版から上げたとき: 前の期間のチェックを記録から拾う
  if (!loaded.fresh && !('prev' in (JSON.parse(localStorage.getItem(STORE_KEY) || '{}')))) {
    const now = Date.now();
    state.games.forEach((g) => {
      const pp = prevPeriodOf(g, now);
      state.log.forEach((e) => {
        const t = Date.parse(e.time);
        if (e.gameId === g.id && inPeriod(t, pp)) state.prev[g.id] = Math.max(state.prev[g.id] || 0, t);
      });
    });
  }

  // ---- まとめ（階層） ----
  // まとめは g.group が true の行。中のゲームは g.parent にまとめの id を持ち、区分はまとめに従う。
  const byId = (id) => state.games.find((g) => g.id === id);
  const groupOf = (g) => { const p = g.parent && byId(g.parent); return p && p.group ? p : null; };
  const effCat = (g) => { const p = groupOf(g); return p ? p.cat : g.cat; };
  const kidsOf = (gid) => state.games.filter((g) => g.parent === gid && !g.group);
  // 区分のタブに出す、毎日の中のゲーム
  const dailyKidsOf = (gid) => kidsOf(gid).filter(isDaily);
  const topsOf = (cat) => state.games.filter((g) => g.cat === cat && !groupOf(g));
  const fullName = (g) => { const p = groupOf(g); return p ? `${p.name} ${g.name}` : g.name; };
  // イメージカラー（まとめの中のゲームは、色が無ければまとめの色）
  const colorOf = (g) => { const c = g.color || (groupOf(g) || {}).color; return /^#[0-9a-f]{6}$/i.test(c || '') ? c : null; };
  const gcAttr = (g) => { const c = colorOf(g); return c ? ` style="--gc:${c}"` : ''; };
  const nextOrder = () => Math.max(0, ...state.games.map((x) => x.order || 0)) + 1;

  // ---- チェック ----
  // 付け外ししたゲームは、しばらく元の場所に残してから移す（スクロール中の誤タップに気づけるように）
  const STAY_MS = 3000;
  const stay = new Map(); // キー → { was: 付け外しする前に済みだったか, timer, at: 付け外しした時刻 }
  function hold(key, was) {
    const s0 = stay.get(key);
    if (s0) clearTimeout(s0.timer);
    const timer = setTimeout(() => { stay.delete(key); render(); }, STAY_MS);
    stay.set(key, { was: s0 ? s0.was : was, timer, at: Date.now() });
  }
  // 移すまでの残りを、行の下端で縮むゲージで出す（描き直しても続きから縮む）
  function stayBar(key, isNow) {
    const s = stay.get(key);
    if (!s || s.was === isNow) return '';
    const gone = Math.min(STAY_MS, Date.now() - s.at);
    return `<span class="stay-bar" style="animation-duration:${STAY_MS}ms;animation-delay:-${gone}ms"></span>`;
  }
  // 一覧のどこに出すか（残しているものは付け外しする前の場所）
  const looksDone = (g, now) => (stay.has(g.id) ? stay.get(g.id).was : isChecked(g, now));
  const looksLateDone = (g, now) => (stay.has(`late:${g.id}`) ? stay.get(`late:${g.id}`).was : prevDone(g, now));
  function toggle(id) {
    const game = byId(id);
    if (!game || game.group) return;
    const now = Date.now();
    const p = periodOf(game, now);
    const was = isChecked(game, now);
    const prev = state.checks[id];
    if (was) {
      delete state.checks[id];
      state.log = state.log.filter((e) => !(e.gameId === id && e.date === ymd(p.day)));
      syncUncheck(id);
    } else {
      const t = now;
      // 前の期間のチェックが残っていたら、前の期間の分として移す
      if (prev && prev < p.start) {
        state.prev[id] = prev;
        if (state.sync.checkPages[id]) {
          state.sync.prevPages[id] = (state.sync.prevPages[id] || []).concat(state.sync.checkPages[id]);
          delete state.sync.checkPages[id];
        }
      }
      state.checks[id] = t;
      state.log.push({ date: ymd(p.day), gameId: id, name: fullName(game), cat: catOf(effCat(game)).label, time: new Date(t).toISOString() });
      const limit = now - LOG_KEEP_DAYS * DAY_MIN * 60000;
      state.log = state.log.filter((e) => Date.parse(e.time) >= limit);
      syncCheck(game, ymd(p.day), t);
    }
    hold(id, was);
    save();
    render();
  }

  // 締め切りを過ぎた前の期間の分を、締め切りの 1 分前のチェックとして付ける・外す
  function lateToggle(id) {
    const game = byId(id);
    if (!game || game.group) return;
    const now = Date.now();
    const pp = prevPeriodOf(game, now);
    const was = prevDone(game, now);
    if (was) {
      delete state.prev[id];
      if (inPeriod(state.checks[id] || 0, pp)) {
        // 締め切りを過ぎてまだ読み直していないときは、今のチェックの記録が前の期間の分
        delete state.checks[id];
        if (state.sync.checkPages[id]) {
          state.sync.prevPages[id] = (state.sync.prevPages[id] || []).concat(state.sync.checkPages[id]);
          delete state.sync.checkPages[id];
        }
      }
      state.log = state.log.filter((e) => !(e.gameId === id && e.date === ymd(pp.day)));
      syncUncheck(id, true);
    } else {
      const t = pp.end - 60000;
      state.prev[id] = t;
      state.log.push({ date: ymd(pp.day), gameId: id, name: fullName(game), cat: catOf(effCat(game)).label, time: new Date(t).toISOString() });
      syncCheck(game, ymd(pp.day), t, true);
    }
    hold(`late:${id}`, was);
    save();
    render();
  }

  // ---- 表示 ----
  let editing = false;
  let lastMinute = -1;

  function editBtns(game, opts, extra) {
    return `<div class="edit-btns">
          ${extra || ''}
          <button type="button" class="icon-btn" data-act="up" aria-label="上へ"${opts.first ? ' disabled' : ''}>${icon('up')}</button>
          <button type="button" class="icon-btn" data-act="down" aria-label="下へ"${opts.last ? ' disabled' : ''}>${icon('down')}</button>
          <button type="button" class="icon-btn" data-act="edit" aria-label="${esc(game.name)}を編集">${icon('edit')}</button>
        </div>`;
  }

  function rowHtml(game, now, opts) {
    const cat = catOf(effCat(game));
    const p = periodOf(game, now);
    const checked = isChecked(game, now);
    const soon = p.end - now <= SOON_MIN * 60000;
    const tag = opts.showTag ? `<span class="tag">${esc(cat.label)}</span>` : '';
    const name = opts.full ? fullName(game) : game.name;
    const child = opts.child ? ' child' : '';
    if (editing) {
      const catBtn = opts.child ? '' : `<button type="button" class="tag tag-btn" data-act="cat" aria-label="${esc(game.name)}の区分を変える">${esc(cat.label)}${icon('down')}</button>`;
      return `<div class="row editing ${cat.cls}${child}" data-id="${esc(game.id)}"${gcAttr(game)}>
        <div class="main"><span class="name">${esc(name)}</span><span class="meta">${catBtn}${kindTag(game)}<span>${whenLabel(game)}まで</span></span></div>
        ${editBtns(game, opts)}</div>`;
    }
    const left = checked
      ? `<span class="left"><b>済み</b> ${checkedLabel(state.checks[game.id], now)}</span>`
      : `<span class="left"><b>${leftLabel(p.end - now)}</b> ${whenLabel(game)}まで</span>`;
    const kind = opts.showKind ? kindTag(game) : '';
    return `<button type="button" class="row ${cat.cls}${child}${checked ? ' checked' : ''}${soon ? ' soon' : ''}" data-id="${esc(game.id)}" aria-pressed="${checked}"${gcAttr(game)}>
      <span class="box">${icon('check')}</span>
      <span class="main"><span class="name">${esc(name)}</span>${kind}${tag}</span>
      ${devHtml(game)}${left}${openHtml(game, name)}${stayBar(game.id, checked)}</button>`;
  }

  // 機種の札。位置がそろうよう、どれかのゲームに機種があれば札の無い行にも同じ幅の場所を取る
  function devHtml(game) {
    if (!state.games.some((g) => g.dev && g.dev.length)) return '';
    const ds = devsOf(game);
    if (!ds.length) return '<span class="dev none"></span>';
    const label = ds.map((d) => d.label).join('・');
    const text = ds.length === 1 ? `<span>${esc(ds[0].label)}</span>` : '';
    return `<span class="dev" title="${esc(label)}" aria-label="${esc(label)}">${ds.map((d) => icon(d.id)).join('')}${text}</span>`;
  }
  // 開くボタン。どれかの行にあれば、無い行にも同じ幅の場所を取る
  function openHtml(game, name) {
    const url = linkOf(game);
    if (url) return `<span class="open-btn" data-open="${esc(game.id)}" title="${esc(name)}を開く">${icon('open')}</span>`;
    return state.games.some((g) => !g.group && linkOf(g)) ? '<span class="open-btn none"></span>' : '';
  }

  // 毎日のほかは、くり返しの札を付ける
  function kindTag(g) {
    if (isDaily(g)) return '';
    let label = KINDS.find((k) => k.id === kindOf(g)).label;
    if (kindOf(g) === 'event') {
      const d = parseYmd(g.until);
      label = g.once ? '1回' : d ? `${d.getMonth() + 1}/${d.getDate()}まで` : label;
    }
    return `<span class="tag kind">${esc(label)}</span>`;
  }
  // 済みにした時刻（今日でなければ日付も）
  function checkedLabel(ts, now) {
    const d = new Date(ts);
    return dayOf(ts).getTime() === dayOf(now).getTime() ? hm(ts) : `${d.getMonth() + 1}/${d.getDate()} ${hm(ts)}`;
  }
  // 開いている端末に合うリンク（片方だけならそれ）
  const isMobile = () => !!((navigator.userAgentData && navigator.userAgentData.mobile)
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)));
  const safeLink = (u) => (u && !/^\s*(javascript|data|vbscript):/i.test(u) ? u.trim() : null);
  // もう片方の端末のストア（PC での Play ストア、スマホでの Steam）は開いても遊べないので使わない
  const storeOf = (u, re) => (u && re.test(u) ? null : u);
  const linkOf = (g) => safeLink(isMobile()
    ? (g.linkSp || storeOf(g.linkPc, /^https?:\/\/store\.steampowered\.com\//i))
    : (g.linkPc || storeOf(g.linkSp, /^https?:\/\/play\.google\.com\//i)));
  // ストアのページの URL を、ゲームを起動するリンクに直す
  function launchUrl(url) {
    const play = /^https?:\/\/play\.google\.com\/store\/apps\/details\?(?:.*&)?id=([\w.]+)/i.exec(url);
    if (play && /Android/i.test(navigator.userAgent)) {
      return `intent://launch?id=${play[1]}#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    }
    const steam = /^https?:\/\/store\.steampowered\.com\/app\/(\d+)/i.exec(url);
    if (steam && !isMobile()) return `steam://rungameid/${steam[1]}`;
    return url;
  }
  function openLink(raw) {
    const url = launchUrl(raw);
    if (/^https?:/i.test(url)) window.open(url, '_blank', 'noopener');
    else location.href = url; // ゲームを起動するリンク（steam:// など）
  }

  // まとめの行と、その下の中のゲーム
  function groupHtml(group, now, opts) {
    const cat = catOf(group.cat);
    const kids = editing ? kidsOf(group.id) : dailyKidsOf(group.id);
    const n = kids.filter((g) => isChecked(g, now)).length;
    let head;
    if (editing) {
      const catBtn = `<button type="button" class="tag tag-btn" data-act="cat" aria-label="${esc(group.name)}の区分を変える">${esc(cat.label)}${icon('down')}</button>`;
      const addKid = `<button type="button" class="icon-btn" data-add-kid="${esc(group.id)}" aria-label="${esc(group.name)}の中に追加">${icon('plus')}</button>`;
      head = `<div class="row editing group-row ${cat.cls}" data-id="${esc(group.id)}"${gcAttr(group)}>
        <div class="main"><span class="name">${icon('layers')}${esc(group.name)}</span><span class="meta">${catBtn}<span>${kids.length}個</span></span></div>
        ${editBtns(group, opts, addKid)}</div>`;
    } else {
      const todo = kids.filter((g) => !isChecked(g, now));
      const end = todo.length ? Math.min(...todo.map((g) => periodOf(g, now).end)) : 0;
      const soon = end && end - now <= SOON_MIN * 60000;
      const left = end ? `<span class="left"><b>${leftLabel(end - now)}</b></span>` : '<span class="left"><b>済み</b></span>';
      const tag = opts.showTag ? `<span class="tag">${esc(cat.label)}</span>` : '';
      const open = !state.settings.folded.includes(group.id);
      head = `<button type="button" class="row group-row ${cat.cls}${soon ? ' soon' : ''}${end ? '' : ' checked'}" data-id="${esc(group.id)}" aria-expanded="${open}"${gcAttr(group)}>
        <span class="main"><span class="name">${icon('layers')}${esc(group.name)}</span><span class="count">${n}/${kids.length}</span>${tag}</span>${left}<span class="fold">${icon('chev')}</span></button>`;
      if (!open) return `<div class="tree ${cat.cls}">${head}</div>`;
    }
    // 今日済みでは、中のゲームも済んだものだけを済ませた新しい順に
    const sorted = editing ? kids : opts.doneOnly
      ? kids.filter((g) => looksDone(g, now)).sort((a, b) => (state.checks[b.id] || 0) - (state.checks[a.id] || 0))
      : kids.slice().sort((a, b) => periodOf(a, now).end - periodOf(b, now).end);
    const rows = sorted.length
      ? sorted.map((g, i) => rowHtml(g, now, { child: true, first: i === 0, last: i === sorted.length - 1 })).join('')
      : `<p class="empty">${editing ? '中のゲームがありません。＋から足せます' : '中のゲームがありません'}</p>`;
    return `<div class="tree ${cat.cls}">${head}<div class="kids">${rows}</div></div>`;
  }

  // 区分のまだのもの（1 つのゲームか、まだのゲームが残っているまとめ）を締め切り順に
  function todoHtml(cat, now, opts) {
    const items = [];
    topsOf(cat).forEach((g, i) => {
      if (g.group) {
        const todo = dailyKidsOf(g.id).filter((k) => !isChecked(k, now));
        const shown = dailyKidsOf(g.id).filter((k) => !looksDone(k, now));
        if (shown.length) items.push({ g, i, end: Math.min(...(todo.length ? todo : shown).map((k) => periodOf(k, now).end)) });
      } else if (isDaily(g) && !looksDone(g, now)) items.push({ g, i, end: periodOf(g, now).end });
    });
    items.sort((x, y) => (x.end - y.end) || (x.i - y.i));
    return { count: items.length, html: items.map((it) => (it.g.group ? groupHtml(it.g, now, opts) : rowHtml(it.g, now, opts))).join('') };
  }

  // 締め切りを過ぎた前の期間で、まだのもの（締め切りの新しい順）
  function lateHtml(cat, now) {
    const list = state.games
      .filter((g) => !g.group && isDaily(g) && effCat(g) === cat && !looksLateDone(g, now))
      .map((g) => ({ g, pp: prevPeriodOf(g, now) }))
      .sort((x, y) => (x.pp.end - y.pp.end) || (x.g.order - y.g.order));
    if (!list.length) return '';
    const rows = list.map(({ g, pp }) => `<button type="button" class="row late ${catOf(cat).cls}${prevDone(g, now) ? ' checked' : ''}" data-id="${esc(g.id)}" data-late="1"${gcAttr(g)}>
      <span class="box">${icon('check')}</span>
      <span class="main"><span class="name">${esc(fullName(g))}</span></span>
      ${devHtml(g)}<span class="left"><b>${pp.day.getMonth() + 1}/${pp.day.getDate()}の分</b> ${deadlineLabel(g.deadline)}で締め切り</span>${stayBar(`late:${g.id}`, prevDone(g, now))}</button>`).join('');
    const open = !state.settings.closed.includes('late');
    return `<details class="group late-group ${catOf(cat).cls}" id="grp-late"${open ? ' open' : ''}><summary>${icon('chev').replace('class="ic"', 'class="ic chev"')}<span class="bar"></span>締め切りを過ぎたもの<span class="count">${list.length}</span><span class="late-note">チェックすると前の日の分が済みになります</span></summary><div class="rows">${rows}</div></details>`;
  }

  // 区分の中を全部（編集のとき・クリア済み）
  function allHtml(cat, now) {
    const tops = topsOf(cat);
    return tops.map((g, i) => {
      const opts = { first: i === 0, last: i === tops.length - 1 };
      return g.group ? groupHtml(g, now, opts) : rowHtml(g, now, opts);
    }).join('');
  }

  function render() {
    const now = Date.now();
    lastMinute = Math.floor(now / 60000);
    const d = new Date(now);
    const wd = '日月火水木金土'[d.getDay()];
    $('now').textContent = `${d.getMonth() + 1}月${d.getDate()}日 ${wd}曜 ${hm(now)}`;
    $('btn-edit').setAttribute('aria-pressed', editing);

    // タブ: 区分ごとのまだのもの と、今日済みのもの
    const tab = state.settings.tab;
    const daily = state.games.filter((g) => !g.group && isDaily(g) && effCat(g) !== 'done');
    // 毎週・毎月・期間限定のもの
    const longs = state.games.filter((g) => !g.group && !isDaily(g) && effCat(g) !== 'done' && !isOver(g, now));
    const doneToday = daily.filter((g) => isChecked(g, now));
    const left = (cat) => daily.filter((g) => effCat(g) === cat && !looksDone(g, now)).length;
    $('tabs').hidden = editing;
    $('tabs').innerHTML = TABS.map((t) => {
      let count;
      if (t.id === 'today') count = `${doneToday.length}`;
      else {
        const gs = t.id === 'long' ? longs : daily.filter((g) => effCat(g) === t.id);
        const n = gs.filter((g) => isChecked(g, now)).length;
        count = gs.length && n === gs.length ? '完了' : `${n}/${gs.length}`;
      }
      const full = count === '完了' ? ' full' : '';
      return `<button type="button" role="tab" class="tab ${t.cls}${full}" data-tab="${t.id}" aria-selected="${t.id === tab}">${esc(t.label)}<small>${count}</small></button>`;
    }).join('');

    let html = '';
    if (editing) {
      html = CATS.map((c) => {
        const n = topsOf(c.id).length;
        const add = `<span class="adds"><button type="button" class="btn small" data-add="${c.id}">${icon('plus')}ゲーム</button><button type="button" class="btn small" data-add-group="${c.id}">${icon('layers')}まとめ</button></span>`;
        return `<section class="group ${c.cls}"><div class="group-head"><span class="bar"></span>${esc(c.label)}${add}</div><div class="rows">${n ? allHtml(c.id, now) : '<p class="empty">ありません</p>'}</div></section>`;
      }).join('');
    } else if (tab === 'long') {
      const byEnd = (x, y) => (periodOf(x, now).end - periodOf(y, now).end) || (x.order - y.order);
      const todo = longs.filter((g) => !looksDone(g, now)).sort(byEnd);
      const done = longs.filter((g) => looksDone(g, now)).sort(byEnd);
      const rows = (list) => list.map((g) => rowHtml(g, now, { showTag: true, full: true, showKind: true })).join('');
      if (!longs.length) html = '<p class="empty">ありません。編集でくり返しを毎週・毎月・期間限定にすると、ここに出ます。</p>';
      else {
        html = todo.length ? `<div class="rows">${rows(todo)}</div>` : `<p class="all-clear">${icon('check')}全部済みました</p>`;
        if (done.length) html += `<div class="next-head cat-today"><span class="bar"></span>済み ${done.length}件</div><div class="rows">${rows(done)}</div>`;
      }
    } else if (tab === 'today') {
      // 1 つのゲームと、済んだものがあるまとめを、済ませた新しい順に
      const at = (g) => state.checks[g.id] || 0;
      const items = [];
      state.games.filter((g) => !groupOf(g) && effCat(g) !== 'done').forEach((g) => {
        if (g.group) {
          const done = dailyKidsOf(g.id).filter((k) => looksDone(k, now));
          if (done.length) items.push({ g, t: Math.max(...done.map(at)) });
        } else if (isDaily(g) && looksDone(g, now)) items.push({ g, t: at(g) });
      });
      items.sort((x, y) => y.t - x.t);
      const opts = { showTag: true, doneOnly: true };
      html = `<div class="rows">${items.length ? items.map((it) => (it.g.group ? groupHtml(it.g, now, opts) : rowHtml(it.g, now, opts))).join('') : '<p class="empty">まだありません</p>'}</div>`;
      const cleared = topsOf('done');
      if (cleared.length) {
        const open = !state.settings.closed.includes('done');
        html += `<details class="group cat-done" id="grp-done"${open ? ' open' : ''}><summary>${icon('chev').replace('class="ic"', 'class="ic chev"')}<span class="bar"></span>クリア済みのゲーム<span class="count">${cleared.length}</span></summary><div class="rows">${allHtml('done', now)}</div></details>`;
      }
    } else {
      const total = daily.filter((g) => effCat(g) === tab).length;
      const late = lateHtml(tab, now);
      const todo = todoHtml(tab, now, {});
      html = `<div class="rows">${todo.html}</div>`;
      if (!total && !topsOf(tab).length) html = '<p class="empty">ありません。長押しや右上の編集から、ほかの区分のゲームを移せます。</p>';
      else if (!todo.count) {
        html = `<p class="all-clear">${icon('check')}${esc(catOf(tab).label)}は全部済みました</p>`;
        // 全部済んでも、ほかの区分のまだのものを見落とさないように続けて出す
        const next = CATS.slice(CATS.findIndex((c) => c.id === tab) + 1).find((c) => c.id !== 'done' && left(c.id));
        if (next) {
          html += `<div class="next-head ${next.cls}"><span class="bar"></span>${esc(next.label)}がまだ ${left(next.id)}件</div><div class="rows">${todoHtml(next.id, now, {}).html}</div>`;
        }
      }
      html = late + html;
    }
    $('list').innerHTML = html;
    [['grp-done', 'done'], ['grp-late', 'late']].forEach(([elId, key]) => {
      const det = $(elId);
      if (det) det.addEventListener('toggle', () => {
        const c = state.settings.closed.filter((x) => x !== key);
        if (!det.open) c.push(key);
        state.settings.closed = c;
        save();
      });
    });
  }

  $('tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (!t || t.dataset.tab === state.settings.tab) return;
    state.settings.tab = t.dataset.tab;
    save();
    render();
    window.scrollTo(0, 0);
  });

  $('list').addEventListener('click', (e) => {
    if (Date.now() - longAt < 800) { longAt = 0; return; } // 長押しのあとに来るクリック
    const add = e.target.closest('[data-add]');
    if (add) { openGame(null, { cat: add.dataset.add }); return; }
    const addGroup = e.target.closest('[data-add-group]');
    if (addGroup) { openGame(null, { cat: addGroup.dataset.addGroup, group: true }); return; }
    const addKid = e.target.closest('[data-add-kid]');
    if (addKid) { openGame(null, { parent: addKid.dataset.addKid }); return; }
    const open = e.target.closest('[data-open]');
    if (open && !editing) { const g = byId(open.dataset.open); const url = g && linkOf(g); if (url) openLink(url); return; }
    const row = e.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;
    if (!editing && row.classList.contains('group-row')) { fold(id); return; }
    // チェックはチェック欄を押したときだけ（キーボードの Enter・Space は行のままでよい）
    if (!editing && !e.target.closest('.box') && e.detail !== 0) return;
    if (!editing && row.dataset.late) { lateToggle(id); return; }
    if (!editing) { toggle(id); return; }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'edit') openGame(id);
    else if (act.dataset.act === 'cat') openCat(id);
    else move(id, act.dataset.act === 'up' ? -1 : 1);
  });

  // まとめの行を押すと、中のゲームを畳む・開く
  function fold(id) {
    const f = state.settings.folded;
    const i = f.indexOf(id);
    if (i < 0) f.push(id); else f.splice(i, 1);
    save();
    render();
  }

  // 行を長押し（PC では右クリック）すると区分を選べる
  let press = null;
  let longAt = 0;
  const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
  $('list').addEventListener('pointerdown', (e) => {
    cancelPress();
    const row = e.target.closest('.row');
    if (!row || editing || e.button) return;
    const id = row.dataset.id;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      press = null;
      longAt = Date.now();
      if (navigator.vibrate) navigator.vibrate(15);
      openCat(id);
    }, 500) };
  });
  $('list').addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
  });
  ['pointerup', 'pointercancel'].forEach((t) => $('list').addEventListener(t, cancelPress));
  $('list').addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    cancelPress();
    if (!dlgCat.open) openCat(row.dataset.id);
  });

  // ---- 区分を変える ----
  const dlgCat = $('dlg-cat');
  let catId = null;
  let catOpenedAt = 0;
  function openCat(id) {
    const g = byId(id);
    if (!g) return;
    catId = id;
    catOpenedAt = Date.now();
    const cur = effCat(g);
    $('cat-title').textContent = fullName(g);
    $('cat-note').textContent = groupOf(g) ? `ほかの区分にすると「${groupOf(g).name}」のまとめから出ます。` : g.group ? '中のゲームもいっしょに移ります。' : '';
    $('cat-list').innerHTML = CATS.map((c) => `<button type="button" class="cat-choice ${c.cls}" data-cat="${c.id}" aria-current="${c.id === cur}"><span class="bar"></span>${esc(c.label)}${c.id === cur ? icon('check') : ''}</button>`).join('');
    dlgCat.showModal();
  }
  // 区分の最後に移す。まとめの中のゲームはまとめから出す。
  function placeLast(g, cat) {
    state.games = state.games.filter((x) => x !== g);
    const idx = state.games.map((x) => (groupOf(x) ? null : x.cat)).lastIndexOf(cat);
    g.cat = cat;
    g.order = nextOrder();
    if (idx < 0) state.games.push(g); else state.games.splice(idx + 1, 0, g);
  }
  function setCat(id, cat) {
    const g = byId(id);
    if (!g || effCat(g) === cat) return;
    const wasIn = groupOf(g);
    placeLast(g, cat);
    if (wasIn) {
      g.name = `${wasIn.name} ${g.name}`;
      g.parent = null;
      syncGameUpdate(g, { name: g.name, cat, order: g.order, parent: null });
    } else syncGameUpdate(g, { cat, order: g.order });
    if (g.group) kidsOf(g.id).forEach((k) => { k.cat = cat; syncGameUpdate(k, { cat }); });
    save();
    render();
    toast(`「${fullName(g)}」を${catOf(cat).label}にしました。`);
  }
  $('cat-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    dlgCat.close();
    setCat(catId, b.dataset.cat);
  });
  $('cat-close').addEventListener('click', () => dlgCat.close());
  $('cat-edit').addEventListener('click', () => { dlgCat.close(); openGame(catId); });
  dlgCat.addEventListener('click', (e) => { if (e.target === dlgCat && Date.now() - catOpenedAt > 400) dlgCat.close(); });

  // 同じ並び（区分の中、またはまとめの中）で 1 つ上・下と入れ替える
  function move(id, dir) {
    const g = byId(id);
    const p = groupOf(g);
    const same = p ? kidsOf(p.id) : topsOf(g.cat);
    const i = same.indexOf(g), j = i + dir;
    if (j < 0 || j >= same.length) return;
    const a = state.games.indexOf(same[i]), b = state.games.indexOf(same[j]);
    [state.games[a], state.games[b]] = [state.games[b], state.games[a]];
    [same[i].order, same[j].order] = [same[j].order, same[i].order];
    if (same[i].order === same[j].order) same[j === i + 1 ? i : j].order -= 0.5;
    syncGameUpdate(same[i], { order: same[i].order });
    syncGameUpdate(same[j], { order: same[j].order });
    save();
    render();
  }

  $('btn-edit').addEventListener('click', () => { editing = !editing; render(); });

  // ---- ゲーム・まとめの追加と編集 ----
  const dlgGame = $('dlg-game');
  let editingId = null;
  let editingGroup = false;
  $('g-cat').innerHTML = CATS.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join('');

  function updateHint() {
    const h = parseInt($('g-hour').value, 10);
    const m = parseInt($('g-min').value, 10) || 0;
    if (!Number.isFinite(h) || h < 0 || h > 47) { $('g-hint').textContent = '0から47までの数で入れてください。'; return; }
    const mm = m ? `${String(m).padStart(2, '0')}分` : '';
    const kind = $('g-kind').value;
    const md = parseInt($('g-mday').value, 10);
    const until = parseYmd($('g-until').value);
    if (kind === 'monthly' && !(md >= 1 && md <= 31)) { $('g-hint').textContent = '日は1から31までの数で入れてください。'; return; }
    if (kind === 'event' && !until) { $('g-hint').textContent = '終わりの日を入れてください。'; return; }
    const base = {
      daily: 'その日',
      weekly: `毎週${WDAYS[$('g-wday').value]}曜`,
      monthly: md >= 31 ? '毎月の最後の日' : `毎月${md}日`,
      event: until ? `${until.getMonth() + 1}月${until.getDate()}日` : '',
    }[kind];
    const at = h >= 24 ? `${base}の次の日の${h - 24}時${mm}` : `${base}の${h}時${mm}`;
    $('g-hint').textContent = kind === 'event'
      ? `${at}に終わり、一覧から消えます。${$('g-once-1').checked ? '' : '毎日のチェックは、その時刻に外れます。'}`
      : `${kind === 'daily' ? at.replace(/^その日の/, h >= 24 ? '' : 'その日の') : at}に締め切り、チェックが外れます。`;
  }
  // くり返しに合わせて、曜日・日・終わりの日の欄を出す
  function syncKindField() {
    const k = $('g-kind').value;
    $('g-wday-row').hidden = k !== 'weekly';
    $('g-mday-row').hidden = k !== 'monthly';
    $('g-until-row').hidden = k !== 'event';
    $('g-once-row').hidden = k !== 'event';
    $('g-time-label').textContent = k === 'event' ? '終わりの時刻' : '締め切り';
    updateHint();
  }
  $('g-hour').addEventListener('input', updateHint);
  $('g-min').addEventListener('change', updateHint);
  ['g-kind', 'g-wday', 'g-until', 'g-once-0', 'g-once-1'].forEach((id) => $(id).addEventListener('change', syncKindField));
  $('g-mday').addEventListener('input', updateHint);
  // まとめに入れると、区分はまとめに合わせる
  function syncParentField() {
    const p = byId($('g-parent').value);
    $('g-cat').disabled = !!p;
    if (p) $('g-cat').value = p.cat;
  }
  $('g-parent').addEventListener('change', syncParentField);
  function syncColorField() { $('g-color').disabled = !$('g-color-on').checked; }
  $('g-color-on').addEventListener('change', syncColorField);
  $('g-color').addEventListener('input', () => { $('g-color-on').checked = true; });

  function openGame(id, opt) {
    opt = opt || {};
    editingId = id;
    const g = id ? byId(id) : null;
    editingGroup = g ? !!g.group : !!opt.group;
    const what = editingGroup ? 'まとめ' : 'ゲーム';
    $('game-title').textContent = `${what}を${g ? '編集' : '追加'}`;
    $('g-name').value = g ? g.name : '';
    const parentId = g ? (groupOf(g) ? g.parent : '') : (opt.parent || '');
    $('g-cat').value = g ? effCat(g) : (opt.cat || (byId(parentId) || {}).cat || 'opt');
    $('g-parent').innerHTML = '<option value="">入れない</option>' + CATS.map((c) => {
      const gs = state.games.filter((x) => x.group && x.cat === c.id);
      return gs.length ? `<optgroup label="${esc(c.label)}">${gs.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>` : '';
    }).join('');
    $('g-parent').value = parentId;
    $('g-parent-row').hidden = editingGroup;
    $('g-time-field').hidden = editingGroup;
    const dl = g ? g.deadline : (byId(parentId) && kidsOf(parentId)[0] ? kidsOf(parentId)[0].deadline : 24 * 60);
    $('g-hour').value = Math.floor(dl / 60);
    $('g-min').value = String(dl % 60 - (dl % 15));
    $('g-hour').required = !editingGroup;
    $('g-delete').hidden = !g;
    $('g-color-on').checked = !!(g && g.color);
    $('g-color').value = (g && g.color) || '#888888';
    $('g-kind-box').hidden = editingGroup;
    $('g-link-box').hidden = editingGroup;
    $('g-kind').value = g ? kindOf(g) : 'daily';
    $('g-wday').value = String(g && Number.isFinite(g.wday) ? g.wday : 1);
    $('g-mday').value = String((g && g.mday) || 1);
    $('g-until').value = (g && g.until) || '';
    $('g-once-1').checked = !!(g && g.once);
    $('g-once-0').checked = !(g && g.once);
    $('g-dev-box').hidden = editingGroup;
    const devs = (g && g.dev) || [];
    $('g-dev').innerHTML = DEVS.map((d) => `<button type="button" class="btn small dev-pick" data-dev="${d.id}" aria-pressed="${devs.includes(d.id)}">${icon(d.id)}${esc(d.label)}</button>`).join('');
    $('g-link-sp').value = (g && g.linkSp) || '';
    $('g-link-pc').value = (g && g.linkPc) || '';
    syncColorField();
    syncParentField();
    syncKindField();
    dlgGame.showModal();
    if (!g) $('g-name').focus();
  }
  $('g-dev').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dev]');
    if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
  });
  $('g-cancel').addEventListener('click', () => dlgGame.close());
  $('form-game').addEventListener('submit', (e) => {
    const name = $('g-name').value.trim();
    const h = editingGroup ? 24 : parseInt($('g-hour').value, 10);
    if (!name || !Number.isFinite(h) || h < 0 || h > 47) { e.preventDefault(); updateHint(); return; }
    const deadline = h * 60 + (editingGroup ? 0 : parseInt($('g-min').value, 10) || 0);
    const parent = editingGroup ? null : ($('g-parent').value || null);
    const cat = parent ? byId(parent).cat : $('g-cat').value;
    const color = $('g-color-on').checked ? $('g-color').value : null;
    // くり返しとリンク（まとめには無い）
    const kind = editingGroup ? 'daily' : $('g-kind').value;
    const rep = {
      kind,
      wday: kind === 'weekly' ? parseInt($('g-wday').value, 10) : null,
      mday: kind === 'monthly' ? parseInt($('g-mday').value, 10) : null,
      until: kind === 'event' ? $('g-until').value : null,
      once: kind === 'event' && $('g-once-1').checked,
      linkSp: editingGroup ? null : safeLink($('g-link-sp').value) || null,
      linkPc: editingGroup ? null : safeLink($('g-link-pc').value) || null,
      dev: editingGroup ? [] : [...$('g-dev').querySelectorAll('[aria-pressed="true"]')].map((b) => b.dataset.dev),
    };
    if (kind === 'monthly' && !(rep.mday >= 1 && rep.mday <= 31)) { e.preventDefault(); updateHint(); return; }
    if (kind === 'event') {
      if (!parseYmd(rep.until)) { e.preventDefault(); updateHint(); return; }
      if (isOver({ ...rep, deadline }, Date.now())) { e.preventDefault(); $('g-hint').textContent = '終わりの時刻が過ぎています。'; return; }
    }
    const g = editingId && byId(editingId);
    if (g && g.group) {
      const catChanged = g.cat !== cat;
      if (catChanged) placeLast(g, cat);
      Object.assign(g, { name, color });
      syncGameUpdate(g, catChanged ? { name, color, cat, order: g.order } : { name, color });
      if (catChanged) kidsOf(g.id).forEach((k) => { k.cat = cat; syncGameUpdate(k, { cat }); });
    } else if (g) {
      const fields = { name, cat, deadline, color, ...rep };
      // 締め切りやくり返しを変えて今の期間から外れるチェックは、Notion の記録も外す
      if (isChecked(g, Date.now()) && !isChecked({ ...g, deadline, ...rep }, Date.now())) {
        delete state.checks[g.id];
        syncUncheck(g.id);
      }
      const oldParent = groupOf(g) ? g.parent : null;
      if (parent !== oldParent || (!parent && g.cat !== cat)) {
        // まとめや区分が変わったら、新しい並びの最後に入れる
        g.parent = parent;
        if (parent) { g.cat = cat; g.order = nextOrder(); } else placeLast(g, cat);
        Object.assign(fields, { parent, order: g.order });
      }
      Object.assign(g, { name, cat, deadline, color, ...rep });
      syncGameUpdate(g, fields);
    } else {
      const ng = { id: (state.sync.enabled ? 'tmp-' : '') + newId(), name, cat, deadline, order: nextOrder(), parent, color, ...rep };
      if (editingGroup) Object.assign(ng, { group: true, parent: null });
      if (parent) state.games.push(ng);
      else {
        const idx = state.games.map((x) => (groupOf(x) ? null : x.cat)).lastIndexOf(cat);
        if (idx < 0) state.games.push(ng); else state.games.splice(idx + 1, 0, ng);
      }
      if (state.sync.enabled) enqueue({ t: 'addGame', localId: ng.id });
    }
    save();
    render();
  });
  $('g-delete').addEventListener('click', () => {
    const g = byId(editingId);
    if (!g) return;
    const kids = g.group ? kidsOf(g.id) : [];
    const msg = kids.length
      ? `まとめ「${g.name}」を消しますか？中の ${kids.length} 個のゲームは消さずに、まとめの外に出します。`
      : `「${g.name}」を一覧から消しますか？`;
    if (!confirm(msg)) return;
    // 中のゲームは、まとめの名前を付けて外に出す
    kids.forEach((k) => { k.name = `${g.name} ${k.name}`; k.parent = null; syncGameUpdate(k, { name: k.name, parent: null }); });
    state.games = state.games.filter((x) => x.id !== g.id);
    delete state.checks[g.id];
    syncGameDelete(g.id);
    save();
    dlgGame.close();
    render();
    toast(`「${g.name}」を消しました。`);
  });

  // ---- 設定 ----
  const dlgSet = $('dlg-settings');
  $('s-cats').innerHTML = CATS.map((c) => `<label><input type="checkbox" value="${c.id}">${esc(c.label)}</label>`).join('');

  function permText() {
    if (!('Notification' in window)) return 'このブラウザではお知らせを出せません。iPhone ではホーム画面に追加して開くと出せます。';
    if (Notification.permission === 'denied') return 'お知らせがブロックされています。ブラウザの設定で、このページのお知らせを許可してください。';
    return '';
  }
  function fillSettings() {
    const s = state.settings;
    $('s-notify').checked = s.notify;
    $('s-before').value = String(s.before);
    $('s-cats').querySelectorAll('input').forEach((el) => { el.checked = s.notifyCats.includes(el.value); });
    $('s-perm').textContent = s.notify ? permText() : '';
    $('s-theme').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === s.theme)));
  }
  // 明るさ: 端末に合わせる・ライト・ダーク。上の帯の色も地の色に合わせる
  function applyTheme() {
    const t = state.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  }
  $('s-theme').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-theme]');
    if (!b) return;
    state.settings.theme = b.dataset.theme;
    save();
    applyTheme();
    fillSettings();
  });
  if (window.matchMedia) {
    const mq = matchMedia('(prefers-color-scheme: light)');
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);
  }
  applyTheme();
  $('btn-settings').addEventListener('click', () => { fillSettings(); fillSync(); dlgSet.showModal(); });
  $('s-close').addEventListener('click', () => dlgSet.close());
  dlgSet.addEventListener('click', (e) => { if (e.target === dlgSet) dlgSet.close(); });

  $('s-notify').addEventListener('change', async () => {
    state.settings.notify = $('s-notify').checked;
    if (state.settings.notify && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (_) { /* 古いブラウザ */ }
    }
    save();
    fillSettings();
    tick();
  });
  $('s-before').addEventListener('change', () => { state.settings.before = parseInt($('s-before').value, 10) || 30; save(); });
  $('s-cats').addEventListener('change', () => {
    state.settings.notifyCats = [...$('s-cats').querySelectorAll('input:checked')].map((el) => el.value);
    save();
  });
  $('s-test').addEventListener('click', () => notify('デイリーログ', 'お知らせはこのように出ます。'));

  $('s-export').addEventListener('click', () => {
    const data = { app: 'DailyLoginLog', exportedAt: new Date().toISOString(), games: state.games, checks: state.checks, prev: state.prev, log: state.log, settings: state.settings };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `daily-login-log-${ymd(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('s-import').addEventListener('click', () => $('s-file').click());
  $('s-file').addEventListener('change', async () => {
    const f = $('s-file').files[0];
    $('s-file').value = '';
    if (!f) return;
    if (state.sync.enabled) { toast('同期している間は読み込めません。'); return; }
    try {
      const data = JSON.parse(await f.text());
      const ok = Array.isArray(data.games) && data.games.every((g) => g && typeof g.id === 'string' && typeof g.name === 'string' && CATS.some((c) => c.id === g.cat) && Number.isFinite(g.deadline));
      if (!ok) throw new Error('bad');
      if (!confirm('今のゲームの一覧とチェックを、読み込んだ内容で置き換えますか？')) return;
      state.games = data.games;
      state.checks = data.checks || {};
      state.prev = data.prev || {};
      state.log = Array.isArray(data.log) ? data.log : [];
      if (data.settings) { Object.assign(state.settings, data.settings); applyTheme(); }
      save();
      fillSettings();
      render();
      toast('読み込みました。');
    } catch (_) {
      toast('このファイルは読み込めませんでした。');
    }
  });

  // ---- 同期（Worker を通して Notion と読み書きする） ----
  const WORKER_URL = 'https://daily-login-log.daily-login-log-worker.workers.dev';
  const PULL_EVERY = 2 * 60000;
  const SETTLE = 10 * 60000; // 送った・消した記録が Notion の読み出しにそろうまで待つ長さ
  let syncStatus = 'off'; // off / ok / busy / error / auth
  let flushing = false;

  function setSyncStatus(s) {
    syncStatus = s;
    const el = $('sync');
    el.hidden = !state.sync.enabled;
    el.className = `sync-ind ${s}`;
    const label = { ok: 'Notion とそろっています', busy: 'Notion とやりとりしています', error: 'Notion につながりません。あとでもう一度送ります', auth: '合言葉が違います。設定で入れ直してください' }[s] || '';
    el.title = label;
    el.setAttribute('aria-label', label);
    el.innerHTML = icon(s === 'error' || s === 'auth' ? 'cloudOff' : s === 'busy' ? 'refresh' : 'cloud');
    const st = $('sy-status');
    if (st) st.textContent = state.sync.enabled ? label : '';
  }

  async function api(method, path, body, key) {
    const res = await fetch(WORKER_URL + path, {
      method,
      headers: { 'X-App-Key': key || state.sync.key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || res.statusText); e.status = res.status; throw e; }
    return data;
  }

  function enqueue(op) {
    if (!state.sync.enabled) return;
    state.sync.queue.push(op);
    save();
    flush();
  }

  // late は前の期間の分
  function syncCheck(game, date, now, late) {
    if (!state.sync.enabled) return;
    enqueue({ t: 'check', ref: newId(), gameId: game.id, name: fullName(game), cat: effCat(game), date, time: new Date(now).toISOString(), ...(late ? { late: true } : {}) });
  }
  function syncUncheck(gameId, late) {
    if (!state.sync.enabled) return;
    const pagesOf = late ? state.sync.prevPages : state.sync.checkPages;
    const q = state.sync.queue;
    const pending = q.filter((op) => op.t === 'check' && op.gameId === gameId && !op.late === !late);
    if (pending.length) state.sync.queue = q.filter((op) => !pending.includes(op));
    (pagesOf[gameId] || []).forEach((pageId) => {
      state.sync.queue.push({ t: 'uncheck', pageId });
      delete state.sync.sent[pageId];
    });
    delete pagesOf[gameId];
    save();
    flush();
  }
  function syncGameUpdate(game, fields) {
    if (!state.sync.enabled || game.id.startsWith('tmp-')) return; // 追加の操作を送るときに、そのときの中身を送る
    enqueue({ t: 'updGame', id: game.id, fields });
  }
  // purge のときは、そのゲームの記録も Notion から消す
  function syncGameDelete(id, purge) {
    if (!state.sync.enabled) return;
    if (id.startsWith('tmp-')) {
      state.sync.queue = state.sync.queue.filter((op) => op.localId !== id && op.gameId !== id);
      save();
      return;
    }
    state.sync.queue = state.sync.queue.filter((op) => op.id !== id);
    enqueue({ t: 'delGame', id, ...(purge ? { purge: true } : {}) });
  }

  // 仮の ID で足したゲームが Notion に入ったら、本当の ID に付け替える
  function remapGame(oldId, newIdv) {
    const g = state.games.find((x) => x.id === oldId);
    if (g) g.id = newIdv;
    for (const m of [state.checks, state.prev, state.sync.checkPages, state.sync.prevPages, state.notified]) {
      if (oldId in m) { m[newIdv] = m[oldId]; delete m[oldId]; }
    }
    state.log.forEach((e) => { if (e.gameId === oldId) e.gameId = newIdv; });
    state.games.forEach((x) => { if (x.parent === oldId) x.parent = newIdv; });
    state.sync.queue.forEach((op) => {
      if (op.gameId === oldId) op.gameId = newIdv;
      if (op.fields && op.fields.parent === oldId) op.fields.parent = newIdv;
    });
  }

  // くり返しとリンクの項目
  const repFields = (g) => ({
    kind: kindOf(g),
    wday: Number.isFinite(g.wday) ? g.wday : null,
    mday: Number.isFinite(g.mday) ? g.mday : null,
    until: g.until || null,
    once: !!g.once,
    linkSp: g.linkSp || null,
    linkPc: g.linkPc || null,
    dev: Array.isArray(g.dev) ? g.dev : [],
  });

  // 終わった期間限定のイベントを、記録ごと消す
  function dropOverEvents(now) {
    const over = state.games.filter((g) => isOver(g, now));
    if (!over.length) return false;
    over.forEach((g) => {
      state.games = state.games.filter((x) => x !== g);
      delete state.checks[g.id];
      delete state.sync.checkPages[g.id];
      state.log = state.log.filter((e) => e.gameId !== g.id);
      syncGameDelete(g.id, true);
    });
    save();
    return true;
  }

  async function runOp(op) {
    if (op.t === 'check') {
      const r = await api('POST', '/api/checks', op);
      // 送っている間に外していたら、記録も消す
      const have = op.late ? state.prev[op.gameId] : state.checks[op.gameId];
      const still = have && have >= Date.parse(op.time) - 1000;
      if (still) {
        const pagesOf = op.late ? state.sync.prevPages : state.sync.checkPages;
        (pagesOf[op.gameId] = pagesOf[op.gameId] || []).push(r.pageId);
        state.sync.sent[r.pageId] = { gameId: op.gameId, time: Date.parse(op.time), at: Date.now() };
      } else state.sync.queue.push({ t: 'uncheck', pageId: r.pageId });
    } else if (op.t === 'uncheck') {
      await api('DELETE', `/api/checks/${op.pageId}`);
      state.sync.gone[op.pageId] = Date.now();
    } else if (op.t === 'addGame') {
      const g = state.games.find((x) => x.id === op.localId);
      if (!g) return;
      if (g.parent && g.parent.startsWith('tmp-')) throw Object.assign(new Error('parent not sent'), { status: 503 });
      const r = await api('POST', '/api/games', { name: g.name, cat: g.cat, deadline: g.deadline, order: g.order, parent: g.parent || null, group: !!g.group, color: g.color || null, ...repFields(g) });
      remapGame(op.localId, r.id);
    } else if (op.t === 'updGame') {
      await api('PATCH', `/api/games/${op.id}`, op.fields);
    } else if (op.t === 'delGame') {
      await api('DELETE', `/api/games/${op.id}${op.purge ? '?purge=1' : ''}`);
    }
  }

  async function flush() {
    if (!state.sync.enabled || flushing || !WORKER_URL) return;
    flushing = true;
    try {
      while (state.sync.queue.length) {
        setSyncStatus('busy');
        const op = state.sync.queue[0];
        try {
          await runOp(op);
        } catch (e) {
          if (e.status === 401) { setSyncStatus('auth'); return; }
          // 送り先がもう無いなど、何度送っても通らないものは捨てる
          if (!(e.status >= 400 && e.status < 500) || e.status === 409 || e.status === 429) { setSyncStatus('error'); return; }
        }
        state.sync.queue.shift();
        save();
      }
      setSyncStatus('ok');
    } finally {
      flushing = false;
    }
    render();
  }

  // Notion の内容でゲームの一覧とチェックを置き換える
  function applyServer(data) {
    const now = Date.now();
    const { sent, gone } = state.sync;
    // 古くなった覚えを捨てる
    for (const id of Object.keys(sent)) if (now - sent[id].at >= SETTLE) delete sent[id];
    for (const id of Object.keys(gone)) if (now - gone[id] >= SETTLE) delete gone[id];
    // 送ったばかりでまだ読み出しに出てこない記録は足し、消したばかりでまだ出てくる記録は除く
    const listed = new Set(data.checks.map((c) => c.pageId));
    const all = data.checks.filter((c) => !gone[c.pageId]);
    Object.entries(sent).forEach(([pageId, s]) => {
      if (!listed.has(pageId)) all.push({ pageId, gameId: s.gameId, time: new Date(s.time).toISOString() });
    });
    state.games = data.games.map((g) => ({ id: g.id, name: g.name, cat: g.cat, deadline: g.deadline, order: g.order, parent: g.parent || null, group: !!g.group, color: g.color || null, ...repFields(g) }));
    const checks = {}, pages = {}, prev = {}, prevPages = {};
    state.games.forEach((g) => {
      const start = periodOf(g, now).start;
      const pp = prevPeriodOf(g, now);
      all.filter((c) => c.gameId === g.id).forEach((c) => {
        const t = Date.parse(c.time);
        const [m, pm] = t >= start ? [checks, pages] : inPeriod(t, pp) ? [prev, prevPages] : [];
        if (!m) return;
        m[g.id] = Math.max(m[g.id] || 0, t);
        (pm[g.id] = pm[g.id] || []).push(c.pageId);
      });
    });
    state.checks = checks;
    state.prev = prev;
    state.sync.checkPages = pages;
    state.sync.prevPages = prevPages;
    state.sync.lastPull = now;
    dropOverEvents(now);
    save();
    render();
  }

  async function pull() {
    if (!state.sync.enabled || !WORKER_URL) return;
    await flush();
    if (state.sync.queue.length || flushing) return;
    try {
      setSyncStatus('busy');
      const data = await api('GET', '/api/state');
      if (state.sync.queue.length) return; // 読んでいる間に操作があったら、次の回に読み直す
      applyServer(data);
      setSyncStatus('ok');
    } catch (e) {
      setSyncStatus(e.status === 401 ? 'auth' : 'error');
    }
  }

  // 初めてつなぐ: Notion にデータベースを作り、空なら今の一覧とチェックを送る
  async function connect(key) {
    const data = await api('POST', '/api/setup', null, key);
    if (data.games.length) {
      if (!confirm(`Notion にある ${data.games.length} 個のゲームの一覧とチェックに置き換えます。よろしいですか？`)) return false;
      Object.assign(state.sync, { enabled: true, key, queue: [] });
      applyServer(data);
      return true;
    }
    // まとめの親子は、全部送って本当の ID がそろってから付け直す
    const games = state.games.map((g, i) => ({ ...g, order: i, localId: g.id, parent: null }));
    for (let i = 0; i < games.length; i += 15) {
      toast(`Notion にゲームを送っています ${Math.min(i + 15, games.length)}/${games.length}`);
      const r = await api('POST', '/api/games/batch', { games: games.slice(i, i + 15) }, key);
      r.games.forEach((g) => { remapGame(g.localId, g.id); const x = state.games.find((y) => y.id === g.id); if (x) x.order = g.order; });
      save();
    }
    Object.assign(state.sync, { enabled: true, key, queue: [], checkPages: {}, prevPages: {} });
    state.games.forEach((g) => { if (g.parent) syncGameUpdate(g, { parent: g.parent }); });
    const now = Date.now();
    state.games.forEach((g) => { if (isChecked(g, now)) syncCheck(g, ymd(periodOf(g, now).day), state.checks[g.id]); });
    state.games.forEach((g) => { const pp = prevPeriodOf(g, now); if (inPeriod(state.prev[g.id] || 0, pp)) syncCheck(g, ymd(pp.day), state.prev[g.id], true); });
    save();
    await flush();
    return true;
  }

  function fillSync() {
    $('sy-key').value = state.sync.key;
    $('sy-connect').hidden = state.sync.enabled;
    $('sy-key-row').hidden = state.sync.enabled;
    $('sy-on').hidden = !state.sync.enabled;
    setSyncStatus(state.sync.enabled ? syncStatus === 'off' ? 'ok' : syncStatus : 'off');
  }
  // 合言葉の欄には、つなぐためのリンクをそのまま貼ってもよい
  function extractKey(v) {
    const m = String(v).match(/#key=([^&\s]+)/);
    return (m ? decodeURIComponent(m[1]) : String(v)).trim();
  }
  $('sy-connect').addEventListener('click', async () => {
    const key = extractKey($('sy-key').value);
    if (!key) { $('sy-key').focus(); return; }
    const btn = $('sy-connect');
    btn.disabled = true;
    try {
      if (await connect(key)) toast('Notion とつなぎました。');
    } catch (e) {
      toast(e.status === 401 ? '合言葉が違います。' : 'Notion につながりませんでした。');
    } finally {
      btn.disabled = false;
      fillSync();
    }
  });
  $('sy-now').addEventListener('click', () => pull());

  // ほかの端末をつなぐための QR コードとリンク
  const connectLink = () => `${location.origin}${location.pathname}#key=${encodeURIComponent(state.sync.key)}`;
  $('sy-qr').addEventListener('click', () => {
    const qr = qrcode(0, 'M');
    qr.addData(connectLink());
    qr.make();
    $('qr-box').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
    $('dlg-qr').showModal();
  });
  $('qr-close').addEventListener('click', () => $('dlg-qr').close());
  $('dlg-qr').addEventListener('click', (e) => { if (e.target === $('dlg-qr')) $('dlg-qr').close(); });
  $('qr-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(connectLink()); toast('リンクをコピーしました。'); } catch (_) { toast('コピーできませんでした。'); }
  });

  // つなぐためのリンクで開いたとき
  function connectFromLink() {
    const m = location.hash.match(/key=([^&]+)/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (state.sync.enabled) { toast('この端末はもう Notion とつながっています。'); return; }
    fillSettings();
    fillSync();
    $('sy-key').value = decodeURIComponent(m[1]);
    dlgSet.showModal();
    $('sy-connect').click();
  }
  $('sy-off').addEventListener('click', () => {
    if (state.sync.queue.length && !confirm('まだ Notion に送っていない操作があります。同期をやめると送られません。やめますか？')) return;
    state.sync = defaultSync();
    save();
    fillSync();
    toast('同期をやめました。この端末の中だけで使います。');
  });
  $('sync').addEventListener('click', () => pull());

  // ---- 記録の見返し ----
  // Notion につないでいるときは全部の記録を読む（読んだ分は端末に覚えておき、次からは新しい分だけ読む）
  const STATS_KEY = 'dailyloginlog-stats';
  const RECHECK_MS = 3 * DAY_MIN * 60000; // 取り消しを拾うため、最後の 3 日分は読み直す
  async function loadRecords() {
    const local = state.log.map((e) => ({ gameId: e.gameId, date: e.date }));
    if (!state.sync.enabled) return { list: local, ok: true };
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem(STATS_KEY) || 'null'); } catch (_) { /* 壊れている */ }
    if (!cache || typeof cache.recs !== 'object') cache = { upTo: null, recs: {} };
    const startedAt = Date.now();
    let ok = true;
    try {
      const after = cache.upTo ? new Date(Date.parse(cache.upTo) - RECHECK_MS).toISOString() : '';
      const got = {};
      let cursor = '';
      do {
        const q = new URLSearchParams();
        if (after) q.set('after', after);
        if (cursor) q.set('cursor', cursor);
        const r = await api('GET', `/api/log?${q}`);
        r.records.forEach((x) => { got[x.pageId] = [x.gameId, x.date, x.time]; });
        cursor = r.next || '';
      } while (cursor);
      if (after) {
        const a = Date.parse(after);
        for (const [id, v] of Object.entries(cache.recs)) if (Date.parse(v[2]) >= a) delete cache.recs[id];
      }
      Object.assign(cache.recs, got);
      cache.upTo = new Date(startedAt).toISOString();
      try { localStorage.setItem(STATS_KEY, JSON.stringify(cache)); } catch (_) { /* いっぱい */ }
    } catch (_) {
      ok = false;
    }
    return { list: Object.values(cache.recs).map(([gameId, date]) => ({ gameId, date })).concat(local), ok };
  }

  const STAT_SPAN = { daily: 30, weekly: 12, monthly: 6 };
  const STAT_UNIT = { daily: '日', weekly: '週', monthly: 'か月' };
  // 連続と達成: 今の期間から前へたどる。今の期間がまだなら、前の期間から数える
  function statOf(g, done, firstDay, now) {
    const k = kindOf(g);
    const has = (p) => done.has(`${g.id}|${ymd(p.day)}`);
    const cur = periodOf(g, now);
    const cells = [];
    let p = cur;
    for (let i = 0; i < STAT_SPAN[k]; i++) {
      cells.unshift({ day: p.day, done: has(p), cur: i === 0 });
      p = periodOf(g, p.start - 1);
    }
    let streak = 0;
    p = has(cur) ? cur : periodOf(g, cur.start - 1);
    while (has(p) && streak < 5000) { streak++; p = periodOf(g, p.start - 1); }
    // 達成は、最初の記録より後で、終わった期間（今の期間は済みのときだけ）を数える
    const counted = cells.filter((c) => firstDay && c.day >= firstDay && (!c.cur || c.done));
    return { cells, streak, n: counted.filter((c) => c.done).length, total: counted.length, unit: STAT_UNIT[k] };
  }

  function statsHtml(list, now) {
    const done = new Set(list.map((r) => `${r.gameId}|${r.date}`));
    const first = {};
    list.forEach((r) => { const d = parseYmd(r.date); if (d && (!first[r.gameId] || d < first[r.gameId])) first[r.gameId] = d; });
    const sections = CATS.filter((c) => c.id !== 'done').map((c) => {
      const games = [];
      topsOf(c.id).forEach((g) => { if (g.group) games.push(...kidsOf(g.id)); else games.push(g); });
      const rows = games.filter((g) => kindOf(g) !== 'event').map((g) => {
        const s = statOf(g, done, first[g.id], now);
        const cells = s.cells.map((x) => {
          const label = `${x.day.getMonth() + 1}/${x.day.getDate()}${kindOf(g) === 'daily' ? '' : 'から'} ${x.done ? '済み' : x.cur ? 'これから' : 'まだ'}`;
          return `<span class="st-cell${x.done ? ' done' : ''}${x.cur && !x.done ? ' cur' : ''}" title="${esc(label)}"></span>`;
        }).join('');
        const rate = s.total ? `${s.n}/${s.total}${s.unit === 'か月' ? '' : s.unit}<small>${Math.round((s.n / s.total) * 100)}%</small>` : '<small>記録なし</small>';
        return `<div class="st-row ${c.cls}"${gcAttr(g)}>
          <div class="st-top"><span class="st-name">${esc(fullName(g))}</span>
            <span class="st-nums">${kindTag(g)}<span class="st-num"><b>${s.streak}</b>${s.unit}連続</span><span class="st-num rate">${rate}</span></span></div>
          <div class="st-strip" style="--n:${s.cells.length}">${cells}</div></div>`;
      });
      if (!rows.length) return '';
      return `<section class="group ${c.cls}"><div class="group-head"><span class="bar"></span>${esc(c.label)}</div><div class="st-rows">${rows.join('')}</div></section>`;
    }).join('');
    return sections || '<p class="empty">ゲームがありません。</p>';
  }

  async function openStats() {
    $('st-note').textContent = state.sync.enabled ? 'Notion から記録を読んでいます。' : '';
    $('st-body').innerHTML = '';
    $('dlg-stats').showModal();
    const r = await loadRecords();
    const now = Date.now();
    $('st-note').textContent = (r.ok ? '' : 'Notion につながらないので、前に読んだ分で出しています。')
      + '毎日のものは30日、毎週は12週、毎月は6か月の分です。';
    $('st-body').innerHTML = statsHtml(r.list, now);
  }
  $('btn-stats').addEventListener('click', openStats);
  $('st-close').addEventListener('click', () => $('dlg-stats').close());
  $('dlg-stats').addEventListener('click', (e) => { if (e.target === $('dlg-stats')) $('dlg-stats').close(); });

  // ---- お知らせ ----
  let toastTimer = 0;
  // act を渡すと、押せるボタン（{ label, fn }）を横に出す
  function toast(msg, ms, act) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.toggle('has-act', !!act);
    if (act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-act';
      b.textContent = act.label;
      b.addEventListener('click', () => {
        clearTimeout(toastTimer);
        if (el.hidePopover) { try { el.hidePopover(); } catch (_) { /* 出ていない */ } }
        el.classList.remove('show');
        act.fn();
      });
      el.appendChild(b);
    }
    clearTimeout(toastTimer);
    if (el.showPopover) {
      try { el.hidePopover(); } catch (_) { /* 出ていない */ }
      el.showPopover();
    } else {
      el.classList.add('show');
    }
    toastTimer = setTimeout(() => {
      if (el.hidePopover) { try { el.hidePopover(); } catch (_) { /* 出ていない */ } }
      el.classList.remove('show');
    }, ms || 3000);
  }

  let swReg = null;
  async function notify(title, body) {
    toast(`${title}\n${body}`, 6000);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      if (swReg && swReg.showNotification) await swReg.showNotification(title, { body, icon: 'icon-512.png', badge: 'icon-512.png', tag: 'daily-deadline' });
      else new Notification(title, { body, icon: 'icon-512.png' });
    } catch (_) { /* 出せない端末 */ }
  }

  function checkDeadlines(now) {
    const s = state.settings;
    if (!s.notify) return;
    const hits = [];
    state.games.forEach((g) => {
      if (g.group || !s.notifyCats.includes(effCat(g)) || isChecked(g, now)) return;
      const p = periodOf(g, now);
      if (p.end - now <= s.before * 60000 && state.notified[g.id] !== p.end) {
        state.notified[g.id] = p.end;
        hits.push(g);
      }
    });
    if (!hits.length) return;
    save();
    const first = Math.min(...hits.map((g) => periodOf(g, now).end));
    notify(`${leftLabel(first - now)}で締め切り`, hits.map(fullName).join('、'));
  }

  function tick() {
    const now = Date.now();
    if (dropOverEvents(now) || Math.floor(now / 60000) !== lastMinute) render();
    checkDeadlines(now);
    if (state.sync.enabled && !document.hidden) {
      if (now - state.sync.lastPull >= PULL_EVERY) pull();
      else if (state.sync.queue.length) flush();
    }
  }

  // ---- バージョン ----
  VersionHistory.attach($('version'), 'version.json');
  fetch('version.json', { cache: 'no-cache' }).then((r) => r.json()).then((v) => {
    $('version').textContent = `v${v.version}`;
    const prev = state.lastVersion;
    state.lastVersion = v.version;
    save();
    if (prev ? prev !== v.version : !loaded.fresh) {
      const h = (v.history || [])[0];
      if (h && h.version === v.version) toast(`v${v.version} に更新しました\n${h.changes.join('\n')}`, 6000);
    }
  }).catch(() => { /* オフライン */ });

  // ---- 起動 ----
  fillIcons(document);
  if (loaded.fresh) save();
  render();
  setInterval(tick, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); pull(); } });
  window.addEventListener('online', () => pull());
  fillSync();
  tick();
  pull();
  connectFromLink();
  window.addEventListener('hashchange', connectFromLink);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then((reg) => { swReg = reg; }).catch(() => { /* 使えない */ });
  }
})();
