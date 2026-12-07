/**
 * tasks-route — 任务中心面板的 HTTP 端点（宿主侧）
 *
 * 三个端点：
 *   GET  /bnntasks/handshake   换口令（同源页面）
 *   GET  /bnntasks/config      读 tasks.json + 任务清单
 *   POST /bnntasks/config      写三层开关
 *
 * ⚠️ 注册方式必须照 dsh-bnnbotbox 的成功写法（2026-12-05 实测踩过）：
 *   ① 必须 webCtx.effect(() => register(...)) 包一层
 *      cordis 的 effect(execute) 会立即执行 execute 并把返回值当清理函数。
 *      直接 register 再 return offRoute 会被立刻调用 => 注册完立刻删 => 404。
 *   ② 必须传对象 { kind:'exact', path, handler }
 *      不能传位置参数 register(path, handler)。
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

import { readTasks, sanitizePatch, applyPatch } from './tasks-store.js';

const TOKEN_SLOT = Symbol.for('dsh-bnntasks-ui.token');
import { listDates, readJournal, summarize } from './journal-reader.js';

const ROUTE = '/bnntasks/config';

/** 执行历史端点（2026-12-07 新增）。 */
export const JOURNAL_ROUTE = '/bnntasks/journal';
const HANDSHAKE = '/bnntasks/handshake';
const TOKEN_GLOBAL = '__DSH_BNNTASKS_TOKEN__';

function dshHome() {
  return String(process.env.DSH_HOME ?? '').trim() || join(homedir(), '.dsh');
}

function tokenFilePath() {
  return join(dshHome(), 'data', 'dsh-bnntasks-ui', 'state', 'token.txt');
}

export function settingsToken() {
  const cached = globalThis[TOKEN_SLOT];
  if (cached) return cached;

  const p = tokenFilePath();
  try {
    if (existsSync(p)) {
      const t = readFileSync(p, 'utf8').trim();
      if (t) { globalThis[TOKEN_SLOT] = t; return t; }
    }
  } catch { /* ignore */ }

  const fresh = randomUUID();
  try {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, fresh + '\n', { mode: 0o600 });
  } catch { /* ignore */ }
  globalThis[TOKEN_SLOT] = fresh;
  return fresh;
}

function isLoopback(address) {
  const a = String(address ?? '');
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1' || a === 'localhost';
}

/**
 * 同源判定。
 *
 * ⚠️ 2026-12-05 实测修正：原来「没 Origin 头就拒」把 curl / 服务端请求全拒了，
 *   报 bad origin。正确的判定是：
 *     · 有 sec-fetch-site → 必须同源/none
 *     · 没 sec-fetch-site 但有 Origin → 比对 host
 *     · **两者都没有** → 放行（非浏览器工具，如 curl / 监控脚本）
 *   真正的防线是**令牌**，不是 Origin（Origin 只是浏览器侧的 CSRF 辅助）。
 */
/**
 * 同源判定 —— 与 dsh-bnnbotbox 的 settings-route.js 保持完全一致的写法。
 *
 * 顺序：
 *   ① 有 sec-fetch-site → 必须 same-origin / none
 *   ② 有 referer → 必须是本机地址
 *   ③ 两者都没有 → 放行（curl / 监控脚本；真正的防线是令牌）
 */
function isSameOriginPage(req) {
  const site = String(req?.headers?.['sec-fetch-site'] ?? '').toLowerCase();
  if (site === 'same-origin' || site === 'none') return true;
  const ref = String(req?.headers?.referer ?? '');
  if (!ref) return true; // 非浏览器请求，靠令牌把关
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//.test(ref);
}

function sendJson(res, code, body) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function taskListView(data) {
  const list = Array.isArray(data?.tasks) ? data.tasks : [];
  return list.map((t) => ({
    id: String(t.id ?? ''),
    owner: String(t.owner ?? ''),
    run: String(t.run ?? ''),
    kind: String(t.kind ?? ''),
    enabled: t.enabled !== false,
    everyMs: Number(t.everyMs) || 0,
    note: String(t.note ?? '').slice(0, 200),
  }));
}

export function installTasksRoute(ctx, logger) {
  const token = settingsToken();

  try {
    if (typeof ctx?.on === 'function') {
      ctx.on('webserver/index-inject', (table) => {
        try {
          if (table && typeof table === 'object') table[TOKEN_GLOBAL] = JSON.stringify(token);
        } catch { /* ignore */ }
      });
    }
  } catch { /* ignore */ }

  ctx.inject(['webServer'], (webCtx) => {
    if (typeof webCtx?.webServer?.register !== 'function') {
      logger?.warn?.('[bnntasks-ui] webServer 不可用，端点未挂载');
      return;
    }

    webCtx.effect(() => {
      if (typeof webCtx?.webServer?.register !== 'function') return;

      const off1 = webCtx.webServer.register({
        kind: 'exact',
        path: HANDSHAKE,
        handler: (req, res) => {
          if (!isLoopback(req.socket?.remoteAddress)) return sendJson(res, 403, { ok: false, error: 'only loopback' });
          if (!isSameOriginPage(req)) return sendJson(res, 403, { ok: false, error: 'bad origin' });
          sendJson(res, 200, { ok: true, token });
        },
      });

      const off2 = webCtx.webServer.register({
        kind: 'exact',
        path: ROUTE,
        handler: async (req, res) => {
          if (!isLoopback(req.socket?.remoteAddress)) return sendJson(res, 403, { ok: false, error: 'only loopback' });
          if (!isSameOriginPage(req)) return sendJson(res, 403, { ok: false, error: 'bad origin' });

          const given = String(req.headers?.['x-bnntasks-token'] ?? '');
          if (given !== token) return sendJson(res, 403, { ok: false, error: '缺少有效令牌' });

          if (req.method === 'GET') {
            const r = readTasks();
            // 诊断：把实际解析到的路径返回给客户端（排查路径错位用）
            if (!r.ok) return sendJson(res, 500, { ok: false, error: r.error, path: r.path });
            const d = r.data;
            return sendJson(res, 200, {
              ok: true,
              path: r.path,
              mode: String(d.mode ?? 'live'),
              masterEnabled: d.masterEnabled !== false,
              disabledOwners: Array.isArray(d.disabledOwners) ? d.disabledOwners : [],
              timezone: String(d.timezone ?? ''),
              tickMs: Number(d.tickMs) || 0,
              tasks: taskListView(d),
            });
          }

          if (req.method === 'POST') {
            let raw = '';
            try { raw = await readBody(req); } catch (err) {
              return sendJson(res, 413, { ok: false, error: err instanceof Error ? err.message : String(err) });
            }
            let body = {};
            try { body = JSON.parse(raw || '{}'); } catch {
              return sendJson(res, 400, { ok: false, error: 'body 不是合法 JSON' });
            }
            const patch = sanitizePatch(body);
            if (!Object.keys(patch).length) return sendJson(res, 400, { ok: false, error: '没有可写字段' });
            const r = applyPatch(patch);
            if (!r.ok) return sendJson(res, 500, { ok: false, error: r.error });
            logger?.info?.('[bnntasks-ui] 已保存: ' + JSON.stringify(patch).slice(0, 200));
            return sendJson(res, 200, { ok: true, saved: patch });
          }

          return sendJson(res, 405, { ok: false, error: '只支持 GET / POST' });
        },
      });

      // ── 执行历史端点（只读） ──────────────────────────────────
      const off3 = webCtx.webServer.register({
        kind: 'exact',
        path: JOURNAL_ROUTE,
        handler: (req, res) => {
          if (!isLoopback(req.socket?.remoteAddress)) return sendJson(res, 403, { ok: false, error: 'only loopback' });
          if (!isSameOriginPage(req)) return sendJson(res, 403, { ok: false, error: 'bad origin' });
          const given = String(req.headers?.['x-bnntasks-token'] ?? '');
          if (given !== token) return sendJson(res, 403, { ok: false, error: '缺少有效令牌' });
          if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: '只支持 GET' });

          try {
            const url = new URL(String(req.url || ''), 'http://localhost');
            const date = url.searchParams.get('date') || undefined;
            const limit = Number(url.searchParams.get('limit')) || 100;
            const j = readJournal(null, date, limit);
            const items = summarize(j.records);
            return sendJson(res, 200, {
              ok: true,
              date: j.date,
              dates: listDates(),
              count: j.records.length,
              items,
              records: j.records,
            });
          } catch (err) {
            logger?.warn?.('[bnntasks-ui] journal 读取失败: ' + (err instanceof Error ? err.message : String(err)));
            return sendJson(res, 500, { ok: false, error: 'read-failed' });
          }
        },
      });

      return () => {
        try { off1?.(); } catch { /* ignore */ }
        try { off2?.(); } catch { /* ignore */ }
        try { off3?.(); } catch { /* ignore */ }
      };
    }, 'bnntasks-ui: task center routes');

    logger?.info?.('[bnntasks-ui] 端点已挂载: ' + ROUTE);
  });
}

export default { settingsToken, installTasksRoute, ROUTE, JOURNAL_ROUTE, HANDSHAKE, TOKEN_GLOBAL };
