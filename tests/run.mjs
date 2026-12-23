// デイリーログの自動テスト。
// 使い方: node tests/run.mjs            （すべて）
//         node tests/run.mjs チェック 明るさ （名前に含まれる語で絞り込み）
// 必要なもの: Node 22 以上（WebSocket が標準で使える）と Google Chrome。
// Chrome の場所が違うときは、環境変数 CHROME_PATH で指定する。
//
// 仕組み: リポジトリを小さな HTTP サーバーで配信し、ヘッドレス Chrome を DevTools プロトコルで操作する。
// アプリの JS は外から呼べない形なので、画面の要素を押して確かめる。
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const filters = process.argv.slice(2);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- 配信 ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(normalize(ROOT))) { res.writeHead(403).end(); return; }
    try {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(body);
    } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const URL0 = ORIGIN + '/index.html';

// ---------- Chrome ----------
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!CHROME) { console.error('Chrome が見つかりません。環境変数 CHROME_PATH で場所を指定してください。'); process.exit(2); }
const profile = await mkdtemp(join(tmpdir(), 'dll-test-'));
const DPORT = 9400 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DPORT}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let targets;
for (let i = 0; i < 100; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${DPORT}/json/list`)).json(); if (targets.some(t => t.type === 'page')) break; } catch { }
    await sleep(100);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let msgId = 0;
const waits = new Map(), listeners = [];
ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); }
    else if (m.method) listeners.forEach(fn => fn(m));
});
const send = (method, params = {}) => new Promise(r => { const i = ++msgId; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const pageErrors = [];
listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const waitEvent = (name, ms = 8000) => new Promise((resolve) => {
    const t = setTimeout(() => { listeners.splice(listeners.indexOf(fn), 1); resolve(null); }, ms);
    const fn = (m) => { if (m.method === name) { clearTimeout(t); listeners.splice(listeners.indexOf(fn), 1); resolve(m); } };
    listeners.push(fn);
});
await send('Runtime.enable');
await send('Page.enable');

// ページの中で使う道具
const PRELUDE = `
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(m + ': ' + x + ' !== ' + y); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rect = (e) => e.getBoundingClientRect();
const $ = (id) => document.getElementById(id);
const todoRow = () => document.querySelector('#list button.row:not(.checked):not(.late)');
const noOverflow = (tag) => { const W = document.documentElement.clientWidth; ok(document.documentElement.scrollWidth <= W, tag + ': 横にはみ出している (' + document.documentElement.scrollWidth + ' > ' + W + ')'); };
`;
async function run(body) {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${PRELUDE}\n${body}\n})()`, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.split('\n')[0] || r.result.exceptionDetails.text);
    return r.result.result.value;
}
async function open({ width = 390, height = 844, hash = '', fresh = true } = {}) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 769 });
    // 先に空のページへ移る（閉じる直前の自動保存が済んでから消すため）
    const blank = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: 'about:blank' });
    await blank;
    if (fresh) await send('Storage.clearDataForOrigin', { origin: ORIGIN, storageTypes: 'local_storage' });
    const loaded = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: URL0 + (hash ? '#' + hash : '') });
    await loaded;
    await sleep(250);
}

// ---------- テスト ----------
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('起動: エラーなく開き、版が version.json とそろう', async () => {
    await open();
    await run(`
        const v = (await (await fetch('version.json', { cache: 'no-cache' })).json()).version;
        await sleep(300);
        eq($('version').textContent, 'v' + v, '画面の版');
        const html = await (await fetch('index.html', { cache: 'no-cache' })).text();
        const sw = await (await fetch('sw.js', { cache: 'no-cache' })).text();
        const mf = await (await fetch('manifest.webmanifest', { cache: 'no-cache' })).text();
        const vs = [html, sw, mf].flatMap((t) => [...t.matchAll(/\\?v=([\\d.]+)/g)].map((m) => m[1]));
        ok(vs.length >= 13, '?v= の数: ' + vs.length);
        eq([...new Set(vs)], [v], 'index.html・sw.js・manifest の ?v=');
        ok(html.includes('>v' + v + '<'), 'index.html の版の表示');
        // アイコンの URL に版がないと、ブラウザのタブや PPP が古い画像を使い続ける
        for (const rel of ['icon', 'apple-touch-icon', 'manifest']) {
            ok(/\\?v=/.test(document.querySelector('link[rel="' + rel + '"]').getAttribute('href')), rel + ' の href に ?v=');
        }
        ok(todoRow(), '例の一覧が出る');
    `);
});

test('絵文字: 画面の文字とファイルにない', async () => {
    await open();
    await run(`
        const texts = [document.body.innerText, ...await Promise.all(['js/app.js', 'index.html', 'version.json'].map(async (f) => (await fetch(f)).text()))];
        const found = [...new Set(texts.join('').match(/\\p{Extended_Pictographic}/gu) || [])];
        eq(found, [], '絵文字');
    `);
});

test('チェック: ゲージが出て、3 秒たつと行が移る', async () => {
    await open();
    await run(`
        const id = todoRow().dataset.id;
        const row = () => document.querySelector('#list .row[data-id="' + id + '"]:not(.late)');
        row().querySelector('.box').click();
        ok(row() && row().classList.contains('checked'), 'すぐには移らず、済みになる');
        const bar = row().querySelector('.stay-bar');
        ok(bar, 'ゲージが出る');
        eq(getComputedStyle(bar).animationName, 'stay-shrink', 'ゲージが縮む');
        await sleep(1200);
        const bar2 = row().querySelector('.stay-bar');
        ok(bar2, '1 秒後もゲージがある');
        await sleep(2300);
        ok(!row(), '3 秒たつと一覧から移る');
    `);
});

test('チェック: 付けてすぐ外すとゲージを出さない', async () => {
    await open();
    await run(`
        const id = todoRow().dataset.id;
        const row = () => document.querySelector('#list .row[data-id="' + id + '"]:not(.late)');
        row().querySelector('.box').click();
        row().querySelector('.box').click();
        ok(!row().classList.contains('checked'), '外れている');
        ok(!row().querySelector('.stay-bar'), 'ゲージがない');
    `);
});

test('明るさ: 3 つから選べて、開き直しても残る', async () => {
    await open();
    await run(`
        $('btn-settings').click();
        const btn = (t) => document.querySelector('#s-theme [data-theme="' + t + '"]');
        eq(btn('auto').getAttribute('aria-pressed'), 'true', '最初は端末に合わせる');
        btn('light').click();
        eq(document.documentElement.dataset.theme, 'light', 'ライト');
        eq(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), '#f3f4f9', 'ライトの地の色');
        eq(document.querySelector('meta[name="theme-color"]').content, '#f3f4f9', '上の帯の色');
        btn('dark').click();
        eq(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), '#14161f', 'ダークの地の色');
        btn('light').click();
    `);
    await open({ fresh: false });
    await run(`
        eq(document.documentElement.dataset.theme, 'light', '開き直しても残る');
        // 描く前に当てる head のスクリプトだけで当たるか
        delete document.documentElement.dataset.theme;
        new Function(document.head.querySelector('script').textContent)();
        eq(document.documentElement.dataset.theme, 'light', 'head のスクリプトで当たる');
    `);
    await run(`
        $('btn-settings').click();
        document.querySelector('#s-theme [data-theme="auto"]').click();
        ok(!('theme' in document.documentElement.dataset), '端末に合わせるで属性を外す');
    `);
});

for (const w of [320, 360, 390]) {
    test(`横はみ出し: 幅 ${w}px（一覧・設定・編集）`, async () => {
        await open({ width: w, height: 800 });
        await run(`
            noOverflow('一覧');
            $('btn-settings').click(); noOverflow('設定'); $('dlg-settings').close();
            $('btn-edit').click(); noOverflow('編集'); $('btn-edit').click();
        `);
    });
}

test('アイコン: manifest の PNG がそろい、大きさが合う', async () => {
    await open();
    await run(`
        const m = await (await fetch('manifest.webmanifest')).json();
        const pngs = m.icons.filter((i) => i.type === 'image/png');
        ok(pngs.some((i) => i.sizes === '192x192'), '192px');
        ok(pngs.some((i) => i.sizes === '512x512' && !i.purpose), '512px');
        ok(pngs.some((i) => i.purpose === 'maskable'), 'maskable');
        for (const i of pngs) {
            const img = new Image(); img.src = i.src; await img.decode();
            eq(img.naturalWidth + 'x' + img.naturalHeight, i.sizes, i.src + ' の大きさ');
        }
    `);
});

test('サービスワーカー: オフラインでも開ける', async () => {
    await open();
    await run(`
        await navigator.serviceWorker.ready;
        for (let i = 0; i < 50 && !(await caches.match('index.html')); i++) await sleep(100);
        for (const f of ['index.html', 'css/style.css', 'js/app.js', 'icon-192.png']) ok(await caches.match(f, { ignoreSearch: true }), f + ' が保存されている');
    `);
    // 制御下に入れるため一度開き直す
    await open({ fresh: false });
    await send('Network.enable');
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    try {
        const loaded = waitEvent('Page.loadEventFired');
        await send('Page.reload', {});
        await loaded; await sleep(500);
        await run(`eq(document.title, 'デイリーログ', 'オフラインで開ける'); ok(todoRow(), '一覧が出る');`);
    } finally {
        await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    }
});

// ---------- 実行 ----------
let pass = 0, fail = 0;
const selected = tests.filter(t => !filters.length || filters.some(f => t.name.includes(f)));
for (const t of selected) {
    pageErrors.length = 0;
    const t0 = Date.now();
    try {
        const note = await t.fn();
        if (pageErrors.length) throw new Error('ページでエラー: ' + pageErrors.join(' / '));
        pass++;
        console.log(`  ok  ${t.name}${note ? `（${note}）` : ''}  ${Date.now() - t0}ms`);
    } catch (e) {
        fail++;
        console.log(`  NG  ${t.name}\n      ${e.message}`);
    }
}
console.log(`\n${pass} 件成功、${fail} 件失敗（${selected.length} 件中）`);
ws.close(); chrome.kill(); server.close();
await sleep(300);
await rm(profile, { recursive: true, force: true }).catch(() => { });
process.exit(fail ? 1 : 0);
