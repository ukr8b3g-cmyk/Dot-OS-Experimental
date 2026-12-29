[Back to project](../README.md) · [日本語](#日本語)

# Timing notes

These CSVs retain only routes, categories, file-local counters, delivery status and elapsed seconds. No wall-clock times, messages, account or request identifiers, or per-user hashes are included. The group number restarts per route and is only meaningful within this file.

- [repeat.csv](repeat.csv) contains five independent starts from an early version. The six adjacent intervals split the path from creation through webhook response, scheduled time, execution start, first retrieval, answer storage and display acknowledgement. The last three columns are cumulative. HTTP 200 only confirms webhook acceptance.
- [continuation.csv](continuation.csv) separates the initial event from follow-ups. It includes one complete three-step quiz and a small desktop sample. A missing acknowledgement is blank, never zero. Desktop group 3 reached storage in 113.452 s. Its final display time is unknown.
- Use `(display_ms - created_ms) / 1000` for end-to-end seconds. Substitute `first_read_ms` or `reply_ms` for the endpoint to measure time to retrieval or storage. The acknowledgement includes browser and network delays. The 102.934 s post-save delay in repeat sample 4 has no confirmed cause.
- For a comparison, keep the tab visible, use the same synthetic task and record any missing stages. Compare equivalent routes and separate initial requests from continuations. Use the desktop's timing detail or a private status view, then share only derived intervals. The two follow-ups in the hybrid sample averaged 4.932 s, 62.125 s less than the first reply. This is one sequence, not a controlled benchmark.

## 日本語

CSVには画面の種類、区分、表内だけの連番、受付結果、経過秒数だけを掲載しています。日時、質問、回答、利用者・要求の識別子、照合用ハッシュは含みません。グループ番号は画面ごとに振り直しています。

- [初期計測](repeat.csv) は個別に起動した5件です。要求作成、Webhook応答、実行予定、実行開始、初回取得、回答保存、表示確認の各区間と、作成から取得・保存・表示確認までの累計を記載しています。HTTP 200は通知の受付を示します。
- [継続計測](continuation.csv) は初回の event と同じ実行での continuation を分けています。空欄は未確認です。デスクトップの3組目は保存まで113.452秒で、表示時刻は確認できませんでした。
- 総所要秒数は表示報告の受信時刻から要求作成時刻を引いた値です。実際の描画に加え通信などの時間も含みます。初期計測4件目の保存後102.934秒の遅れは原因不明です。
- 比較時はタブを表示し、同じ画面と架空の質問で計測してください。初回と継続を区別し、欠測も記録します。共有するのは経過秒数だけにしてください。3問連続では継続2問が平均4.932秒で初回より62.125秒短くなりました。試行は1組だけです。
