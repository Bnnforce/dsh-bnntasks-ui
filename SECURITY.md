# 安全策略

> 最后更新：2026-12-06

## 威胁模型

这个插件在**本机**运行，通过 HTTP 端点提供面板。主要风险：

| # | 威胁 | 缓解 |
|---|---|---|
| 1 | 局域网内其他设备访问面板 | 只接受 loopback（`127.0.0.1`） |
| 2 | 本地恶意进程伪造请求 | 令牌校验，错则 403 |
| 3 | CSRF（浏览器被诱导发请求） | 同源判定 + 令牌 |
| 4 | 令牌泄露 | 落盘 0600，只有本用户可读 |
| 5 | 写坏 `tasks.json` | 每次保存前备份 `.bak-ui` |

## 安全设计

### 1. 只监听回环

```js
function isLoopback(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}
```

局域网其他设备无法访问。

### 2. 令牌校验

```js
const given = String(req.headers?.['x-bnntasks-token'] ?? '');
if (given !== token) return sendJson(res, 403, { ok: false });
```

令牌是随机 UUID，落盘在 `{DSH_HOME}/data/dsh-bnntasks-ui/state/token.txt`，权限 `0600`。

### 3. 同源判定

浏览器请求必须同源；非浏览器（curl/脚本）靠令牌把关。

### 4. 输入校验

```js
// 只接受这三个字段，其余丢弃
export function sanitizePatch(input) {
  const out = {};
  if (input.masterEnabled !== undefined) out.masterEnabled = input.masterEnabled === true;
  if (Array.isArray(input.disabledOwners)) out.disabledOwners = input.disabledOwners.filter(x => x === 'ext' || x === 'plugin');
  if (input.tasks && typeof input.tasks === 'object') { /* 只收 boolean */ }
  return out;
}
```

**不接受任意 JSON 注入**，只认白名单字段。

## 报告漏洞

**请勿公开提 Issue。** 发邮件到：bnnforce@users.noreply.github.com

我们会在 7 天内回复。

## 支持版本

| 版本 | 支持 |
|---|---|
| 1.x | ✅ 当前维护 |
