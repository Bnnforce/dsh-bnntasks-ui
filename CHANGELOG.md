# 变更记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

---

## [1.0.0] - 2026-12-05

### 新增 — 任务中心管理面板

**这是第一个版本。** 把 `tasks.json` 的三层开关做成可视化界面。

### 为什么独立成插件

任务中心**不属于任何一个插件**：

| 组成 | 来自 |
|---|---|
| 28 个 ext 任务 | 扩展包 `hooks/` |
| 9 个 plugin 任务 | 各插件源码 |
| 调度器 | 扩展包 `zz-central-scheduler.mjs` |
| 配置 | `{工作区}/Bot/任务中心/tasks.json` |

塞进任何业务插件都会重演同一个坑：**插件一关，面板跟着没了**。
（见 `Bot/文档/开发手册/插件开关规范.md` 第十节）

所以独立出来，**永远开着**，谁都不依赖。

### 功能

- **设置页新增「任务中心」一页**（`settings.section`，order 33）
- 三层开关可视化：
  - ① 总闸 `masterEnabled`
  - ② 来源闸 `disabledOwners`（ext / plugin）
  - ③ 单任务 `tasks[].enabled`（37 个）
- 只读信息：模式、tick、时区、任务清单（run 名 / owner / 间隔 / 备注）
- 改完**即时生效**（调度器 1 秒热读，不用重启引擎）

### HTTP 端点

| 路径 | 方法 | 说明 |
|---|---|---|
| `/bnntasks/handshake` | GET | 换口令 |
| `/bnntasks/config` | GET | 读配置 + 任务清单 |
| `/bnntasks/config` | POST | 写三层开关 |

安全：只接受 loopback；令牌落盘 `{DSH_HOME}/data/dsh-bnntasks-ui/state/token.txt`（0600）；令牌错 403。

### 实机验证

| 测试 | 结果 |
|---|---|
| 三层开关读写（写入 → 读回 → 还原） | ✅ 全部通过 |
| **真实执行效果**：关总闸 30 秒 | ✅ journal 0 条新增 |
| **真实执行效果**：恢复后 15 秒 | ✅ journal 8 条新增 |
| 错误令牌拒绝 | ✅ 403 |
| 按钮交互逻辑 | ✅ 7 项全查 |
| 客户端模块注册 | ✅ id 匹配 / slot 注册正常 |

### 踩过的坑（都修了）

**① 路由注册必须用 `webCtx.effect(() => register(...))`**

cordis 的 `effect(execute)` 会立即执行 execute 并把返回值当清理函数 ——
直接 `register` 再 `return off` 会被立刻调用，路由注册完就删了，表现为 **404**。

**② 必须传对象 `{ kind:'exact', path, handler }`**

位置参数写法 `register(path, handler)` 不生效。

**③ 同源判定不能「没 Origin 就拒」**

那会把 curl / 监控脚本全拒掉，报 `bad origin`。
**真正的防线是令牌**，Origin 只是浏览器侧 CSRF 辅助。

**④ client 的 `id` 必须精确等于包名**

复制粘贴后忘改，症状是：端点 200、挂载日志正常、**但设置页就是不出现**。
