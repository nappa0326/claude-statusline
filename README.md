# claude-statusline

Claude Code のステータスラインに使用制限・コンテキスト使用率・Git状態・ディレクトリを表示する Node.js スクリプト。

[wmoto-ai/statusline-usage-display](https://gist.github.com/wmoto-ai/fd27193632a8b612edaf6d94410901c1) の bash 版を Node.js に移植し、**Windows ネイティブ版 Claude Code** でも動作するようにしたもの。

## 表示例

```
Opus 4.6 (1M context) | ⎇ main* | repo/dir
⏱️  5h [████░░░░░░] 31% (3h29m)
📅  7d [██░░░░░░░░] 5%
📊 Ctx [█████░░░░░] 48%
```

## 表示内容

| 行 | 内容 |
|----|------|
| 1行目 | モデル名 / Gitブランチ（dirty状態は`*`） / 作業ディレクトリ |
| 2行目 | 5時間セッション制限の使用率 + 残り時間 |
| 3行目 | 7日間週次制限の使用率 |
| 4行目 | コンテキストウィンドウ使用率 |

使用率に応じて色が変化します（<50%: 緑/シアン、50-79%: 黄、80%+: 赤）。

`rate_limits` は初回APIレスポンス後に表示されます（Claude.ai Pro/Max サブスクライバーのみ）。

## セットアップ

### 1. スクリプトを配置

```bash
cp statusline.mjs ~/.claude/scripts/statusline.mjs
```

または直接ダウンロード:

```bash
mkdir -p ~/.claude/scripts
curl -o ~/.claude/scripts/statusline.mjs https://raw.githubusercontent.com/nappa0326/claude-statusline/master/statusline.mjs
```

### 2. settings.json に追加

`~/.claude/settings.json` に以下を追加:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node ~/.claude/scripts/statusline.mjs"
  }
}
```

### 3. 動作確認

Claude Code を再起動するか、次のメッセージを送信すると表示されます。

手動テスト:

```bash
echo '{"model":{"display_name":"Opus"},"cwd":".","context_window":{"context_window_size":200000,"current_usage":{"input_tokens":50000,"output_tokens":1000,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}' | node ~/.claude/scripts/statusline.mjs
```

## 要件

- Claude Code v2.1.80+（`rate_limits` フィールド対応）
- Node.js（Claude Code ユーザーであればインストール済み）

## bash 版との違い

| 項目 | bash 版（元Gist） | Node.js 版（本リポジトリ） |
|------|-------------------|--------------------------|
| `jq` 依存 | 必要 | 不要（JSON.parse） |
| `date +%s` | 必要 | 不要（Date.now()） |
| `stat` コマンド | OS間で構文が異なる | `fs.statSync()`（クロスプラットフォーム） |
| `/tmp/` キャッシュ | OS依存 | `os.tmpdir()`（OS自動判定） |
| Windows 対応 | Git Bash + jq インストールが必要 | Node.js のみで動作 |

## クレジット

- 元のアイデアと bash 実装: [wmoto-ai](https://gist.github.com/wmoto-ai/fd27193632a8b612edaf6d94410901c1)

## ライセンス

MIT
