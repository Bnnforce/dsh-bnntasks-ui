/**
 * dsh-bnntasks-ui — 任务中心的可视化管理面板（独立插件）
 *
 * ══════════════════════════════════════════════════════════════════════════
 * 它管什么
 *
 *   `/sdcard/DSH/Bot/任务中心/tasks.json` —— 37 个任务的三层开关：
 *     masterEnabled      总闸（false = 全部停摆）
 *     disabledOwners     来源闸（['ext'] = 只停扩展包）
 *     tasks[].enabled    单任务开关
 *
 *   外加只读的状态展示：任务列表、模式、最近执行记录。
 *
 * ── 为什么做成独立插件 ────────────────────────────────────────────────────
 *
 *   任务中心**不属于任何一个插件**。它是个跨插件的基础设施：
 *     · 28 个 ext 任务来自扩展包 hooks
 *     · 9 个 plugin 任务来自各插件
 *     · 调度器本身在扩展包的 zz-central-scheduler.mjs
 *
 *   如果塞进某个业务插件，那个插件一关，管理面板就跟着没了 ——
 *   和 dsh-bnnbotbox 踩过的坑一模一样（见 Bot/文档/开发手册/插件开关规范.md）。
 *
 *   所以独立出来，**永远开着**，谁都不依赖。
 *
 * ── 它不做什么 ────────────────────────────────────────────────────────────
 *
 *   · 不跑任务（调度器在扩展包 hooks/zz-central-scheduler.mjs）
 *   · 不注册执行器
 *   · 不碰 journal 写入
 *
 *   它只做两件事：读 tasks.json 展示、改 tasks.json 保存。
 *   改完立刻生效（调度器 1 秒热读，不用重启）。
 * ══════════════════════════════════════════════════════════════════════════
 */

import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';

export const name = 'bnntasks-ui';
export const inject = [];

export const ROUTE_PATH = '/bnntasks/config';
export const HANDSHAKE_PATH = '/bnntasks/handshake';
export const STATUS_PATH = '/bnntasks/status';
export const TOKEN_GLOBAL = '__DSH_BNNTASKS_TOKEN__';

/* ── 路径解析 ──────────────────────────────────────────────────────────── */

/**
 * 任务中心目录。
 *
 * 优先级：DSH_TASK_CENTER（测试隔离）> {工作区}/Bot/任务中心
 * 工作区：BNN_WORKSPACE_ROOT > 从 qqbot 数据根上跳 > 常见候选。
 *
 * ⚠️ 绝不写 `~` 字面量 —— YAML/配置里 `~` 是 null，会推导出 `{ws}/~/任务中心`
 *   这种错误路径，读到装机铺底的 shadow 配置，任务中心静默降级。
 *   （2026-12-05 真实事故，见 插件开关规范.md 第八节）
 */
export function taskCenterDir() {
  const override = String(process.env.DSH_TASK_CENTER ?? '').trim();
  if (override) return resolve(override);

  const ws = String(process.env.BNN_WORKSPACE_ROOT ?? '').trim();
  if (ws) return join(resolve(ws), 'Bot', '任务中心');

  // 从 qqbot 数据根上跳一级：{ws}/Bot/dshqqbot → {ws}/Bot/任务中心
  const qdr = String(process.env.QQBOT_DATA_ROOT ?? '').trim();
  if (qdr) return join(resolve(qdr), '..', '任务中心');

  // 常见候选（按优先级）
  const home = String(process.env.DSH_HOME ?? '').trim() || join(homedir(), '.dsh');
  const candidates = [
    '/storage/emulated/0/DSH/Bot/任务中心',
    join(home, 'workspaces', 'Bot', '任务中心'),
  ];
  for (const c of candidates) {
    if (existsSync(join(c, 'tasks.json'))) return c;
  }
  return candidates[0];
}

export function tasksFile() {
  return join(taskCenterDir(), 'tasks.json');
}

/* ── 读 ────────────────────────────────────────────────────────────────── */

export function readTasks() {
  const p = tasksFile();
  if (!existsSync(p)) return { ok: false, error: '找不到 tasks.json：' + p };
  try {
    return { ok: true, data: JSON.parse(readFileSync(p, 'utf8')), path: p };
  } catch (err) {
    return { ok: false, error: 'tasks.json 解析失败：' + (err instanceof Error ? err.message : String(err)) };
  }
}

/* ── 写 ────────────────────────────────────────────────────────────────── */

/** 白名单字段校验：只允许改这三个，其余一律忽略。 */
export function sanitizePatch(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;

  if (input.masterEnabled !== undefined) out.masterEnabled = input.masterEnabled === true;

  if (Array.isArray(input.disabledOwners)) {
    out.disabledOwners = input.disabledOwners
      .map((x) => String(x).trim())
      .filter((x) => x === 'ext' || x === 'plugin');
  }

  if (input.tasks && typeof input.tasks === 'object' && !Array.isArray(input.tasks)) {
    const m = {};
    for (const [id, v] of Object.entries(input.tasks)) {
      if (typeof v === 'boolean') m[String(id)] = v;
    }
    if (Object.keys(m).length) out.tasks = m;
  }

  return out;
}

export function applyPatch(patch) {
  const r = readTasks();
  if (!r.ok) return r;

  const next = r.data;
  if (patch.masterEnabled !== undefined) next.masterEnabled = patch.masterEnabled;
  if (patch.disabledOwners !== undefined) next.disabledOwners = patch.disabledOwners;
  if (patch.tasks) {
    for (const t of next.tasks || []) {
      if (Object.prototype.hasOwnProperty.call(patch.tasks, t.id)) {
        t.enabled = patch.tasks[t.id];
      }
    }
  }

  // 备份一次（防止写坏）
  try { copyFileSync(r.path, r.path + '.bak-ui'); } catch { /* ignore */ }

  writeFileSync(r.path, JSON.stringify(next, null, 2) + '\n');
  return { ok: true, saved: patch };
}

export default { name, inject, taskCenterDir, tasksFile, readTasks, sanitizePatch, applyPatch };
