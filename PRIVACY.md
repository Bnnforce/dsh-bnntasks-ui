# 隐私声明

> 最后更新：2026-12-06

## 这个插件不收集什么

- ❌ 不上传任何数据到外部服务器
- ❌ 不收集用户 QQ 号、昵称、头像
- ❌ 不收集聊天内容
- ❌ 不收集设备信息
- ❌ 不包含任何统计/埋点

## 它读什么

| 文件 | 用途 | 是否离开本机 |
|---|---|---|
| `{工作区}/Bot/任务中心/tasks.json` | 读取任务清单显示到面板 | ❌ 否 |
| `{DSH_HOME}/data/dsh-bnntasks-ui/state/token.txt` | 面板访问令牌 | ❌ 否 |

**所有数据都在本机，不经过网络。**

## 它写什么

| 文件 | 用途 |
|---|---|
| `tasks.json` | 保存面板上改的三层开关 |
| `tasks.json.bak-ui` | 每次保存前自动备份 |
| `state/token.txt` | 面板令牌（权限 0600） |

## 网络行为

**本插件不发起任何外部网络请求。**

唯一的 HTTP 通信是本机回环（`127.0.0.1`）：

```
浏览器 ← → 127.0.0.1:4145 /bnntasks/*
           （同一台设备，不出机器）
```

## 数据删除

全部数据都在本机，删除方式：

```bash
rm -rf ~/.dsh/data/dsh-bnntasks-ui      # 令牌
rm -f  ~/.dsh/plugins/dsh-bnntasks-ui   # 插件本体
```

`tasks.json` 是你自己的任务配置，不删也没影响。

## 第三方服务

**无。** 这个插件不依赖任何第三方服务。

## 联系

发现问题请提 Issue：<https://github.com/Bnnforce/dsh-bnntasks-ui/issues>
