/**
 * journal-reader — 读任务执行日志（2026-12-07）

 * ══════════════════════════════════════════════════════════════════════════
 * 为什么需要

 *   调度器把每次执行写进 journal/YYYY-MM-DD.jsonl（扩展包那边），
 *   但面板不读 —— 用户看不到「谁在跑、跑得怎么样」。

 *   本模块只做一件事：**流式读尾部 N 行，聚合成面板能显示的视图**。

 * ── 数据格式 ─────────────────────────────────────────────────────────────

 * ```json
 * {"ts":1796601931141,"taskId":"ext-trim-agent-tools","owner":"ext",
 *  "run":"trim-agent-tools","event":"ok","ms":5,"reason":"到间隔"}
 * ```

 * event 取值：start / ok / skip / fail / error

 * ── 设计约束 ─────────────────────────────────────────────────────────────

 *   · **只读**：绝不写 journal（那是调度器的职责）
 *   · **不阻塞**：只读尾部，不解析整个文件（单日可达 700KB）
 *   · **容错**：单行损坏跳过，不抛错
 * ══════════════════════════════════════════════════════════════════════════
 */
import { existsSync, readdirSync, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { join } from 'node:path';

/** 尾部读取的默认行数。 */
const DEFAULT_LIMIT = 100;

/** 单次读取的最大字节（防止超大文件卡住）。 */
const MAX_READ_BYTES = 2 * 1024 * 1024;

/**
 * 任务中心 state 目录。
 *
 * 与扩展包调度器一致：`{DSH_HOME}/state/task-center`。
 */
function stateDir(dshHome) {
  const home = String(dshHome || process.env.DSH_HOME || join(process.env.HOME || '', '.dsh'));
  return join(home, 'state', 'task-center');
}

/**
 * 流式读文件尾部 N 行。
 *
 * 从文件末尾往前读块，凑够 N 行就停 —— 避免读整个 700KB 文件。
 *
 * @param {string} file
 * @param {number} limit
 * @returns {string[]} 行数组（不含空行）
 */
function readTailLines(file, limit) {

  let fd = -1;
  try {
    fd = openSync(file, 'r');
    const st = fstatSync(fd);
    const size = st.size;
    if (size === 0) return [];

    const chunk = 64 * 1024;
    let pos = size;
    let buf = Buffer.alloc(0);
    let total = 0;
    let lines = [];

    while (pos > 0 && total < MAX_READ_BYTES) {
      const len = Math.min(chunk, pos);
      pos -= len;
      const tmp = Buffer.alloc(len);
      readSync(fd, tmp, 0, len, pos);
      buf = Buffer.concat([tmp, buf]);
      total += len;

      const text = buf.toString('utf8');
      const parts = text.split('\n');
      // 第一段可能是半行（除非读到了文件头）
      const complete = pos > 0 ? parts.slice(1) : parts;
      if (complete.filter(Boolean).length >= limit) {
        lines = complete;
        break;
      }
    }
    if (!lines.length) lines = buf.toString('utf8').split('\n');
    return lines.filter(Boolean).slice(-limit);
  } catch {
    return [];
  } finally {
    if (fd >= 0) { try { closeSync(fd); } catch { /* ignore */ } }
  }
}

/**
 * 列可用的 journal 日期（倒序）。
 *
 * @param {string} dshHome
 * @returns {string[]} 形如 ['2026-12-07', '2026-12-06']
 */
export function listDates(dshHome) {
  const dir = join(stateDir(dshHome), 'journal');
  try {
    return readdirSync(dir)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
      .map((f) => f.slice(0, 10))
      .sort()
      .reverse();
  } catch {
    return [];
  }
}

/**
 * 读某天的执行记录（尾部 N 条）。
 *
 * @param {string} dshHome
 * @param {string} [date]  形如 '2026-12-07'，缺省今天
 * @param {number} [limit]
 * @returns {{ date: string, records: object[], total: number }}
 */
export function readJournal(dshHome, date, limit) {
  const d = String(date || '').trim() || new Date().toISOString().slice(0, 10);
  const n = Math.max(1, Math.min(500, Math.floor(Number(limit) || DEFAULT_LIMIT)));
  const file = join(stateDir(dshHome), 'journal', d + '.jsonl');
  if (!existsSync(file)) return { date: d, records: [], total: 0 };

  const lines = readTailLines(file, n);
  const records = [];
  for (const line of lines) {
    try {
      const j = JSON.parse(line);
      if (j && j.taskId) records.push(j);
    } catch { /* 坏行跳过 */ }
  }
  return { date: d, records, total: lines.length };
}

/**
 * 聚合：每个任务的最近状态。
 *
 * @param {object[]} records  readJournal().records
 * @returns {Array} 按最后执行时间倒序
 */
export function summarize(records) {
  const byTask = new Map();
  for (const r of records) {
    const id = String(r.taskId);
    if (r.event === 'start') continue;
    const prev = byTask.get(id);
    const cur = {
      taskId: id,
      owner: r.owner || '',
      lastEvent: r.event || '',
      lastAt: Number(r.ts) || 0,
      lastMs: Number(r.ms) || 0,
      lastReason: r.reason || '',
      ok: (prev ? prev.ok : 0) + (r.event === 'ok' ? 1 : 0),
      skip: (prev ? prev.skip : 0) + (r.event === 'skip' ? 1 : 0),
      fail: (prev ? prev.fail : 0) + (r.event === 'fail' || r.event === 'error' ? 1 : 0),
      runs: (prev ? prev.runs : 0) + 1,
    };
    // 保持「最后一次」是时间最晚的
    if (prev && prev.lastAt > cur.lastAt) {
      cur.lastEvent = prev.lastEvent;
      cur.lastAt = prev.lastAt;
      cur.lastMs = prev.lastMs;
      cur.lastReason = prev.lastReason;
    }
    byTask.set(id, cur);
  }
  return [...byTask.values()].sort((a, b) => b.lastAt - a.lastAt);
}

export default { listDates, readJournal, summarize };
