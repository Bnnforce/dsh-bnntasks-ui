# 贡献指南

## 开发环境

```bash
git clone https://github.com/Bnnforce/dsh-bnntasks-ui.git
cd dsh-bnntasks-ui
# 无构建步骤，改完直接生效
```

## 目录结构

```
dsh-bnntasks-ui/
├── lib/
│   ├── index.js          ← 入口（apply）
│   ├── tasks-store.js    ← tasks.json 读写
│   └── tasks-route.js    ← HTTP 端点
├── client/
│   └── settings.js       ← 设置页 UI
└── cordis.patch.yml      ← loader 注册
```

## 改代码前

1. 读 [README.md](README.md)
2. 读宿主规范：`/sdcard/DSH/Bot/文档/开发手册/`
3. 确认改动落在正确的位置（参考《功能落地决策树》）

## 提交前自检

```bash
node --check lib/*.js
node --check client/*.js
```

## 提交规范

```
feat(范围): 一句话说清改了什么

- 具体改动 1
- 具体改动 2

为什么这样改（如果是修 bug，写清根因）
```

## 代码风格

| 规则 | 说明 |
|---|---|
| 中文注释 | 解释「为什么」，不是「是什么」 |
| 不用 TypeScript | 这个包是纯 ESM JS |
| 异常不抛 | UI 层失败要让页面能显示错误 |
| 令牌必须落盘 | 不能只放内存 |

## 提 PR

1. Fork
2. 建分支 `fix/xxx` 或 `feat/xxx`
3. 改完跑自检
4. 提 PR 说明改了什么、为什么
