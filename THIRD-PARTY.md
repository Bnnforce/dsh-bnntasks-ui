# 第三方声明

> 最后更新：2026-12-06

## 运行时依赖

本插件**不包含任何第三方运行时代码**。

它只使用：

| 来源 | 用途 | 许可 |
|---|---|---|
| Node.js 内置模块 | `node:fs` / `node:path` / `node:crypto` / `node:os` | Node.js License (MIT) |
| 浏览器内置 | `window.__ModuleLoader__` / `fetch` | 浏览器自带 |
| 宿主提供 | React（从模块表 require） | MIT |

## 开发依赖

**无。** 没有 build 步骤，没有 devDependencies。

## 宿主依赖

| 组件 | 许可 | 说明 |
|---|---|---|
| DeepSeek Harness | MIT | 宿主框架 |
| `@zaofan/dsh-qqbot` | **AFL-3.0** | QQ 通道（**间接依赖**，本插件不直接调用） |

> ⚠️ `@zaofan/dsh-qqbot` 采用 **AFL-3.0**（Academic Free License 3.0）。
> 它要求：如果你修改了它的代码并分发，必须公开修改。
> **本插件不修改它，只是运行在同一个环境里**，没有衍生关系。

## 参考的规范和实现

| 来源 | 用途 | 许可 |
|---|---|---|
| SillyTavern Character Card V2 | 设置面板字段设计参考 | MIT |
| `dsh-bnnbotbox` 的 settings-route | 端点注册方式参考 | MIT |

**参考不等于复制。** 本插件代码是独立写的。

## 字体 / 图片 / 音频

**无。** 本插件不含任何媒体资源。

## 商标

- "DeepSeek" / "DeepSeek Harness" 是深度求索的商标
- "QQ" 是腾讯的商标
- 本插件与上述公司无隶属关系
