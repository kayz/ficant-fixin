# Fixin Classic

Fixin Classic 是面向固定收益研究的浅色 WebApp，也是 Ficant 平台的外部验收应用。它只负责用户界面和产品工作流，运行时依赖 Ficant 提供身份、领域计算、快照、研究图、任务、Artifact 和血缘能力。

## 项目边界

- 本仓库只包含一个 Classic WebApp，不包含 DM 前端。
- 本仓库不提供独立后台、数据库、对象存储或固收计算内核。
- 浏览器只接受 Ficant Platform Shell 通过 `ficant.app.launch.v1` 消息交付的短期启动凭据；凭据只保存在内存中，不进入 URL、`localStorage`、日志或静态构建产物。
- 业务接口以 Ficant 版本化 Protobuf/gRPC-Web 契约为权威。当前首轮完成应用边界清理；业务 RPC 迁移将在 Ficant 发布可独立消费的 TypeScript 契约包后继续。

## 本地开发

要求 Node.js 22.17.0 和 pnpm 10.12.4。

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm dev
```

直接访问开发服务器时，页面会等待 Platform Shell 的短期授权。浏览器测试会模拟精确来源的启动消息，不使用开发后门或持久凭据。

## 运行配置

| 变量 | 用途 |
|---|---|
| `VITE_FICANT_API_BASE` | Ficant gRPC-Web 服务地址 |
| `VITE_FICANT_SHELL_ORIGIN` | 允许交付启动凭据的 Platform Shell 精确 origin |

生产构建必须同时提供这两个值，并通过 Ficant App Registry 配置 `app_id=fixin-classic`、精确入口和最小 capability 集合。

## 当前状态

本次重建只建立最小开源基线：保留 Classic 产品界面，移除 DM、旧 Fixin 后台、JWT/localStorage 登录、运行时 mock 和历史治理目录。尚未完成的业务 RPC 不得被描述为可用平台能力。

## 许可证

[MIT](LICENSE)
