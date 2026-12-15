# zongren-web · 宗人运营工作台前端

> **星垣 · 天市经营域（`tianshi`）**
> 宗人（`zongren`）C 端客户身份、接入应用与多设备会话运营管理微前端应用。

## 核心能力

- **C 端客户目录（`/customers`）**：多维检索客户（公开 UID、邮箱、昵称、注册应用如 `Smart Reader`、学术邮箱认证标记、账号状态），查看 360 客户详情、已绑定登录方式与在线设备，支持账号封禁/恢复。
- **接入应用管理（`/client-apps`）**：注册与管理租户名下的 C 端客户端应用（如 `smart-reader-desktop`）、PKCE 回调白名单、注册开关与默认设备上限。
- **多设备会话监控（`/sessions`）**：实时查看 C 端活跃设备（macOS / Windows / Linux / Web）并支持单设备强制下线。
- **微前端与天枢多语言融合**：基于 React 19 + TypeScript + Ant Design + `@stellar-enclosure/stellar-enclosure-web-shared`，支持星垣 Portal（Wujie）宿主嵌入与独立运行，接入天枢（`tianshu`）语言切换桥接与页面多语种语言包能力（`zh-CN` / `en-US`）。

## 本地开发与验证

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```
