[日本語はこちら](#日本語) · [Performance data / 計測シート](benchmarks/) · [Setup / 導入手順](docs/setup.md)

# Dot OS — Experimental

**Can a Codex conversation power a small desktop in a browser?** This is a feasibility experiment inspired by [Muse OS](https://github.com/fuzionix/muse-os). It brings a file browser, a text editor and Codex chat into one private ChatGPT Site. The interface is currently in Japanese.

> **Expect a slow first reply.** In one three-question test, the first reply took **67.057 seconds** and the follow-ups took **4.831** and **5.033 seconds**. Testing is still very limited. Use disposable notes and keep your own backups.

Tested with **ChatGPT Pro**. Plus and other plans have not been tested here. We do not know the minimum plan or whether all accounts have the required Sites, D1, MCP Events and Codex automation features. This repository contains the source, with no hosted account, active subscription or shared workspace.

![Dot OS desktop preview with sample files and Codex chat](docs/screenshots/desktop-preview.jpg)

*Actual local preview with sample data; live AI delivery is disabled.*

## What you can try

- **Organize notes.** Search titles and text, create folders, import UTF-8 text files, mark favorites and restore items from the trash.
- **Ask Codex.** Ask about a saved note or send two or three short questions as one request. Explicit creation requests can add a folder and up to five new notes.
- **Review edits.** Request a rewrite of a selection or a whole note. Compare the proposal with the original, then apply it yourself or save a copy.
- **Work across notes.** Select 2–20 saved notes (64 KiB of combined text), compare them, summarize them or merge overlaps. Review the sources and save the result as a new note yourself.

For example, select two meeting notes and ask which deadlines disagree. Check the numbered sources in the answer before saving a combined plan. The originals stay in place.

## Try the local preview

Use Node.js 24 and Bash. No package installation or API key is needed for this preview.

```sh
npm run dev
```

Open [the local desktop](http://127.0.0.1:3000/desktop). Try creating, saving and searching a sample note. **Local storage is in memory and resets on exit. AI delivery is disabled.** To run the checks, use `npm test`, `npm run build` and `npm run validate`.

For live chat, follow the [private setup guide](docs/setup.md). The Site writes a request to D1 and sends a `job.created` event. Codex retrieves the job and saves one answer. The browser checks for the result and acknowledges display. After each of the first two replies the same run can wait up to 60 seconds for another request. A later message may need a fresh start.

## Performance and limitations

[Original five samples](benchmarks/repeat.csv) · [First replies and follow-ups](benchmarks/continuation.csv) · [Measurement method](benchmarks/README.md)

| Experiment | First or independent reply | Follow-ups |
| --- | --- | --- |
| Earlier independent events, `/repeat` | 40.006–152.377 s, median 84.730 s (5) | None |
| One quiz sequence, `/hybrid` | 67.057 s | 4.831 s and 5.033 s |
| Desktop chat, `/desktop` | 65.011 s and 103.503 s, one unconfirmed | 5.614 s (1) |

These times end when the server receives the browser acknowledgement. They include scheduling, retrieval, processing and display confirmation. In the hybrid test, **42.922 seconds elapsed before Codex first fetched the question**. The two follow-ups averaged 4.932 seconds end to end. A single short quiz cannot predict performance on longer notes.

The local tests use in-memory SQLite and simulated delivery. We have very little evidence about long sessions, subscription renewal, background tabs, recovery after interruptions, usage costs or behavior across accounts. No production reliability or security audit is claimed. Avoid personal, confidential or irreplaceable data.

## Help improve it

The most useful contributions are **faster first replies**, fewer unnecessary status checks and reliable recovery without duplicate answers. Please include a reproducible test, the route, the number of samples and anonymized before/after durations. Keep first starts and follow-ups separate. Never post note contents, prompts, account details, private URLs, raw logs, IDs, tickets or keys.

---

## 日本語

**Codexの会話から、ブラウザ上の小さなデスクトップを動かせるか。** [Muse OS](https://github.com/fuzionix/muse-os) を参考に、本人限定のChatGPT Sitesにファイル管理、メモ編集、Codexチャットをまとめた実験です。画面は日本語です。

> **初回応答はかなり遅く、検証もまだ不足しています。** 3問の実験では、最初の回答に **67.057秒**、続く2問に **4.831秒、5.033秒** かかりました。消えても困らないサンプルで試し、原本は別に保管してください。

検証環境は **ChatGPT Pro** です。Plusを含む他プランは未検証です。最低限必要なプランや、各アカウントでSites、D1、MCP Events、Codexの自動実行を利用できるかは確認できていません。公開するのはソースコードです。稼働中の個人用サイトや購読、保存データは含みません。

### できること

- **メモの整理**　フォルダ作成、名前・本文検索、UTF-8テキストの取り込み、お気に入り、ごみ箱からの復元。
- **Codexへの相談**　保存済みメモについて質問したり、2〜3問を一度に送信したりできます。明示的に依頼すれば、フォルダと最大5件のメモを新規作成できます。
- **文章の修正**　選択範囲または全文の修正案を比較し、自分で適用するか、別名で保存できます。
- **複数メモの比較・要約・統合**　保存済みの2〜20件、本文合計64 KiBまでを選択できます。結果は出典を確認して自分で新しいメモに保存します。

たとえば、会議メモを2件選び「締め切りが食い違う箇所を資料番号付きで教えて」と依頼できます。元のメモを残したまま、確認した結果を別のメモにまとめられます。

### 手元で試す

Node.js 24とBashを使います。ローカルプレビューにはパッケージの追加やAPIキーは不要です。

```sh
npm run dev
```

[ローカルのデスクトップ](http://127.0.0.1:3000/desktop) でメモの作成、保存、検索を試せます。**ローカルのデータは終了時に消え、AI送信は無効です。** 検証コマンドは `npm test`、`npm run build`、`npm run validate` です。

実際にCodexと通信するには [本人限定サイトの設定](docs/setup.md#日本語) が必要です。画面からの要求をD1に保存し、`job.created` でCodexを起動します。Codexが要求を取得して回答を保存すると、画面が読み取って表示を報告します。最初の2回答の直後は各最大60秒、同じ実行で次の質問を待てます。期限を過ぎると再び起動待ちが発生します。

### 速度と検証の限界

[初期計測シート](benchmarks/repeat.csv) · [継続計測シート](benchmarks/continuation.csv) · [計測方法](benchmarks/README.md#日本語) · [機能の詳細](docs/phases.ja.md)

| 試験 | 初回・個別起動 | 継続時 |
| --- | --- | --- |
| 初期の個別起動 `/repeat` | 40.006〜152.377秒、中央値84.730秒（5件） | 対象外 |
| 3問連続 `/hybrid` | 67.057秒 | 4.831秒、5.033秒 |
| デスクトップ `/desktop` | 65.011秒、103.503秒、ほか1件は表示未確認 | 5.614秒（1件） |

要求作成からブラウザの表示報告がサーバーに届くまでを計測しました。3問連続の初回は、Codexが問題を取得するまでに **42.922秒** かかりました。継続2問は表示確認まで平均4.932秒です。短いクイズ1回の結果で、長文の処理速度は予測できません。

ローカルテストではメモリ上のSQLiteと模擬通信を使用します。長時間運用、購読更新、バックグラウンドタブ、中断後の復旧、利用枠の消費、アカウントによる違いは十分に検証できていません。本番運用の信頼性や安全性も未確認です。個人情報、機密情報、失うと困るデータは入力しないでください。

### 改良にご協力ください

特に **初回応答の短縮**、不要な照会の削減、回答を重複させずに中断から復旧する方法を探しています。改善案やプルリクエストには再現手順、対象画面、試行数、改善前後の所要時間を添えてください。初回と継続を分け、メモ本文、質問、アカウント情報、非公開URL、生ログ、各種ID、チケット、鍵は掲載しないでください。
