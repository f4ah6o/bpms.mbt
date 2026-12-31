# bpms.mbt

**みどり市立図書館**を題材にした、ブラウザ完結型の永続 BPMS（Business Process Management System）です。  
BPMN 2.0 の解析・描画・FEEL 評価を行う [`@f12o/bpmn`](https://www.npmjs.com/package/@f12o/bpmn) と、MoonBit で記述した決定論的状態遷移カーネル（`f4ah6o/bpms` + `f4ah6o/workflows`）、およびブラウザの IndexedDB 永続化を組み合わせて動作します。

- **Live Demo (GitHub Pages)**: https://f4ah6o.github.io/bpms.mbt/
- **License**: Apache-2.0

## アーキテクチャ

1. **MoonBit コアカーネル (`src/core/`, `src/bindings/`)**
   - `f4ah6o/workflows` の `step_key` / `deadline_ready` / `can_execute_instance` / `should_replay_output` を用いた決定論的トークン遷移・並列合流・排他分岐・タイマー評価・冪等コマンド検証。
   - `scripts/build-core.mjs` により ESM モジュール `dist/bpms_core.mjs` を生成します。
2. **JavaScript ランタイム (`js/`)**
   - `js/bpmn-parser.mjs` / `js/feel-adapter.mjs`: `@f12o/bpmn` による BPMN 2.0 XML パース、意味検証、SVG / 業務フロー描画、FEEL 式評価。
   - `js/runtime.mjs`: 定義のバージョン固定、楽観的ロックによる再試行、タイマー発火、SVG サニタイズ。
   - `js/indexeddb-store.mjs` / `js/store-contract.mjs`: IndexedDB（DB 名 `bpms_mbt_v1`・物理バージョン `4`・`journal` 複合インデックス `by_instance_command`）による単一 `readwrite` トランザクション永続化、`BroadcastChannel` タブ間同期、安全なマイグレーションおよび非破壊バックアップ復元。新規コマンド時の不要な `journal` 読み取りを省略し、再送・バックアップ検証時の `(instance_id, command_id)` 照合をインデックス化しています。
3. **ブラウザ UI (`site/`)**
   - Vite でビルドされる静的サイト。サーバ・外部 API・実メール送信を一切使わずブラウザ単体で完結します。
   - ワークフロー状態（予約申込・差戻し・上下巻並列確保・`PT10S` 模擬通知待機・貸出完了）とリアルタイム連動する 2.5D ピクセルアート図書館シミュレーション（HTML5 Canvas・外部アセット不要）を搭載しています。

## 対応する BPMN 2.0 サブセット

| 要素 | 対応状況 | 備考 |
| --- | --- | --- |
| `StartEvent` | 対応 | 単一の開始イベント |
| `EndEvent` | 対応 | 複数の終了イベントに対応 |
| `UserTask` | 対応 | `<bpms:work candidateRole="..." formRef="..." />` 拡張属性 |
| `ExclusiveGateway` (XOR) | 対応 | FEEL 条件式（`=expr`）または `default` フロー。未定義・非 boolean・複数一致・一致なしは構造化エラー |
| `ParallelGateway` (AND) | 対応 | 並列分岐（fork）と全入力揃いによる 1 回限りの合流（join） |
| `IntermediateCatchEvent` (`TimerEventDefinition`) | 対応 | ISO 8601 `timeDuration`（例: `PT10S`、`PT30S`） |
| `ScriptTask` などの未対応要素 | 配備時に拒否 | 要素 ID・コード・理由・修正案を返却 |

## 同梱サンプル（みどり市立図書館）

`examples/` と `js/examples.mjs` に 4 つの架空サンプルを同梱しています。

1. **`examples/library-batch-reservation.bpmn`**（初期配備・統合検証用）  
   `予約申込 (patron)` → `窓口確認 (library.counter)` → XOR（`要修正` で申込へ差戻し / `受付` で並列分岐） → `上巻の確保 (library.upper)` & `下巻の確保 (library.lower)` → `両巻揃い合流` → `模擬通知待機 (PT10S)` → `用意完了案内 (library.counter)` → `窓口貸出 (library.counter)` → `貸出完了`
2. **`examples/library-reservation.bpmn`**（通常予約）  
   `予約受付確認` → `延滞確認`（延滞ありは `受付不可` で終了） → `在庫区分`（`local` / `remote` / `onLoan`） → `書架確保` / `他館取寄せ` / `返却確認` → `窓口貸出` → `貸出完了`
3. **`examples/library-return.bpmn`**（返却受付・最小例）  
   `開始` → `返却確認 (library.counter)` → `返却完了`
4. **`examples/library-unsupported-script.bpmn`**（配備拒否例）  
   未対応の `ScriptTask`（`autoCatalogScript`）を含み、配備時バリデーションで拒否されることを確認するためのサンプルです（初期配備されません）。

### ロールとフォーム

| ロール ID | 用途 | 主なフォーム (`formRef`) |
| --- | --- | --- |
| `patron` | 利用者 | `library.request@1` |
| `library.counter` | 図書館窓口 | `library.review@1`, `library.notify@1`, `library.checkout@1`, `library.standard_request@1`, `library.fulfill@1`, `library.return@1` |
| `library.upper` | 上巻担当 | `library.upper@1`, `library.fulfill@1` |
| `library.lower` | 下巻担当 | `library.lower@1`, `library.fulfill@1` |
| `admin` | 管理者（検証用・全ロール操作可） | 全フォーム |

## セットアップとコマンド

Node.js 22 以上および `.moonbit-toolchain.json` に固定された MoonBit ツールチェインを使用します。

```bash
# MoonBit ツールチェイン導入（Linux x86_64）
node scripts/install-toolchain.mjs

# 統一ブートストラップ（npm ci → moon update → pinned upstreams 同期・SHA-256 検証 → build:core）
npm run bootstrap

# MoonBit チェック・テスト
npm run check:moon
npm run test:moon

# Node.js 統合・移行・整合性テスト
npm run test:js

# 外部 tarball コンシューマ検証（2パッケージ overrides 統合検証）
npm run verify:consumer

# 単体 tarball 配布検証（overrides なし・空キャッシュ・単体 npm install）
npm run verify:consumer:standalone

# 静的サイトビルド・開発サーバ
npm run build:site
npm run dev:site

# 実ブラウザ Playwright E2E テスト（ビルド済み site/dist を検証）
npm run test:e2e
# 大規模作業一覧の実ブラウザ表示テスト（隔離データ1000件・10000件）
npm run test:e2e:worklist
```

## 動作仕様・制約

- **作業一覧のページング**: 対象ロールの未完了作業は取得順のまま50件ずつ表示します。件数バッジは全該当件数、前へ・次へで表示範囲を変更できます。ロール切替時は先頭へ戻り、最新の一覧が短くなればページを補正します。データ取得・並び順・IndexedDBスキーマは変更しておらず、全件取得・ソートの負荷は残ります。
- **ロール切替と権限**: 画面右上のロール切替はブラウザ内のローカル検証・体験用です。サーバ認証や組織レベルのアクセス制御は行いません。
- **タイマーとタブ再起動**: タイマーは期限時刻（`due_at_ms`）を IndexedDB に永続化し、ページ稼働中および再読み込み・再オープン時に自動評価します。タブを閉じている間はバックグラウンド発火しませんが、期限経過後に再オープンすれば即座に 1 回だけ発火します。
- **ローカル監査ログ**: 案件詳細に表示される監査ログ（`journal`）はブラウザ内 IndexedDB のローカル履歴です。外部改ざん耐性のある集中監査基盤ではありません。
- **統合検証の隔離**: ヘッダの `▶ 統合検証` ボタンは隔離 DB（`bpms_mbt_selftest_v2`）で実行されるため、通常の操作データ（`bpms_mbt_v1`）を変更しません。

## IndexedDB マイグレーション・退避・バックアップ復元

- **スキーマ v1 → v2 移行**: 本番 DB 名 `bpms_mbt_v1` を維持したまま物理バージョンを `2` に更新し、`meta` と `archivedLegacy` ストアを追加します。起動時の UI 描画・タイマー評価・初期配備よりも前に、全定義の生 UTF-8 XML から SHA-256 を再計算し、以前のサンプル定義および厳密 ID 一致で紐づく関連レコードを単一トランザクションで `archivedLegacy` へ退避します。ユーザーが作成した定義・案件や、同名でも XML を編集した定義はそのまま保持されます。
- **退避データの扱い**: 退避データは通常一覧・件数・タイマー・通常バックアップから完全に除外されます。画面上部バナーから JSON 出力（`bpms.mbt/legacy-archive@1`）または明示確認付きの完全削除を行えます。
- **安全なバックアップ復元 (`bpms.mbt/backup@1`)**: 復元前に形式・参照整合性・XML と保存済み IR の意味一致・退避対象・競合件数をプレビュー表示し、既存データを全消去しない非破壊マージを単一トランザクションで実行します。同一ファイルの再インポートも冪等です。
- **保証範囲の整理**:
  - **低水準ストア直呼び (`MemoryBpmsStore` / `IndexedDbBpmsStore`)**: `inspectBackup` / `importBackup` 入口で入力バンドルを同期的にディープクローンし、SHA-256 ダイジェストおよび `@f12o/bpmn` による XML→IR 意味照合を IndexedDB 書込トランザクション外で検証します。`putDefinition` の直接呼び出しは低水準書き込みとしてそのまま永続化されます。
  - **公開ランタイム API (`BpmsRuntime`)**: `deployDefinition` 時に XML 検証・IR 生成・原子バージョン採番を強制し、`startInstance` / `completeWorkItem` / `tickDueTimers` は固定された `definitionVersionId` の IR で実行します。
  - **ブラウザ UI (`site/src/main.mjs`)**: 復元前モーダルで検証エラー・構造化診断・退避件数・競合件数を表示し、エラーがあるバックアップは確定ボタンを無効化します。
  - **旧形式バックアップと採番履歴**: `definitionVersionSeq` を含まない旧バックアップは `Math.max(既存Seq, 既存定義, 取込定義)` で単調性を保護します（旧バックアップ出力前に削除済みの番号は復元不可）。`ir_version` や `condition_language` が省略された旧 IR は XML と明示 `processId` から一意に復元できる場合のみ補完し、曖昧または意味不一致の場合は実行対象へ入れず構造化診断を返します。
  - **保存済みレシート応答と実行履歴の整合性 (`validateReceiptResponseConsistency`)**: `inspectBackup` / `importBackup` / 復元プレビュー UI / `BpmsRuntime` 早期再送（`startInstance` / `claimWorkItem` / `completeWorkItem` / `tickDueTimers`） / 両ストア `commitPlan` で共通検証を実行します。ランタイム応答（`response.instance` または `transitions` を持つ応答、および `BpmsRuntime` 経由の再送）は、`response.instance.instance_id` が親インスタンス ID と一致し、`definition_version_id` が固定定義 ID と一致し、`revision` が `0..parent.revision` の安全な整数であることを検証します。また、MoonBit カーネルの 1 コマンド最大 1 履歴契約に基づき、同一 `(instanceId, commandId)` の `journal` 行を 0 件（履歴省略・旧形式は許容）・1 件（不正リビジョンは `receipt-response-journal-invalid-revision`、不一致は `receipt-response-journal-mismatch`）・複数件（順序に依らず `receipt-response-journal-duplicate` で拒否）および検索失敗（`receipt-response-journal-lookup-failed`）に明示分類します。正当な過去コマンドの再送は現在スナップショットへ上書きせず元の応答を返し、最小旧形式（`{ instance: { instance_id, revision }, transitions: [] }`）や低水準ストア直呼びの独自応答（`instance`/`transitions` なし；ただしトップレベル `instanceId` / `commandId` が矛盾または不正型・空文字の場合は拒否）との後方互換性を維持します。再送時のエラー優先順位は `command-id-conflict` > `orphan-receipt-conflict` > `receipt-response-conflict` であり、不整合検出時は構造化診断（`store` / `instanceId` / `commandId` / `code` / `field` / `reason` / `responseRevision` / `journalRevisions`、変数・個人情報なし）を返し、既存ストアを変更・削除しません。

## GitHub Pages デプロイ

GitHub Actions ワークフロー（`.github/workflows/deploy-pages.yml`）により、`main` ブランチからクリーンビルドした `site/dist/`（`.nojekyll` と `version.json` を含む）をデプロイブランチへ出力し、`gh-pages` への Pull Request 経由で公開します。
