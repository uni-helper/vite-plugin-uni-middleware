# 参与贡献

感谢你为本项目贡献时间。本文档说明项目结构、本地开发流程、测试和发布步骤。

## 前置条件

- [Node.js](https://nodejs.org/) 26（见仓库根目录 `.node-version`）。
- [pnpm](https://pnpm.io/) 12.31.0（见根 `package.json` 的 `packageManager` 字段，可用 [corepack](https://nodejs.org/api/corepack.html) 启用）。

## 仓库结构

```text
.
├── src/                  # 插件源码
│   ├── index.ts          # Vite 插件入口：选项解析、虚拟模块、HMR
│   ├── context.ts        # 扫描结果与 pages.json 组装成虚拟模块代码
│   ├── scan.ts           # 扫描 middlewareDir，推导中间件名
│   ├── uni-app-x.ts      # uni-app x 项目识别与默认目录
│   ├── types.ts          # 插件选项与中间件元数据类型
│   ├── constant.ts       # 虚拟模块 ID
│   └── runtime/          # 运行时
│       ├── index.ts      # createNavigationGuardPlugin、defineMiddleware
│       ├── guard.ts      # 拦截器与页面显示兜底的具体逻辑，不依赖虚拟模块
│       └── types.ts      # RouteLocation、Middleware 等公开类型
├── test/                 # vitest 用例
│   ├── guard.test.ts     # 运行时守卫，用手写的假 uni 运行时驱动
│   ├── runtime.test.ts   # createNavigationGuardPlugin 的参数校验与兜底注册
│   ├── scan.test.ts      # 中间件名推导、重名警告与合法 import 标识符
│   ├── context.test.ts   # 虚拟模块生成、裁剪、斜杠规范化、非数组校验、pages.json 解析失败
│   ├── index.test.ts     # HMR 与 build watch 路径监听
│   ├── uni-app-x.test.ts # uni-app x 默认目录、显式选项、文件过滤
│   ├── helpers/          # 测试共用辅助代码
│   │   └── fake-uni.ts   # 假的 uni 运行时与拦截器队列
│   └── fixtures/         # 扫描用的小目录，不会被 import
├── playground/           # 示例 uni-app 应用（workspace 成员，用于本地调试）
├── .github/workflows/    # CI 与发布工作流
├── client.d.ts           # virtual:uni-middleware 的类型声明
└── tsdown.config.ts      # tsdown 构建配置（ESM 和类型声明）
```

## 本地开发

以下命令均在仓库根目录执行：

```bash
# 安装依赖
pnpm install

# 代码检查与自动修复
pnpm lint
pnpm lint:fix

# 类型检查
pnpm typecheck

# 单元测试（只跑一次）
pnpm test

# 以 watch 模式构建插件（开发时保持运行）
pnpm dev

# 另开一个终端，启动 playground 的 H5 示例
pnpm dev:play:h5
# 或构建 playground H5，验证完整产物
pnpm build:play:h5
```

依赖版本统一在 `pnpm-workspace.yaml` 的 `catalog:` 中维护。单个 package 一律写 `"catalog:"`。不要在 `package.json` 中写死版本。

playground 通过 `workspace:*` 引用本插件。playground 使用 `@uni-helper/vite-plugin-uni-pages` 生成路由。修改 `src/` 后，请等待 watch 构建生成产物。playground 的 dev server 会热更新。也可以进入 playground 目录，使用它自己的脚本调试小程序端，例如 `pnpm -C playground run dev:mp-weixin`。

## 测试与检查

```bash
pnpm test                            # 全部用例
pnpm vitest run test/guard.test.ts   # 只跑一个文件
pnpm vitest run -t "redirect"        # 按用例名筛选
```

提交前请执行 `pnpm lint`、`pnpm typecheck`、`pnpm test` 和 `pnpm build`，并确认全部通过。

### 测试说明

`test/guard.test.ts` 使用自己写的假 `uni` 运行时。假运行时的行为照 `@dcloudio/uni-h5` 和 `@dcloudio/uni-mp-weixin` 中的 `queue` 实现：`invoke` 返回 `false` 时取消导航。`invoke` 返回其他值时，运行时继续使用原参数调用。测试断言真正发生的导航。测试不依赖 uni-app 运行时。

`test/fixtures` 中的文件只给扫描逻辑使用。测试不会 import 这些文件。

## 代码架构

1. `VitePluginUniMiddleware` 解析选项，并创建 `Context`。uni-app x 项目使用项目根目录的默认路径。
2. 虚拟模块被请求时，`Context` 扫描 `.js` 和 `.ts` 中间件，读取 pages.json，并拼出 `middlewares` 映射。
3. `main.ts` 把映射传给 `createNavigationGuardPlugin`。守卫给四个导航 API 添加拦截器。经典 uni-app 使用 `onShow` mixin 执行页面兜底。运行时同时提供 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 时，插件改用应用路由事件执行页面兜底。
4. 守卫按「全局 → 页面」执行中间件。第一个不放行的结果决定改道、取消或继续。

## 提交规范

1. Fork 仓库并创建分支。分支名使用 `feat/xxx`、`fix/xxx` 或 `docs/xxx` 风格。
2. 提交信息遵循 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)。例如 `feat: support async middleware` 或 `docs: add config table`。

## 发版

只有维护者可以发版。步骤如下：

1. 确认工作区干净。确认 `main` 与远程同步。
2. 在仓库根目录执行 `pnpm run release --release <版本号>`。例如 `pnpm run release --release 0.2.0`。
3. bumpp 执行四项操作。第一项是修改 `package.json` 中的 `version`。第二项是提交 `chore: release v<版本号>`。第三项是创建同名 tag。第四项是推送提交和 tag。命令会先要求确认。输入 `y` 后继续。
4. 推送 tag 后，`.github/workflows/release.yml` 自动运行。工作流先运行 `changelogithub` 发布 GitHub Release。然后工作流运行 `pnpm publish --access public --no-git-checks` 发布到 npm。
5. 在 Actions 页面确认 release workflow 成功。在 npm 页面确认新版本可见。

注意：

- `pnpm publish` 先运行 `prepublishOnly` 脚本。该脚本执行 `pnpm build`。请勿手工上传 `dist`。
- 不要在一个 tag 已推送后再次运行 `pnpm run release`。请先修复问题，再发布下一个版本。
- `release.yml` 使用 npm trusted publishing。仓库需要 `id-token: write` 权限。工作流已声明该权限。

## Pull Request 指南

- 一个 PR 只解决一个问题。保持改动聚焦。如果发现无关问题，请另开 PR。
- 用法变化时，请同步更新 README、`test/` 和 playground 示例。
- CI 在 Ubuntu、macOS 和 Windows 上运行 Node 22、24、26。CI 依次执行 build、lint、test、typecheck、playground typecheck（`vue-tsc --noEmit`）和 playground 的 H5、微信小程序构建。全部通过后再合并。
- 较大的改动建议先到 [Issues](https://github.com/uni-helper/vite-plugin-uni-middleware/issues) 讨论。
- 推送分支并打开 Pull Request。请在 PR 中说明改动动机。

如有使用问题，欢迎到 [Issues](https://github.com/uni-helper/vite-plugin-uni-middleware/issues) 提问。
