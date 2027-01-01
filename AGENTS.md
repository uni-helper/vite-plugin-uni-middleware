# vite-plugin-uni-middleware

本仓库是 Vite 插件。它在 Vite 驱动的 uni-app 中提供路由中间件。构建时，插件扫描 `middlewareDir` 并生成虚拟模块 `virtual:uni-middleware`。运行时，插件使用四个导航 API 的拦截器和页面显示兜底来执行中间件。插件支持 uni-app x 蒸汽模式、TypeScript 和 `.uvue` 页面。插件不支持 VDOM 模式和 UTS。仓库没有 `CLAUDE.md`。

## 项目

- **语言与模块**：TypeScript + ESM only（`"type": "module"`）。`tsconfig` 启用 `strict: true`。产物只有 ESM（`dist/index.mjs` 和 `index.d.mts`，runtime 产物相同）。发布内容包括 `dist` 和根级 `client.d.ts`。`client.d.ts` 通过 `exports["./client"]` 提供。CJS 使用方不能 `require` 本包。
- **构建**：使用 tsdown。入口为 `src/index.ts` 和 `src/runtime/index.ts`。产物中没有 `virtual:uni-middleware`。运行时不再 import 这个模块。使用方在 `main.ts` 中把中间件表传给 `createNavigationGuardPlugin`。
- **类型依赖**：类型产物中，`vue` 必须保持 external（`deps.neverBundle`）。如果内联 `vue` 的声明，`dist/runtime/index.d.mts` 会生成第二份 `App` 和 `ObjectPlugin`。使用方的 `app.use()` 无法接收这些类型。因此 `vue` 是 peer 依赖。
- **Node 与包管理器**：本地开发使用 Node 26（见 `.node-version`）。`package.json` 的 `engines` 允许 Node 22、24、26。包管理器是 pnpm 12.31.0（见 `package.json` 的 `packageManager`）。依赖版本集中在 `pnpm-workspace.yaml` 的 `catalog:` 中。`package.json` 一律写 `"catalog:"`。workspace 只有 `playground`。
- **依赖**：运行时依赖为 `tinyglobby`、`jsonc-parser` 和 `scule`。peer 依赖为 `vue >= 3.0.0` 和 `vite ^5.0.0`。开发使用 Vite 5、TypeScript 6 和 Vue 3.4。开发依赖和 playground 共用同一个 catalog。不要引入第二份 `vue`。两份 `runtime-core` 的 `App` 类型不兼容。
- **测试**：使用 Vitest 3。`pnpm test` 执行 `vitest run`。用例在 `test/` 中。仓库没有测试配置文件。测试直接 import `src/`。
- **CI 与发布**：CI 在 `.github/workflows/ci.yml` 中定义。矩阵为 Ubuntu、macOS、Windows 和 Node 22、24、26。CI 执行 build、lint、test、typecheck、playground typecheck（`vue-tsc --noEmit`），以及 playground 的 H5、微信小程序构建。本地发版使用 `pnpm run release --release <版本号>`。bumpp 负责修改版本、提交、创建 tag 和推送。`.github/workflows/release.yml` 处理 `v*` tag。它先运行 `changelogithub` 发布 GitHub Release，再运行 `pnpm publish` 发布到 npm。完整步骤见 `CONTRIBUTING.md` 的「发版」一节。
- **Lint**：使用 `@antfu/eslint-config`。命令为 `pnpm lint` 和 `pnpm lint:fix`。代码使用单引号和分号为空。`test/fixtures` 整个目录被忽略，因为其中有故意写坏的 JSON。

## 命令

```bash
pnpm install                  # 安装依赖
pnpm dev                      # tsdown watch 构建插件，playground 依赖 dist
pnpm build                    # 一次性构建到 dist/
pnpm test                     # vitest run，全部用例
pnpm vitest run test/guard.test.ts   # 只跑一个文件
pnpm lint                     # eslint 检查
pnpm lint:fix                 # eslint 自动修复
pnpm typecheck                # tsc --noEmit
pnpm dev:play:h5              # 运行 playground 的 dev:h5（需先 pnpm dev）
pnpm build:play:h5            # 构建 playground H5
pnpm build:play:mp-weixin     # 构建 playground 微信小程序
pnpm run release --release 0.2.0 # 维护者发版：bumpp 改版本、提交、创建 tag、推送
```

## 架构

| 模块 | 职责 |
| --- | --- |
| `src/index.ts` | 插件入口。解析选项并导出 `Options`、`UserOptions`。uni-app x 使用项目根目录默认值。注册虚拟模块。在 `configureServer` 中监听 `pages.json`（含 `add` 与 `change`）和 `middlewareDir` 并触发整页刷新。在 `load` 中调用 `addWatchFile` 支持构建监听模式。 |
| `src/context.ts` | 组装虚拟模块代码。重新扫描中间件并解析 pages.json。合并 `subPackages` 和 `subpackages`，规范化路由斜杠。只导入被引用的中间件，只输出非空中间件页面。路径与路由键使用 `JSON.stringify` 转义。`middleware` 不是数组时抛出 `TypeError`。未知中间件名抛出 `Error` 并列出候选名。pages.json 解析失败时直接抛错。 |
| `src/scan.ts` | 用 tinyglobby 扫描 `middlewareDir`。只扫描 `**/*.{js,ts}`。忽略 `.d.ts` 和 `.uts`。推导中间件名。重名时输出警告，并保留先扫描到的文件。 |
| `src/uni-app-x.ts` | 读取 `UNI_APP_X` 识别 uni-app x 项目。提供项目根目录布局的默认值。`programRoot` 优先读取 `UNI_INPUT_DIR`。 |
| `src/types.ts` | 定义 `Options`（`middlewareDir`、`pagesJsonPath`、`programRoot`）和 `Middleware` 元数据。 |
| `src/runtime/guard.ts` | 守卫实现。不 import 虚拟模块。负责拦截器注册、同步和异步中间件执行、页面显示兜底、防重入和防循环（含自重定向）。依赖注入 `GuardUni` 和 `GuardPage`。规范化前导斜杠，解析相对跳转路径与 `#hash`。合并 `action.options` 与调用方回调。页面地址支持 `$page.fullPath` 和 UniPage 的 `route` + `options`。uni-app x 使用 `onBeforeAppRoute` 和 `onAppRoute` 执行兜底，并按路由事件 ID 去重。 |
| `src/runtime/index.ts` | 把调用方传入的中间件表和真实 `uni`、`getCurrentPages` 注入 `createGuard`。同时检测到 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 时，使用应用路由事件做页面兜底，不调用 `app.mixin()`。否则使用 `app.mixin({ onShow })`。导出 `createNavigationGuardPlugin`、`defineMiddleware` 和 `./types` 中的公开类型。 |
| `src/runtime/types.ts` | 公开类型，包括 `RouteLocation`、`NavigateMethod`、`MiddlewareReturn`、`Middleware` 和 `MiddlewareMap`。 |
| `client.d.ts` | `virtual:uni-middleware` 的模块声明。类型从 `@uni-helper/vite-plugin-uni-middleware/runtime` 获取。 |
| `test/context.test.ts` | 虚拟模块代码生成：全局与页面中间件、分包合并与斜杠规范化、未引用裁剪、非数组校验、特殊字符转义、pages.json 解析失败。 |
| `test/guard.test.ts` | 手写假 uni 运行时驱动守卫。覆盖 UniPage `options`、路由事件斜杠规范化与空路径忽略、相对路径与 `#hash` 解析、并发放行标记、自重定向与多页循环阻止、回调合并、失效异步兜底和无效返回值。 |
| `test/index.test.ts` | HMR 与监听模式路径匹配：`pages.json` 与相对 `middlewareDir` 监听、`pages.json` `add` 重载、`load` 注册 `addWatchFile`、同前缀兄弟目录忽略。 |
| `test/runtime.test.ts` | `createNavigationGuardPlugin` 参数校验、双路由事件优先、仅存在 `onAppRoute` 时回退 `app.mixin`，以及两者都缺失时的报错。 |
| `test/uni-app-x.test.ts` | uni-app x 默认项目根目录布局、显式选项优先、`.uts` 与 `.d.ts` 不扫描。 |

关键行为：

- **拦截器优先**：插件在 `navigateTo`、`redirectTo`、`reLaunch` 和 `switchTab` 四个 API 上注册 `invoke`。同步中间件放行时，拦截器返回原参数，平台照常导航。同步结果不放行时，拦截器返回 `false` 取消导航。然后守卫自己跳转或不执行操作。异步中间件无法同步给出结论。守卫一律先返回 `false` 取消导航。等 Promise 结束后，守卫重新执行原调用或执行跳转。
- **页面显示兜底**：TabBar 点击、冷启动和 H5 直接修改地址不经过上面四个 API。页面显示后，守卫执行中间件。在此路径上，页面已经渲染，所以只能事后跳转。微信小程序点击 TabBar 不触发 `uni.switchTab`。经典 uni-app 使用 `app.mixin({ onShow })`。仅当运行时同时提供 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 时，插件改用应用路由事件做兜底，不调用 `app.mixin()`。否则若 `app.mixin` 也不存在，插件抛出 `TypeError`。
- **uni-app x**：只支持蒸汽模式、TypeScript 和 `.uvue`。不支持 VDOM 模式和 UTS。`UNI_APP_X=true` 时，默认 `middlewareDir='middleware'`、`pagesJsonPath='pages.json'`、`programRoot=UNI_INPUT_DIR || process.cwd()`。中间件只扫描 `.js` 和 `.ts`。插件不扫描 `.uts` 和 `.d.ts`。`uni.onBeforeAppRoute` 和 `uni.onAppRoute` 需要 HBuilderX 5.25 或更高版本。蒸汽模式和 `main.ts` 需要 HBuilderX 5.31 或更高版本。`getCurrentPages()` 返回 UniPage。查询串从 `options` 重建。应用路由事件使用 `event.query`。
- **防重入**：守卫自己发起的导航会再次进入拦截器。`bypass` 标志放行这些导航。`apply`、`replay` 和 `navigateBack` 都必须设置在 `bypass` 内。
- **不重复执行**：`allowedNavigations` 列表记录拦截器已放行但尚未显示的页面。列表支持多次导航同时等待页面显示。`onShow` 按 `route` 消费一个标记，然后跳过中间件。平台导航失败时，守卫按标记对象移除记录。移除方式是在 `args.fail` 外包裹回调。`switchTab` 切换到当前页时，不记录标记。否则下一次进入该页会漏检。uni-app x 的 `onAppRoute` 晚于 `onShow`。`onBeforeAppRoute` 按路由事件 ID 把放行标记移到 `allowedRouteEvents`。页面 `onShow` 中再次导航也不会丢失标记。`shownRoute` 记录最近显示的页面。同一页面再次 `onShow` 时跳过中间件，例如应用从后台切回。守卫从页面跳走时清空 `shownRoute`。异步兜底结果应用前，守卫检查栈顶仍是该页面。
- **防循环**：`onShow` 路径记录已经离开的页面。如果跳转目标等于当前页或回到列表中的页面，守卫停止跳转并调用 `reportError`。
- **失败策略**：中间件抛错或返回无效值时，守卫调用 `reportError`，然后继续执行下一个中间件。用户不会卡住。pages.json 解析失败时，构建期抛错。`middleware` 字段不是数组时，构建期抛出 `TypeError`。页面栈只有一页且中间件返回 `false` 时，守卫无法回退，只报错。
- **回调语义**：改道时，守卫保留 `action.options` 中的 `success`、`fail` 和 `complete` 回调，并附加调用方回调。两者都存在时，先执行 `options` 回调，再执行调用方回调。直接取消（`false`）时，三个回调都不触发。这是 uni-app 拦截器的行为。README 已写明。
- **中间件名推导（scan.ts）**：目录段逐段与文件名段比较。相同的段及其后的段会被丢弃。剩余目录段和文件名段拼成 PascalCase 的 `value` 和 camelCase 的 `name`。如果 `value` 不是合法 JS 标识符，改用 `middlewareImportN`。文件名为 `index` 时，使用父目录名。
- **根目录**：`programRoot` 同时用于扫描 `middlewareDir` 和读取 `pagesJsonPath`。默认值是 `process.cwd()`。uni-app x 优先使用 `UNI_INPUT_DIR`。两处必须使用同一个根目录，否则找不到 pages.json 或中间件。
- **虚拟模块**：`middlewares.global` 来自 pages.json 顶层的 `middleware` 字段。页面级中间件来自 `pages[].middleware`、`subPackages[].pages[].middleware` 和 `subpackages[].pages[].middleware`。插件合并两种分包写法并去除路由段首尾斜杠。子包页面的 key 是 `root` 加页面 `path` 拼出的完整路由。该路由与 `getCurrentPages()` 的 `route` 一致。数组顺序就是执行顺序。全局中间件排在最前面。虚拟模块只导入被引用的中间件，只输出非空中间件页面。路径和路由键使用 `JSON.stringify` 转义。插件在 `configureServer` 中监听 `pages.json`（含 `add` 与 `change`）和 `middlewareDir`，并在 `load` 中调用 `addWatchFile` 覆盖构建监听模式。
- **中间件表必须由 `main.ts` 传给 `createNavigationGuardPlugin(middlewares)`**：uni-app 小程序构建的 `manualChunks` 会把 `node_modules` 打包到 `common/vendor`，并把每个项目文件打包到单独的 chunk。如果运行时自己 import 虚拟模块，`common/vendor`、中间件 chunk 和 `common/vendor` 会形成循环。构建会报 `Circular chunk`。小程序上，`middleware/*.js` 还会在 `common/vendor` 定义导出之前调用 `defineMiddleware`，直接抛错。不要在 `src/runtime/index.ts` 中 import `virtual:uni-middleware`。
- **类型解析**：`client.d.ts` 使用包名 import runtime 类型。`tsconfig.json` 的 `paths` 把它指向 `src/runtime/index.ts`。仓库内 typecheck 不需要先构建 dist。

## 约定

- **代码风格**：使用 `@antfu/eslint-config`。单引号，分号为空，import 自动排序。修改后运行 `pnpm lint:fix`。
- **语言风格**：README、CONTRIBUTING 和本文件使用简体中文，并采用 ASD-STE100 风格：短句、主动语态和一致术语。源码注释使用英文短句，并遵循 ASD-STE100 风格。运行时错误和警告信息使用英文。
- **测试**：在行为边界断言「发生了哪些导航」。不要断言内部状态。假 `uni` 的拦截器语义必须与 `@dcloudio/uni-h5` 和 `uni-mp-weixin` 的 `queue` 一致。`invoke` 返回 `false` 时才取消导航。`test/fixtures` 只给扫描使用。
- **提交信息**：遵循 Conventional Commits（`feat:`、`fix:`、`docs:` 等），见 git log。
