/**
 * dsh-bnntasks-ui — 任务中心管理面板（入口）
 *
 * 只做一件事：把 /bnntasks/* 端点挂上。
 * 不跑任务、不注册执行器、不碰 journal —— 那些是扩展包调度器的活。
 */
import { installTasksRoute, settingsToken } from './tasks-route.js';
import { taskCenterDir, tasksFile } from './tasks-store.js';

export const name = 'bnntasks-ui';
export const inject = [];

let installed = false;

export function apply(ctx) {
  if (installed) return;
  installed = true;

  const logger = ctx?.logger ?? console;

  try {
    installTasksRoute(ctx, logger);
    logger.info?.('[bnntasks-ui] 任务中心面板已挂载 → ' + taskCenterDir());
  } catch (err) {
    installed = false;
    logger.warn?.('[bnntasks-ui] 挂载失败: ' + (err instanceof Error ? err.message : String(err)));
  }
}

export { taskCenterDir, tasksFile, settingsToken };
export default { name, inject, apply };
