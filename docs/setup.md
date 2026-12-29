[Back to project](../README.md) · [日本語](#日本語)

# Private setup for developers

This is a porting guide. The local preview cannot create a subscription. A clean deployment on a second account has not been verified.

1. Run the local checks in the README with Node 24 and Bash. The preview binds to loopback, uses one simulated identity and an in-memory database. Do not expose it on a network.
2. Create an **owner-only** ChatGPT Site in your own environment with D1 and MCP. Keep the Site's own project ID in the ignored `.openai/hosting.json`. Merge the binding and capability from [the example](../.openai/hosting.example.json). The build falls back to this example for local validation only.
3. Bind a fresh D1 database as `DB`. Apply the SQL migrations in [journal order](../drizzle/meta/_journal.json) once, using the host's migration mechanism. Set `D5_VAULT_KEY` as a private Site secret using 32 random bytes encoded in Base64. Never commit it or change it during a subscription. It protects delivery credentials. Notes, prompts and replies are stored in D1 and can remain there after a test.
4. Build and validate, then deploy privately using the Site's tooling. The Worker expects a trusted host to supply the authenticated identity. Do not expose it directly as a public Worker. Keep the Site private even if the source is public.
5. Connect the Site's `/mcp` to your own Codex environment. Check that event discovery returns `job.created` and the tools include `d5_status`, `get_pending_job` and `submit_result`. If event support is missing, stop here. Create one persistent event subscription in a dedicated conversation. Verify the signed handshake and active status. This implementation caps each subscription term at 24 hours. Check renewal separately.
6. Use the [handler contract](handler.md) when configuring your own automation. Send a short synthetic message from `/desktop` and keep the tab visible. Check retrieval, reply and display independently. The other pages are test harnesses: `/` is single-use, `/repeat` measures independent starts, `/hybrid` tests one event and two follow-ups. Use one flow at a time.

## 日本語

別アカウントでの新規構築は未検証です。ローカルプレビューでは購読できません。

1. Node.js 24とBashでREADMEのテストを実行します。プレビューは仮の利用者1人とメモリ上のDBを使います。外部に公開しないでください。
2. 自分の環境でD1とMCPを利用できる本人限定のChatGPT Siteを作成します。サイト固有の設定はGit対象外の `.openai/hosting.json` に置き、[設定例](../.openai/hosting.example.json) のDBとMCP設定を反映します。設定例だけでのビルドはローカル検証用です。
3. 新しいD1を `DB` として接続し、[定義順](../drizzle/meta/_journal.json) にSQLを一度ずつ適用します。32バイトの乱数をBase64に変換して、サイトの秘密環境変数 `D5_VAULT_KEY` に設定します。Gitには入れず、購読中は変更しません。この鍵は通知の認証情報を保護します。メモ、質問、回答はD1に残ります。
4. ビルド・検証後、Sitesの手順で本人限定デプロイします。ホストが利用者を認証してIDを渡す前提です。Workerを直接インターネットに公開しないでください。
5. 自分のCodex環境にサイトの `/mcp` を接続し、イベント `job.created` と上記3つのツールを確認します。イベントが使えなければここで止めます。専用の会話で継続購読を1件作成し、署名付きの購読確認と有効状態を確認します。実装上、1回の購読期間は最大24時間です。更新の成否は別途確認してください。
6. [受信処理の仕様](handler.md) を参照して自分の自動処理を設定します。`/desktop` で架空の短文を送り、タブを表示したまま取得、保存、表示確認を分けて確認します。`/` は単発、`/repeat` は個別起動、`/hybrid` は初回と継続2件を測る試験用です。各試験は別々に実行します。
