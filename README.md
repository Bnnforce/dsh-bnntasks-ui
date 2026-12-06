# dsh-bnntasks-ui

![version](https://img.shields.io/badge/version-1.0.0-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![platform](https://img.shields.io/badge/platform-web-lightgrey)


> **任务中心的可视化管理面板。** 独立插件，不受任何业务开关影响。

## 为什么独立

任务中心**不属于任何一个插件**：

| 组成 | 来自 |
|---|---|
| 28 个 ext 任务 | 扩展包 `hooks/` |
| 9 个 plugin 任务 | 各插件源码 |
| 调度器 | 扩展包 `zz-central-scheduler.mjs` |
| 配置 | `{工作区}/Bot/任务中心/tasks.json` |

塞进任何业务插件都会重演同一个坑：**插件一关，面板跟着没了**
（见 `Bot/文档/开发手册/插件开关规范.md` 第十节）。

所以独立出来，**永远开着**，谁都不依赖。

## 它管什么

`tasks.json` 的三层开关：

```json
{
  "masterEnabled": true,          // ① 总闸：false = 全部停摆
  "disabledOwners": ["ext"],      // ② 来源闸：按 owner 停
  "tasks": [{ "enabled": true }]  // ③ 单任务
}
```

改完**立刻生效**（调度器 1 秒热读，不用重启引擎）。

## 它不做什么

- 不跑任务（调度器在扩展包）
- 不注册执行器
- 不写 journal

## 端点

| 路径 | 方法 | 说明 |
|---|---|---|
| `/bnntasks/handshake` | GET | 换口令 |
| `/bnntasks/config` | GET | 读配置 + 任务清单 |
| `/bnntasks/config` | POST | 写三层开关 |

安全：只接受 loopback + 同源页面；令牌落盘 `{DSH_HOME}/data/dsh-bnntasks-ui/state/token.txt`（0600）；令牌错返回 403。

## 路径解析

```
DSH_TASK_CENTER       ← 最高优先（测试隔离）
BNN_WORKSPACE_ROOT    ← {ws}/Bot/任务中心
QQBOT_DATA_ROOT       ← {数据根}/../任务中心
候选列表              ← /sdcard/DSH/Bot/任务中心 等
```

**绝不写 `~` 字面量** —— YAML 里 `~` 是 null，会推导出 `{ws}/~/任务中心`
这种错误路径，读到装机铺底的 shadow 配置，任务中心静默降级成 3 个任务。
（2026-12-05 真实事故）

## 安装

```bash
ln -s ~/.dsh/plugins/dsh-bnntasks-ui ~/.dsh/profiles/web/node_modules/dsh-bnntasks-ui
cd ~/.dsh/profiles/web
# 加进 dependencies + dsh.profile.bundles
```

然后在 `cordis.patch.yml` 加：

```yaml
- insert:
    - id: bnntasks-ui
      name: dsh-bnntasks-ui
      config: {}
```

## 验证

重启 DSH 后，设置页应出现「任务中心」。

端点自检：

```bash
curl -s -o /dev/null -w '%{http_code}\n' \
  -H 'sec-fetch-site: same-origin' \
  http://127.0.0.1:4145/bnntasks/handshake
# 200 = 正常；404 = 插件没加载（检查 bundles 和 cordis.patch.yml）
```

## 许可

**MIT** —— 随便用、随便改、随便发，保留版权声明即可。

详见 [LICENSE](LICENSE)。

## 相关仓库

| 仓库 | 作用 |
|---|---|
| [BnnBot-Suite](https://github.com/Bnnforce/BnnBot-Suite) | 套组部署总入口 |
| [dsh-bnnbotbox](https://github.com/Bnnforce/dsh-bnnbotbox) | 人格 + 记忆插件 |
| [dsh-bnntasks-ui](https://github.com/Bnnforce/dsh-bnntasks-ui) | **本仓库** |
| [dsh-qqbot-bnn-custom](https://github.com/Bnnforce/dsh-qqbot-bnn-custom) | 群聊玩法扩展包 |
| [dsh-bnnrealme](https://github.com/Bnnforce/dsh-bnnrealme) | 自治调度器 |

## 问题反馈

<https://github.com/Bnnforce/dsh-bnntasks-ui/issues>

