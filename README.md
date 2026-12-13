# DailyLoginLog

ソシャゲのデイリー（ログイン・ミッション）を管理するウェブアプリ。スマホと PC の両方で使い、GitHub Pages で公開する。

## 作りたいもの

- ゲームごとに締め切り時刻を持つ（24時以降の表記。例: 29時 = 翌5時）。締め切りを過ぎたら自動でチェックが外れる。
- 区分は 必修 / 選択必修 / 選択 / クリア済み。
- 締め切り前に通知する。
- チェックの記録は Cloudflare Workers を中継して Notion のデータベースに1回1行（日付・ゲーム・区分・時刻）で保存する。スマホと PC の状態もこれでそろえる。Notion の鍵は Worker 側に置き、リポジトリには入れない。

## 公開ページ

https://arata-a3.github.io/DailyLoginLog/

## 今の作り（v1.4）

- 端末の中（localStorage、キー `dailyloginlog-v1`）に保存する。設定で合言葉を入れて「つなぐ」と、Notion と同期する。
- 締め切りは「その日の 0 時からの分」で持つ（29 時 = 1740）。毎日その時刻を過ぎると、前のチェックは今の期間に入らなくなり、外れて見える。
- 通知はアプリを開いている間だけ。締め切りの指定の分前に、チェックしていないゲームをまとめて 1 回知らせる。
- 一覧は画面右上の編集から追加・編集・並べ替え・削除できる。最初の中身は下の「元にしたもの」。
- 画面は 必修・選択必修・選択・今日済み のタブ（`settings.tab`）。区分のタブにはまだのゲームだけを締め切りの近い順に出し、チェックしたら今日済みへ移る。クリア済みのゲームは今日済みタブの下に畳んで置く（`settings.closed`）。
- 区分は、行の長押し（PC では右クリック）か、編集のときの区分の名札から選び直せる。

## 同期のしくみ

アプリ → Cloudflare Worker（`worker/`）→ Notion。Notion の「デイリーログ」ページの下に、Worker が 2 つのデータベースを作る。

| データベース | 列 |
|---|---|
| ゲーム一覧 | 名前・区分・締め切り（時。29.5 = 29時30分）・順番 |
| デイリーの記録 | ゲーム・日付（その期間が何日の分か）・区分・時刻・ゲームID |

- チェック 1 回で記録に 1 行足す。外すとその行をゴミ箱に移す。
- アプリは操作をためておき（`sync.queue`）、順に Worker へ送る。つながらないときは残しておき、あとで送る。
- 開いたとき・画面に戻ったとき・2 分ごとに Notion から読み直し、一覧と今の期間のチェックを置き換える。送っていない操作が残っている間は読み直さない。
- Notion 側でゲーム一覧を直しても、次に読み直したときにアプリに入る。
- ほかの端末は、つないだ端末の設定の「ほかの端末をつなぐ」で出る QR コード（`#key=合言葉` 付きのリンク）で、合言葉を打たずにつなげる。開くとリンクから合言葉を消す。QR は `js/qrcode.js`（qrcode-generator 1.5.2、MIT）で作る。

### Worker の設定

- URL: `https://daily-login-log.daily-login-log-worker.workers.dev`（`js/app.js` の `WORKER_URL`）
- `worker/wrangler.toml` の `PARENT_PAGE_ID`: Notion の「デイリーログ」ページの ID
- 秘密の値（Worker の secret）: `NOTION_TOKEN`（Notion の API トークン。有効期限なし）、`APP_KEY`（アプリに入れる合言葉）。手元では `worker/.secrets/` に置いている（git には入れない）。
- 置き直し: `cd worker && npm install && npx wrangler deploy`。secret の入れ直しは `tr -d '

 ' < .secrets/notion-token.txt | npx wrangler secret put NOTION_TOKEN`。
- Notion の API は `2025-09-03` 版（データベースの中の data source に読み書きする形）。

### これから

- 閉じていても届く通知（Worker の定期実行と Web Push）。

## ファイル

| ファイル | 内容 |
|---|---|
| `index.html` | 画面 |
| `js/app.js` | 動き（締め切りの計算、チェック、一覧の編集、通知、設定） |
| `css/style.css` | 見た目（ライト・ダークは端末の設定に合わせる） |
| `version.json` | バージョンと変更の記録 |
| `version-history.js` | バージョンを押すと変更の記録を開く部品 |
| `sw.js` | オフラインで開くための保存と、通知を押したときの動き |
| `js/qrcode.js` | QR コードを作る部品（qrcode-generator） |
| `worker/` | Notion との中継（Cloudflare Worker） |
| `icon.svg` ほか | アイコン。PNG は `icon.svg` をヘッドレス Chrome で書き出したもの |

## 元にしたもの

これまで Notion で毎日「○月○日のデイリー」ページを複製し、ゲームごとのチェックボックスで管理していた。今のゲームと締め切り:

必修
- 24時: ツムツム, ラムの泉
- 25時: HoYoLAB(スタレ), HoYoLAB(ゼンゼロ)
- 28時: サモンズ, モンスト
- 29時: 学園アイドルマスター, Shadowverse Worlds Beyond ログイン, Shadowverse Worlds Beyond ミッション, グラブル, ペルソナ５ The Phantom X

選択必修
- 24時: ツイステ
- 29時: ウマ娘, DQスマグロ, 崩壊：スターレイル
- 33時: ネンサバ
- 39時: ポケ森 コンプ

選択
- 17時: ウォレル
- 24時: Pokémon GO, MH Now, キャプテン スターワン, オセロニア, ピッコマ
- 25時: Gジェネ ET
- 27時: lol
- 28時: パンドランド, SNAP, トリッカル
- 29時: ゼンレスゾーンゼロ, メタルストーム, 鳴潮
- 30時: 雀魂
- 32時: 杖と剣の伝説
- 33時: AFKジャーニー, ポケモンユナイト, 最強ドラゴン
- 39時: New 電波人間のRPG FREE!, Pokémon Masters EX, ポケまぜ, Pixel RPG, Pokémon Card

クリア済み
- 24時: デビラビローグ
- 33時: パズドラゼロ