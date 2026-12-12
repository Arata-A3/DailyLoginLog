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
  const catOf = (id) => CATS.find((c) => c.id === id) || CATS[2];

  // 最初の一覧（README の「元にしたもの」）。締め切りは 0 時からの分。
  const INITIAL = [
    ['must', 24, ['ツムツム', 'ラムの泉']],
    ['must', 25, ['HoYoLAB(スタレ)', 'HoYoLAB(ゼンゼロ)']],
    ['must', 28, ['サモンズ', 'モンスト']],
    ['must', 29, ['学園アイドルマスター', 'Shadowverse Worlds Beyond ログイン', 'Shadowverse Worlds Beyond ミッション', 'グラブル', 'ペルソナ５ The Phantom X']],
    ['semi', 24, ['ツイステ']],
    ['semi', 29, ['ウマ娘', 'DQスマグロ', '崩壊：スターレイル']],
    ['semi', 33, ['ネンサバ']],
    ['semi', 39, ['ポケ森 コンプ']],
    ['opt', 17, ['ウォレル']],
    ['opt', 24, ['Pokémon GO', 'MH Now', 'キャプテン スターワン', 'オセロニア', 'ピッコマ']],
    ['opt', 25, ['Gジェネ ET']],
    ['opt', 27, ['lol']],
    ['opt', 28, ['パンドランド', 'SNAP', 'トリッカル']],
    ['opt', 29, ['ゼンレスゾーンゼロ', 'メタルストーム', '鳴潮']],
    ['opt', 30, ['雀魂']],
    ['opt', 32, ['杖と剣の伝説']],
    ['opt', 33, ['AFKジャーニー', 'ポケモンユナイト', '最強ドラゴン']],
    ['opt', 39, ['New 電波人間のRPG FREE!', 'Pokémon Masters EX', 'ポケまぜ', 'Pixel RPG', 'Pokémon Card']],
    ['done', 24, ['デビラビローグ']],
    ['done', 33, ['パズドラゼロ']],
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
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  };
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
  function defaultState() {
    return {
      games: initialGames(),
      checks: {},
      log: [],
      notified: {},
      settings: { view: 'cat', notify: false, before: 30, notifyCats: ['must', 'semi'], doneOpen: false },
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
          log: Array.isArray(s.log) ? s.log : [],
          notified: s.notified || {},
          settings: Object.assign(d.settings, s.settings || {}),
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
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) { toast('保存できませんでした。'); }
  }

  // ---- 締め切りの計算 ----
  // 締め切りは「その日の 0 時からの分」。29 時なら翌日 5 時。毎日その時刻にチェックが外れる。
  function periodOf(game, now) {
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
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hm = (ts) => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function deadlineLabel(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h}時${String(m).padStart(2, '0')}分` : `${h}時`;
  }
  function leftLabel(ms) {
    const total = Math.max(1, Math.ceil(ms / 60000));
    const h = Math.floor(total / 60), m = total % 60;
    if (!h) return `あと${m}分`;
    return m ? `あと${h}時間${m}分` : `あと${h}時間`;
  }

  // ---- チェック ----
  function toggle(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    const now = Date.now();
    const p = periodOf(game, now);
    if (isChecked(game, now)) {
      delete state.checks[id];
      state.log = state.log.filter((e) => !(e.gameId === id && e.date === ymd(p.day)));
    } else {
      state.checks[id] = now;
      state.log.push({ date: ymd(p.day), gameId: id, name: game.name, cat: catOf(game.cat).label, time: new Date(now).toISOString() });
      const limit = now - LOG_KEEP_DAYS * DAY_MIN * 60000;
      state.log = state.log.filter((e) => Date.parse(e.time) >= limit);
    }
    save();
    render();
  }

  // ---- 表示 ----
  let editing = false;
  let lastMinute = -1;

  function rowHtml(game, now, opts) {
    const cat = catOf(game.cat);
    const p = periodOf(game, now);
    const checked = isChecked(game, now);
    const soon = p.end - now <= SOON_MIN * 60000;
    const tag = opts.showTag ? `<span class="tag">${esc(cat.label)}</span>` : '';
    if (editing) {
      return `<div class="row editing ${cat.cls}" data-id="${esc(game.id)}">
        <div class="main"><span class="name">${esc(game.name)}</span><span class="meta">${tag}<span>${deadlineLabel(game.deadline)}まで</span></span></div>
        <div class="edit-btns">
          <button type="button" class="icon-btn" data-act="up" aria-label="上へ"${opts.first ? ' disabled' : ''}>${icon('up')}</button>
          <button type="button" class="icon-btn" data-act="down" aria-label="下へ"${opts.last ? ' disabled' : ''}>${icon('down')}</button>
          <button type="button" class="icon-btn" data-act="edit" aria-label="${esc(game.name)}を編集">${icon('edit')}</button>
        </div></div>`;
    }
    const left = checked
      ? `<span class="left"><b>済み</b>${hm(state.checks[game.id])}</span>`
      : `<span class="left"><b>${leftLabel(p.end - now)}</b>${deadlineLabel(game.deadline)}まで</span>`;
    return `<button type="button" class="row ${cat.cls}${checked ? ' checked' : ''}${soon ? ' soon' : ''}" data-id="${esc(game.id)}" aria-pressed="${checked}">
      <span class="box">${icon('check')}</span>
      <span class="main"><span class="name">${esc(game.name)}</span>${tag ? `<span class="meta">${tag}</span>` : ''}</span>
      ${left}</button>`;
  }

  function render() {
    const now = Date.now();
    lastMinute = Math.floor(now / 60000);
    const d = new Date(now);
    const wd = '日月火水木金土'[d.getDay()];
    $('now').textContent = `${d.getMonth() + 1}月${d.getDate()}日 ${wd}曜 ${hm(now)}`;

    // 区分ごとの数
    $('summary').innerHTML = CATS.filter((c) => c.id !== 'done').map((c) => {
      const gs = state.games.filter((g) => g.cat === c.id);
      if (!gs.length) return '';
      const n = gs.filter((g) => isChecked(g, now)).length;
      const done = n === gs.length;
      return `<span class="sum ${c.cls}"><span class="dot"></span>${esc(c.label)} ${done ? '<span class="all-done">完了</span>' : `<b>${n}/${gs.length}</b>`}</span>`;
    }).join('');

    const view = editing ? 'cat' : state.settings.view;
    $('view-cat').setAttribute('aria-selected', view === 'cat');
    $('view-time').setAttribute('aria-selected', view === 'time');
    $('btn-edit').setAttribute('aria-pressed', editing);

    let html = '';
    if (view === 'time') {
      const items = state.games.map((g) => ({ g, end: periodOf(g, now).end, checked: isChecked(g, now) }));
      items.sort((a, b) => (a.checked - b.checked) || (a.end - b.end) || a.g.name.localeCompare(b.g.name, 'ja'));
      html = `<div class="group"><div class="rows">${items.map((it) => rowHtml(it.g, now, { showTag: true })).join('')}</div></div>`;
      if (!items.length) html = '<p class="empty">ゲームがありません。右上の編集から追加できます。</p>';
    } else {
      html = CATS.map((c) => {
        const gs = state.games.filter((g) => g.cat === c.id);
        const n = gs.filter((g) => isChecked(g, now)).length;
        const rows = gs.length
          ? gs.map((g, i) => rowHtml(g, now, { first: i === 0, last: i === gs.length - 1 })).join('')
          : '<p class="empty">ありません</p>';
        const add = editing ? `<button type="button" class="btn small add" data-add="${c.id}">${icon('plus')}追加</button>` : '';
        const head = `<span class="bar"></span>${esc(c.label)}<span class="count">${n}/${gs.length}</span>${add}`;
        if (c.id === 'done' && !editing) {
          return `<details class="group ${c.cls}" id="grp-done"${state.settings.doneOpen ? ' open' : ''}><summary>${icon('chev').replace('class="ic"', 'class="ic chev"')}${head}</summary><div class="rows">${rows}</div></details>`;
        }
        return `<section class="group ${c.cls}"><div class="group-head">${head}</div><div class="rows">${rows}</div></section>`;
      }).join('');
    }
    $('list').innerHTML = html;
    const det = $('grp-done');
    if (det) det.addEventListener('toggle', () => { state.settings.doneOpen = det.open; save(); });
  }

  $('list').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { openGame(null, add.dataset.add); return; }
    const row = e.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;
    if (!editing) { toggle(id); return; }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'edit') openGame(id);
    else move(id, act.dataset.act === 'up' ? -1 : 1);
  });

  // 同じ区分の中で 1 つ上・下と入れ替える
  function move(id, dir) {
    const g = state.games.find((x) => x.id === id);
    const same = state.games.filter((x) => x.cat === g.cat);
    const i = same.indexOf(g), j = i + dir;
    if (j < 0 || j >= same.length) return;
    const a = state.games.indexOf(same[i]), b = state.games.indexOf(same[j]);
    [state.games[a], state.games[b]] = [state.games[b], state.games[a]];
    save();
    render();
  }

  $('view-cat').addEventListener('click', () => { editing = false; state.settings.view = 'cat'; save(); render(); });
  $('view-time').addEventListener('click', () => { editing = false; state.settings.view = 'time'; save(); render(); });
  $('btn-edit').addEventListener('click', () => { editing = !editing; render(); });

  // ---- ゲームの追加・編集 ----
  const dlgGame = $('dlg-game');
  let editingId = null;
  $('g-cat').innerHTML = CATS.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join('');

  function updateHint() {
    const h = parseInt($('g-hour').value, 10);
    const m = parseInt($('g-min').value, 10) || 0;
    if (!Number.isFinite(h) || h < 0 || h > 47) { $('g-hint').textContent = '0から47までの数で入れてください。'; return; }
    const mm = m ? `${String(m).padStart(2, '0')}分` : '';
    $('g-hint').textContent = h >= 24
      ? `次の日の${h - 24}時${mm}に締め切り、チェックが外れます。`
      : `その日の${h}時${mm}に締め切り、チェックが外れます。`;
  }
  $('g-hour').addEventListener('input', updateHint);
  $('g-min').addEventListener('change', updateHint);

  function openGame(id, cat) {
    editingId = id;
    const g = id ? state.games.find((x) => x.id === id) : null;
    $('game-title').textContent = g ? 'ゲームを編集' : 'ゲームを追加';
    $('g-name').value = g ? g.name : '';
    $('g-cat').value = g ? g.cat : (cat || 'opt');
    $('g-hour').value = g ? Math.floor(g.deadline / 60) : 24;
    $('g-min').value = g ? String(g.deadline % 60 - (g.deadline % 15)) : '0';
    $('g-delete').hidden = !g;
    updateHint();
    dlgGame.showModal();
    if (!g) $('g-name').focus();
  }
  $('g-cancel').addEventListener('click', () => dlgGame.close());
  $('form-game').addEventListener('submit', (e) => {
    const name = $('g-name').value.trim();
    const h = parseInt($('g-hour').value, 10);
    if (!name || !Number.isFinite(h) || h < 0 || h > 47) { e.preventDefault(); updateHint(); return; }
    const deadline = h * 60 + (parseInt($('g-min').value, 10) || 0);
    const cat = $('g-cat').value;
    const g = editingId && state.games.find((x) => x.id === editingId);
    if (g) {
      if (g.deadline !== deadline) delete state.checks[g.id];
      Object.assign(g, { name, cat, deadline });
    } else {
      // 同じ区分の最後に足す
      const idx = state.games.map((x) => x.cat).lastIndexOf(cat);
      const ng = { id: newId(), name, cat, deadline };
      if (idx < 0) state.games.push(ng); else state.games.splice(idx + 1, 0, ng);
    }
    save();
    render();
  });
  $('g-delete').addEventListener('click', () => {
    const g = state.games.find((x) => x.id === editingId);
    if (!g || !confirm(`「${g.name}」を一覧から消しますか？`)) return;
    state.games = state.games.filter((x) => x.id !== g.id);
    delete state.checks[g.id];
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
  }
  $('btn-settings').addEventListener('click', () => { fillSettings(); dlgSet.showModal(); });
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
    const data = { app: 'DailyLoginLog', exportedAt: new Date().toISOString(), games: state.games, checks: state.checks, log: state.log, settings: state.settings };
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
    try {
      const data = JSON.parse(await f.text());
      const ok = Array.isArray(data.games) && data.games.every((g) => g && typeof g.id === 'string' && typeof g.name === 'string' && CATS.some((c) => c.id === g.cat) && Number.isFinite(g.deadline));
      if (!ok) throw new Error('bad');
      if (!confirm('今のゲームの一覧とチェックを、読み込んだ内容で置き換えますか？')) return;
      state.games = data.games;
      state.checks = data.checks || {};
      state.log = Array.isArray(data.log) ? data.log : [];
      if (data.settings) Object.assign(state.settings, data.settings);
      save();
      fillSettings();
      render();
      toast('読み込みました。');
    } catch (_) {
      toast('このファイルは読み込めませんでした。');
    }
  });

  // ---- お知らせ ----
  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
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
      if (!s.notifyCats.includes(g.cat) || isChecked(g, now)) return;
      const p = periodOf(g, now);
      if (p.end - now <= s.before * 60000 && state.notified[g.id] !== p.end) {
        state.notified[g.id] = p.end;
        hits.push(g);
      }
    });
    if (!hits.length) return;
    save();
    const first = Math.min(...hits.map((g) => periodOf(g, now).end));
    notify(`${leftLabel(first - now)}で締め切り`, hits.map((g) => g.name).join('、'));
  }

  function tick() {
    const now = Date.now();
    if (Math.floor(now / 60000) !== lastMinute) render();
    checkDeadlines(now);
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  tick();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then((reg) => { swReg = reg; }).catch(() => { /* 使えない */ });
  }
})();
