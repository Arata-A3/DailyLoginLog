// デイリーログの中継: アプリと Notion の間で、ゲーム一覧とチェックの記録を読み書きする
const NOTION = 'https://api.notion.com/v1';
const NOTION_VERSION = '2025-09-03';
const GAMES_DB = 'ゲーム一覧';
const LOG_DB = 'デイリーの記録';
const CATS = { must: '必修', semi: '選択必修', opt: '選択', done: 'クリア済み' };
const CAT_IDS = Object.fromEntries(Object.entries(CATS).map(([k, v]) => [v, k]));
const ORIGINS = ['https://arata-a3.github.io', 'http://127.0.0.1:8765', 'http://localhost:8765'];

let cache = null; // { games: dataSourceId, log: dataSourceId }
const KINDS = { daily: '毎日', weekly: '毎週', monthly: '毎月', event: '期間限定' };
const KIND_IDS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v, k]));
const DEVS = { sp: 'スマホ', pc: 'PC', web: 'ブラウザ', cs: 'ゲーム機' };
const DEV_IDS = Object.fromEntries(Object.entries(DEVS).map(([k, v]) => [v, k]));
// あとから足した列（まとめの親子、イメージカラー、くり返し、リンク、機種）
const EXTRA_GAME_PROPS = {
  親: { rich_text: {} }, まとめ: { checkbox: {} }, 色: { rich_text: {} },
  くり返し: { select: { options: Object.values(KINDS).map((name) => ({ name })) } },
  曜日: { number: { format: 'number' } }, 日: { number: { format: 'number' } }, 終わりの日: { date: {} }, '1回だけ': { checkbox: {} },
  'リンク スマホ': { url: {} }, 'リンク PC': { url: {} },
  機種: { multi_select: { options: Object.values(DEVS).map((name) => ({ name })) } },
};
// 週・月の記録を探す長さ（日）
const LONG_DAYS = 33;

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

async function notion(env, method, path, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(NOTION + path, {
      method,
      headers: {
        Authorization: `Bearer ${env.NOTION_TOKEN}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, (Number(res.headers.get('Retry-After')) || 1) * 1000));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new HttpError(502, `Notion ${res.status}: ${data.message || res.statusText}`), { notionStatus: res.status });
    return data;
  }
}

// 親ページの下にある 2 つのデータベースを探す。なければ create のとき作る。
async function findSources(env, create) {
  if (cache) return cache;
  const found = {};
  let cursor;
  do {
    const q = cursor ? `?page_size=100&start_cursor=${cursor}` : '?page_size=100';
    const r = await notion(env, 'GET', `/blocks/${env.PARENT_PAGE_ID}/children${q}`);
    for (const b of r.results) {
      if (b.type === 'child_database' && !b.in_trash && !b.archived) found[b.child_database.title] = b.id;
    }
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);

  if (create) {
    if (!found[GAMES_DB]) found[GAMES_DB] = (await createDb(env, GAMES_DB, {
      名前: { title: {} },
      区分: { select: { options: Object.values(CATS).map((name) => ({ name })) } },
      締め切り: { number: { format: 'number' } },
      順番: { number: { format: 'number' } },
      ...EXTRA_GAME_PROPS,
    })).id;
    if (!found[LOG_DB]) found[LOG_DB] = (await createDb(env, LOG_DB, {
      ゲーム: { title: {} },
      日付: { date: {} },
      区分: { select: { options: Object.values(CATS).map((name) => ({ name })) } },
      時刻: { date: {} },
      ゲームID: { rich_text: {} },
    })).id;
  }
  if (!found[GAMES_DB] || !found[LOG_DB]) throw new HttpError(409, 'not set up');

  const ds = async (dbId) => (await notion(env, 'GET', `/databases/${dbId}`)).data_sources[0].id;
  const games = await ds(found[GAMES_DB]);
  const log = await ds(found[LOG_DB]);
  // 前に作ったゲーム一覧に足りない列があれば足す
  const have = (await notion(env, 'GET', `/data_sources/${games}`)).properties || {};
  const missing = Object.fromEntries(Object.entries(EXTRA_GAME_PROPS).filter(([k]) => !have[k]));
  if (Object.keys(missing).length) await notion(env, 'PATCH', `/data_sources/${games}`, { properties: missing });
  cache = { games, log };
  return cache;
}

function createDb(env, title, properties) {
  return notion(env, 'POST', '/databases', {
    parent: { type: 'page_id', page_id: env.PARENT_PAGE_ID },
    title: [{ type: 'text', text: { content: title } }],
    initial_data_source: { properties },
  });
}

async function queryAll(env, dsId, body) {
  const out = [];
  let cursor;
  do {
    const r = await notion(env, 'POST', `/data_sources/${dsId}/query`, { ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return out;
}

// time_zone を付けるときは、時差の無い日本時間の表記で渡す（UTC のまま渡すと 9 時間ずれる）
function tokyoLocal(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) throw new HttpError(400, 'bad time');
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 19);
}

const text = (p) => (p && (p.title || p.rich_text) || []).map((t) => t.plain_text).join('');

function toGame(page) {
  const p = page.properties;
  const hours = p['締め切り'] && p['締め切り'].number;
  return {
    id: page.id,
    name: text(p['名前']),
    cat: CAT_IDS[p['区分'] && p['区分'].select && p['区分'].select.name] || 'opt',
    deadline: Math.round((Number.isFinite(hours) ? hours : 24) * 60),
    order: (p['順番'] && p['順番'].number) ?? 0,
    parent: text(p['親']) || null,
    group: !!(p['まとめ'] && p['まとめ'].checkbox),
    color: text(p['色']) || null,
    kind: KIND_IDS[p['くり返し'] && p['くり返し'].select && p['くり返し'].select.name] || 'daily',
    wday: num(p['曜日']),
    mday: num(p['日']),
    until: (p['終わりの日'] && p['終わりの日'].date && p['終わりの日'].date.start || '').slice(0, 10) || null,
    once: !!(p['1回だけ'] && p['1回だけ'].checkbox),
    linkSp: (p['リンク スマホ'] && p['リンク スマホ'].url) || null,
    linkPc: (p['リンク PC'] && p['リンク PC'].url) || null,
    dev: ((p['機種'] && p['機種'].multi_select) || []).map((o) => DEV_IDS[o.name]).filter(Boolean),
  };
}
const num = (p) => (p && Number.isFinite(p.number) ? p.number : null);

function gameProps(g) {
  const props = {};
  if (g.name !== undefined) props['名前'] = { title: [{ type: 'text', text: { content: String(g.name).slice(0, 200) } }] };
  if (g.cat !== undefined) props['区分'] = { select: { name: CATS[g.cat] || CATS.opt } };
  if (g.deadline !== undefined) props['締め切り'] = { number: Math.round(g.deadline) / 60 };
  if (g.order !== undefined) props['順番'] = { number: g.order };
  if (g.parent !== undefined) props['親'] = { rich_text: g.parent ? [{ type: 'text', text: { content: String(g.parent) } }] : [] };
  if (g.color !== undefined) props['色'] = { rich_text: g.color ? [{ type: 'text', text: { content: String(g.color).slice(0, 20) } }] : [] };
  if (g.group !== undefined) props['まとめ'] = { checkbox: !!g.group };
  if (g.kind !== undefined) props['くり返し'] = { select: { name: KINDS[g.kind] || KINDS.daily } };
  if (g.wday !== undefined) props['曜日'] = { number: Number.isFinite(g.wday) ? g.wday : null };
  if (g.mday !== undefined) props['日'] = { number: Number.isFinite(g.mday) ? g.mday : null };
  if (g.until !== undefined) props['終わりの日'] = { date: /^\d{4}-\d{2}-\d{2}$/.test(g.until || '') ? { start: g.until } : null };
  if (g.once !== undefined) props['1回だけ'] = { checkbox: !!g.once };
  if (g.linkSp !== undefined) props['リンク スマホ'] = { url: g.linkSp ? String(g.linkSp).slice(0, 2000) : null };
  if (g.linkPc !== undefined) props['リンク PC'] = { url: g.linkPc ? String(g.linkPc).slice(0, 2000) : null };
  if (g.dev !== undefined) props['機種'] = { multi_select: (Array.isArray(g.dev) ? g.dev : []).filter((d) => DEVS[d]).map((d) => ({ name: DEVS[d] })) };
  return props;
}

async function getState(env) {
  const src = await findSources(env, false);
  const games = (await queryAll(env, src.games, {})).map(toGame).filter((g) => g.name);
  games.sort((a, b) => a.order - b.order);
  // 毎日の締め切りの期間は長くても 24 時間なので、前の期間の分まで入るよう 2 日より少し前からの記録を返す。
  // 毎週・毎月はその長さの分、1 回だけのイベントは全部の記録を返す。
  const after = (ms) => ({ property: '時刻', date: { on_or_after: new Date(Date.now() - ms).toISOString() } });
  const idIs = (id) => ({ property: 'ゲームID', rich_text: { equals: id } });
  const or = [after(50 * 3600 * 1000)];
  games.forEach((g) => {
    if (g.kind === 'weekly' || g.kind === 'monthly') or.push({ and: [idIs(g.id), after(LONG_DAYS * 86400000)] });
    else if (g.kind === 'event' && g.once) or.push(idIs(g.id));
  });
  const logs = await queryAll(env, src.log, { filter: or.length > 1 ? { or: or.slice(0, 100) } : or[0] });
  const checks = logs.map((pg) => ({
    pageId: pg.id,
    gameId: text(pg.properties['ゲームID']),
    time: pg.properties['時刻'].date && pg.properties['時刻'].date.start,
  })).filter((c) => c.gameId && c.time);
  return { games, checks };
}

// ページをゴミ箱に移す。もう無い・もう消えているページはそのままでよい
async function trash(env, id) {
  try {
    await notion(env, 'PATCH', `/pages/${id}`, { in_trash: true });
  } catch (e) {
    if (e.notionStatus !== 400 && e.notionStatus !== 404) throw e;
  }
}

async function handle(req, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const raw = ['POST', 'PATCH'].includes(req.method) ? await req.text() : '';
  let body = {};
  if (raw) { try { body = JSON.parse(raw); } catch (_) { throw new HttpError(400, 'bad json'); } }
  let m;

  if (req.method === 'GET' && path === '/api/state') return getState(env);

  if (req.method === 'POST' && path === '/api/setup') {
    await findSources(env, true);
    return getState(env);
  }

  // ゲームをまとめて足す（最初の取り込み用。1 回に 20 件まで）
  if (req.method === 'POST' && path === '/api/games/batch') {
    const src = await findSources(env, false);
    const list = (body.games || []).slice(0, 20);
    const out = [];
    for (const g of list) {
      const pg = await notion(env, 'POST', '/pages', { parent: { type: 'data_source_id', data_source_id: src.games }, properties: gameProps(g) });
      out.push({ localId: g.localId, ...toGame(pg) });
    }
    return { games: out };
  }

  if (req.method === 'POST' && path === '/api/games') {
    const src = await findSources(env, false);
    const pg = await notion(env, 'POST', '/pages', { parent: { type: 'data_source_id', data_source_id: src.games }, properties: gameProps(body) });
    return toGame(pg);
  }

  if ((m = path.match(/^\/api\/games\/([0-9a-f-]{32,36})$/))) {
    if (req.method === 'PATCH') return toGame(await notion(env, 'PATCH', `/pages/${m[1]}`, { properties: gameProps(body) }));
    if (req.method === 'DELETE') {
      await trash(env, m[1]);
      // purge のときは、そのゲームの記録も消す（終わった期間限定のイベント）
      if (url.searchParams.get('purge')) {
        const src = await findSources(env, false);
        const r = await notion(env, 'POST', `/data_sources/${src.log}/query`, { filter: { property: 'ゲームID', rich_text: { equals: m[1] } }, page_size: 40 });
        for (const pg of r.results) await trash(env, pg.id);
      }
      return { ok: true };
    }
  }

  // 記録の見返し用: 時刻の古い順に、after からの記録を返す（1 回に 800 件まで。続きは next）
  if (req.method === 'GET' && path === '/api/log') {
    const src = await findSources(env, false);
    const afterIso = url.searchParams.get('after');
    let cursor = url.searchParams.get('cursor') || undefined;
    const records = [];
    for (let i = 0; i < 8; i++) {
      const r = await notion(env, 'POST', `/data_sources/${src.log}/query`, {
        ...(afterIso ? { filter: { property: '時刻', date: { on_or_after: afterIso } } } : {}),
        sorts: [{ property: '時刻', direction: 'ascending' }],
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      });
      r.results.forEach((pg) => {
        const gameId = text(pg.properties['ゲームID']);
        const date = pg.properties['日付'].date && pg.properties['日付'].date.start;
        const time = pg.properties['時刻'].date && pg.properties['時刻'].date.start;
        if (gameId && date && time) records.push({ pageId: pg.id, gameId, date: date.slice(0, 10), time });
      });
      cursor = r.has_more ? r.next_cursor : null;
      if (!cursor) break;
    }
    return { records, next: cursor };
  }

  if (req.method === 'POST' && path === '/api/checks') {
    const src = await findSources(env, false);
    const pg = await notion(env, 'POST', '/pages', {
      parent: { type: 'data_source_id', data_source_id: src.log },
      properties: {
        ゲーム: { title: [{ type: 'text', text: { content: String(body.name || '').slice(0, 200) } }] },
        日付: { date: { start: String(body.date).slice(0, 10) } },
        区分: { select: { name: CATS[body.cat] || CATS.opt } },
        時刻: { date: { start: tokyoLocal(body.time), time_zone: 'Asia/Tokyo' } },
        ゲームID: { rich_text: [{ type: 'text', text: { content: String(body.gameId) } }] },
      },
    });
    return { pageId: pg.id };
  }

  if ((m = path.match(/^\/api\/checks\/([0-9a-f-]{32,36})$/)) && req.method === 'DELETE') {
    await trash(env, m[1]);
    return { ok: true };
  }

  throw new HttpError(404, 'not found');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin');
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Key',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (!env.APP_KEY || req.headers.get('X-App-Key') !== env.APP_KEY) return json({ error: 'unauthorized' }, 401);
    try {
      return json(await handle(req, env, url));
    } catch (e) {
      if (e.status === 502) cache = null;
      return json({ error: e.message }, e.status || 500);
    }
  },
};
