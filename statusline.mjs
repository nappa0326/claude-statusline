#!/usr/bin/env node
// Claude Code statusLine スクリプト (Node.js / Windows対応版)
// 制限使用率 + 残り時間 + コンテキスト使用率 + Git状態 + ディレクトリ（色付き）
// 元: https://gist.github.com/wmoto-ai/fd27193632a8b612edaf6d94410901c1

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

// --- ANSIカラーコード ---
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';
const CYAN = '\x1b[36m';
const GRAY = '\x1b[90m';
const RESET = '\x1b[0m';

// --- 使用率に応じた色を返す ---
function getColor(pct, base = CYAN) {
  if (pct >= 80) return RED;
  if (pct >= 50) return YELLOW;
  return base;
}

// --- プログレスバー生成 ---
function makeProgressBar(pct, width = 10) {
  const filled = Math.round(pct * width / 100);
  const empty = width - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

// --- Git情報をキャッシュ付きで取得 ---
const CACHE_FILE = join(tmpdir(), 'claude-statusline-git-cache');
const CACHE_MAX_AGE = 5; // 秒

function getGitInfo(cwd) {
  // キャッシュ判定
  let useCache = false;
  if (existsSync(CACHE_FILE)) {
    try {
      const age = (Date.now() - statSync(CACHE_FILE).mtimeMs) / 1000;
      if (age <= CACHE_MAX_AGE) useCache = true;
    } catch {
      // statに失敗したら再取得
    }
  }

  if (useCache) {
    try {
      const cached = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
      // cwdが同じ場合のみキャッシュ有効
      if (cached.cwd === cwd) return cached;
    } catch {
      // パース失敗時は再取得
    }
  }

  const result = { cwd, branch: '', dirty: false };

  try {
    execSync('git rev-parse --git-dir', { cwd, stdio: 'ignore' });
  } catch {
    // gitリポジトリでない
    writeFileSync(CACHE_FILE, JSON.stringify(result));
    return result;
  }

  try {
    result.branch = execSync('git branch --show-current', {
      cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']
    }).trim();

    if (!result.branch) {
      // detached HEAD
      result.branch = execSync('git rev-parse --short HEAD', {
        cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']
      }).trim();
    }
  } catch {
    // ブランチ取得失敗
  }

  try {
    const status = execSync('git status --porcelain', {
      cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']
    }).trim();
    result.dirty = status.length > 0;
  } catch {
    // status取得失敗
  }

  writeFileSync(CACHE_FILE, JSON.stringify(result));
  return result;
}

// --- メイン処理 ---
let input = '';
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  const data = JSON.parse(input);

  // モデル名
  const model = data.model?.display_name ?? 'Unknown';

  // ディレクトリ表示（末尾2階層、最大24文字）
  const cwd = data.cwd ?? '';
  let dirStr = '';
  if (cwd) {
    const parent = basename(dirname(cwd));
    const current = basename(cwd);
    let shortCwd = (parent === '/' || parent === '.' || parent === cwd)
      ? current
      : `${parent}/${current}`;
    if (shortCwd.length > 24) {
      shortCwd = '…' + shortCwd.slice(-23);
    }
    dirStr = `${GRAY}${shortCwd}${RESET}`;
  }

  // Git状態
  let gitStr = '';
  if (cwd) {
    const git = getGitInfo(cwd);
    if (git.branch) {
      if (git.dirty) {
        gitStr = `${MAGENTA}⎇ ${git.branch}${YELLOW}*${RESET}`;
      } else {
        gitStr = `${GREEN}⎇ ${git.branch}${RESET}`;
      }
    }
  }

  // コンテキスト使用率
  let ctxStr = '';
  const usage = data.context_window?.current_usage;
  if (usage) {
    const current = (usage.input_tokens ?? 0)
      + (usage.cache_creation_input_tokens ?? 0)
      + (usage.cache_read_input_tokens ?? 0);
    const size = data.context_window?.context_window_size ?? 200000;
    const ctxPct = Math.round((current * 100) / size);
    const ctxColor = getColor(ctxPct, GREEN);
    const ctxBar = makeProgressBar(ctxPct);
    ctxStr = `📊 Ctx [${ctxColor}${ctxBar}${RESET}] ${ctxColor}${ctxPct}%${RESET}`;
  }

  // 5時間制限
  let fiveHourStr = '';
  const fiveHour = data.rate_limits?.five_hour;
  if (fiveHour?.used_percentage != null) {
    const pct = Math.round(fiveHour.used_percentage);
    const color = getColor(pct, CYAN);
    const bar = makeProgressBar(pct);

    let timeLeft = '';
    if (fiveHour.resets_at) {
      const diff = fiveHour.resets_at - Math.floor(Date.now() / 1000);
      if (diff > 0) {
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        timeLeft = ` ${GRAY}(${h}h${m}m)${RESET}`;
      }
    }

    fiveHourStr = `⏱️  5h [${color}${bar}${RESET}] ${color}${pct}%${RESET}${timeLeft}`;
  }

  // 7日間制限
  let sevenDayStr = '';
  const sevenDay = data.rate_limits?.seven_day;
  if (sevenDay?.used_percentage != null) {
    const pct = Math.round(sevenDay.used_percentage);
    const color = getColor(pct, MAGENTA);
    const bar = makeProgressBar(pct);
    sevenDayStr = `📅  7d [${color}${bar}${RESET}] ${color}${pct}%${RESET}`;
  }

  // --- 出力 ---
  let line1 = `${CYAN}${model}${RESET}`;
  if (gitStr) line1 += ` ${GRAY}|${RESET} ${gitStr}`;
  if (dirStr) line1 += ` ${GRAY}|${RESET} ${dirStr}`;

  console.log(line1);
  if (fiveHourStr) console.log(fiveHourStr);
  if (sevenDayStr) console.log(sevenDayStr);
  if (ctxStr) console.log(ctxStr);
});
