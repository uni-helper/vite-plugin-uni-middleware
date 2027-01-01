<a href="https://github.com/uni-helper/vite-plugin-uni-middleware"><img src="https://cdn.jsdelivr.net/gh/uni-helper/vite-plugin-uni-middleware@main/banner.svg" alt="banner" width="100%"/></a>

# @uni-helper/vite-plugin-uni-middleware

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/uni-helper/vite-plugin-uni-middleware@main/logo.svg" alt="logo" width="256" height="256"/>
</p>
<p align="center">
  <a href="https://github.com/uni-helper/vite-plugin-uni-middleware/blob/main/LICENSE"><img src="https://img.shields.io/github/license/uni-helper/vite-plugin-uni-middleware?style=for-the-badge&labelColor=005947&color=eee" alt="License"></a>
  <a href="https://github.com/uni-helper/vite-plugin-uni-middleware/stargazers"><img src="https://img.shields.io/github/stars/uni-helper/vite-plugin-uni-middleware?style=for-the-badge&labelColor=005947&color=eee" alt="Stars"></a>
  <a href="https://npmx.dev/package/@uni-helper/vite-plugin-uni-middleware"><img src="https://img.shields.io/npm/v/@uni-helper/vite-plugin-uni-middleware?style=for-the-badge&labelColor=005947&color=eee" alt="NPM Version"></a>
  <a href="https://npmx.dev/package/@uni-helper/vite-plugin-uni-middleware"><img src="https://img.shields.io/npm/dm/@uni-helper/vite-plugin-uni-middleware?style=for-the-badge&labelColor=005947&color=eee" alt="NPM Downloads"></a>
</p>
<p align="center">
  <a href="https://github.com/KeJun"><img src="https://img.shields.io/badge/Author-KeJun-blue?style=for-the-badge" alt="Author"></a>
  <a href="https://github.com/ModyQyW"><img src="https://img.shields.io/badge/Maintainer-ModyQyW-blue?style=for-the-badge" alt="Maintainer"></a>
</p>

这是一个 Vite 插件。它在 Vite 驱动的 uni-app 中提供路由中间件。中间件放在 `src/middleware` 目录。构建时，插件扫描中间件并生成虚拟模块。运行时，插件在跳转前执行中间件。全局和页面都可以挂中间件。中间件的返回值决定放行、取消或改道。

插件支持 uni-app x 蒸汽模式、TypeScript 和 `.uvue` 页面。插件不支持 uni-app x VDOM 模式和 UTS。详见 [uni-app-x](#uni-app-x)。

不想看文档？直接问 AI 🤖 <a href="https://deepwiki.com/uni-helper/vite-plugin-uni-middleware"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>

> **请考虑持续[赞助](https://github.com/ModyQyW/sponsors)以维持该项目的持续健康发展，非常感谢！🙏**

## 安装

```bash
pnpm i -D @uni-helper/vite-plugin-uni-middleware
```

## 快速开始

在 `vite.config.ts` 中注册插件：

```ts
// vite.config.ts
import Uni from '@dcloudio/vite-plugin-uni'
import UniMiddleware from '@uni-helper/vite-plugin-uni-middleware'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    Uni(),
    UniMiddleware()
  ],
})
```

写一个中间件：

```ts
// src/middleware/auth.ts
import { defineMiddleware } from '@uni-helper/vite-plugin-uni-middleware/runtime'
import { useStore } from '../store'

export default defineMiddleware((to) => {
  const store = useStore()
  if (!store.isLogin) {
    return '/pages/login/index'
  }
})
```

在 `pages.json` 中为页面挂中间件：

```jsonc
// src/pages.json
{
  "pages": [
    { "path": "pages/index/index" },
    { "path": "pages/vip/index", "middleware": ["auth"] }
  ]
}
```

在 `main.ts` 中注册守卫。把虚拟模块导出的中间件表传给守卫：

```ts
// src/main.ts
import { createNavigationGuardPlugin } from '@uni-helper/vite-plugin-uni-middleware/runtime'
import { middlewares } from 'virtual:uni-middleware'
import { createSSRApp } from 'vue'
import App from './App.vue'

export function createApp() {
  const app = createSSRApp(App)
  app.use(createNavigationGuardPlugin(middlewares))
  return { app }
}
```

## uni-app-x

插件支持以下 uni-app x 能力：

- 蒸汽模式（vapor）。
- TypeScript 和 JavaScript 中间件。
- `.uvue` 页面。

插件不支持 VDOM 模式。插件不扫描 UTS 文件。插件不加载 `.uts` 中间件。

### 项目结构

uni-app x 只使用项目根目录结构。`UNI_APP_X=true` 时，插件识别 uni-app x 项目，并自动使用以下默认值：

| 选项 | uni-app | uni-app x |
| --- | --- | --- |
| `middlewareDir` | `"src/middleware"` | `"middleware"` |
| `pagesJsonPath` | `"src/pages.json"` | `"pages.json"` |
| `programRoot` | `process.cwd()` | `UNI_INPUT_DIR` 或 `process.cwd()` |

显式选项优先于默认值。如果默认路径不适用，请显式传入选项。

### 入口文件

`main.ts` 的写法与快速开始相同。uni-app x 的 App 组件是 `App.uvue`：

```ts
// main.ts
import { createNavigationGuardPlugin } from '@uni-helper/vite-plugin-uni-middleware/runtime'
import { middlewares } from 'virtual:uni-middleware'
import { createSSRApp } from 'vue'
import App from './App.uvue'

export function createApp() {
  const app = createSSRApp(App)
  app.use(createNavigationGuardPlugin(middlewares))
  return { app }
}
```

### 中间件和页面

中间件文件可以是 `.ts` 或 `.js` 文件。例如：

```ts
// middleware/auth.ts
import { defineMiddleware } from '@uni-helper/vite-plugin-uni-middleware/runtime'

export default defineMiddleware((to) => {
  if (!isLogin()) {
    return '/pages/login/index'
  }
})
```

页面级中间件放在 `.uvue` 页面的 `definePage` 中。此功能需要 `vite-plugin-uni-pages`：

```vue
<!-- pages/vip/index.uvue -->
<script setup lang="ts">
definePage({
  middleware: ['auth', 'vip'],
})
</script>
```

### 运行时说明

uni-app x 蒸汽模式不支持 `app.mixin()`。插件检测 `uni.onAppRoute` 和 `uni.onBeforeAppRoute`。如果运行时提供这两个 API，插件使用应用路由事件执行页面显示后的兜底检查。插件不调用 `app.mixin()`。

这两个 API 从 HBuilderX 5.25 开始提供。蒸汽模式和 `main.ts` 从 HBuilderX 5.31 开始支持。请使用 HBuilderX 5.31 或更高版本。

如果页面栈来自 uni-app x 的 `UniPage`，插件使用 `route` 和 `options` 构造完整地址。`to.url` 和 `from.url` 包含查询串。

## 拦截方式

守卫有两个入口。两个入口覆盖 uni-app 和 uni-app x 中的所有页面进入方式。

**导航 API 拦截器优先。** 调用 `uni.navigateTo`、`uni.redirectTo`、`uni.reLaunch` 或 `uni.switchTab` 时，守卫先执行中间件。被拦下的导航不会发生。页面不会渲染，页面栈也不会增加。中间件是同步函数时，平台按原参数执行放行的导航。中间件返回 Promise 时，守卫先取消这次导航。Promise 结束后，守卫再发起导航。

**页面显示兜底。** 有三类入口不经过这四个 API。第一类是 TabBar 点击。微信小程序点击 TabBar 时使用原生逻辑，不触发 `uni.switchTab`。第二类是小程序冷启动。第三类是 H5 直接修改地址栏。页面显示后，守卫执行中间件。如果中间件要求改道，守卫再跳转。在此路径上，页面已经渲染，所以用户会看到一次短暂闪现。经典 uni-app 使用 `onShow` mixin 执行兜底检查。uni-app x 蒸汽模式不支持 mixin。插件改用 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 执行同样的检查。

```mermaid
flowchart TD
  A["uni.navigateTo / redirectTo / reLaunch / switchTab"] --> B["拦截器执行中间件"]
  B -->|放行| C["平台按原参数导航"]
  B -->|返回跳转地址| D["守卫发起跳转"]
  B -->|返回 false| E["取消，留在原页面"]
  F["TabBar 点击 / 冷启动 / 直接改地址"] --> G["页面 onShow / 应用路由事件"]
  G --> H["兜底执行中间件"]
  H -->|放行| I["页面保持显示"]
  H -->|返回跳转地址| D
  H -->|返回 false| J["回退一页"]
```

两条路径不会重复执行同一组中间件。拦截器放行的页面显示时，守卫直接跳过。同一页面再次显示时，例如应用从后台回到前台，中间件只执行一次。

如果页面重定向到自身或形成循环，守卫会阻止跳转。守卫记录已经离开的页面。如果目标路由等于当前路由或出现在列表中，守卫停止跳转并报错。

## 中间件返回值

| 返回值 | 行为 |
| --- | --- |
| `undefined` / `true` | 放行本次导航。 |
| `false` | 取消本次导航。页面已经显示时，回退一页。页面栈只有一页时，守卫只报错。 |
| `string` | 把字符串当作目标地址，使用 `uni.redirectTo` 跳转。 |
| `{ url, method?, options? }` | 指定跳转 API。`method` 的默认值是 `redirectTo`。可选值为 `navigateTo`、`redirectTo`、`reLaunch` 和 `switchTab`。 |

多个中间件按「全局 → 页面」的顺序执行。遇到第一个不放行的结果时，守卫停止执行后续中间件。如果中间件抛出异常或返回无效值，守卫把错误打印到控制台，然后继续执行下一个中间件。用户不会卡在当前页面。

中间件可以返回 Promise。守卫等待 Promise 结束后再决定：

```ts
export default defineMiddleware(async (to) => {
  if (!(await checkToken())) {
    return { url: '/pages/login/index', method: 'reLaunch' }
  }
})
```

`to` 和 `from` 是页面地址，不是页面实例：

```ts
interface RouteLocation {
  /** 页面路径。不带前导斜杠，例如 pages/login/index */
  route: string
  /** 完整地址。带前导斜杠和查询串，例如 /pages/login/index?from=home */
  url: string
}
```

如果兜底路径无法读取查询串，`url` 只有 `/${route}`。uni-app x 从 UniPage 的 `options` 和路由事件的 `query` 恢复查询串。

## 已知问题

- TabBar 点击、冷启动和 H5 直接修改地址栏时，页面先显示，守卫后检查。受保护的页面会短暂渲染。如果需要完全避免闪现，请把受保护页面放在普通页面中，不要放在 TabBar 中。
- 被拦下的导航不触发 `success` 和 `fail` 回调。这是 uni-app 拦截器的行为。中间件返回跳转地址时，守卫保留 `options` 中的回调并附加调用方回调。两者都传入时，先执行 `options` 回调，再执行调用方回调。
- 守卫在客户端运行，只能控制界面。接口权限必须在服务端校验。
- playground 构建已验证 H5 和微信小程序。App 平台尚未验证。uni-app x 蒸汽模式按官方运行时 API 实现。当前仓库没有 uni-app x 构建验证。

## 配置

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `middlewareDir` | `string` | `"src/middleware"`（uni-app x 为 `"middleware"`） | 中间件目录 |
| `pagesJsonPath` | `string` | `"src/pages.json"`（uni-app x 为 `"pages.json"`） | pages.json 的路径 |
| `programRoot` | `string` | `process.cwd()`（uni-app x 优先 `UNI_INPUT_DIR`） | 上面两个相对路径的根目录 |

## API 参考

### `defineMiddleware`

```ts
function defineMiddleware(middleware: Middleware): Middleware
```

返回传入的函数。此函数只提供类型提示。

### `createNavigationGuardPlugin`

```ts
function createNavigationGuardPlugin(middlewares: MiddlewareMap): ObjectPlugin
```

创建 Vue 插件。在 `main.ts` 中使用 `app.use()` 注册插件。`middlewares` 是虚拟模块 `virtual:uni-middleware` 导出的映射。注册执行两项操作。第一项是给四个导航 API 添加拦截器。第二项是安装页面显示后的兜底检查。经典 uni-app 使用 `app.mixin()` 混入 `onShow`。当运行时同时提供 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 时，插件改用应用路由事件，不调用 `app.mixin()`。

中间件表必须由调用方传入。运行时不导入虚拟模块。虚拟模块导入中间件文件。中间件文件通常也导入运行时，例如 `defineMiddleware` 或自己的 store。uni-app 会把这两部分分到互相 `require` 的 chunk 中。构建会报 `Circular chunk`。小程序产物中的 `middleware/*.js` 还会在 `common/vendor.js` 定义导出前调用它。

### 类型

```ts
type Middleware = (to: RouteLocation, from?: RouteLocation) => MiddlewareReturn | Promise<MiddlewareReturn>

interface MiddlewareMap {
  global?: Middleware[]
  [route: string]: Middleware[] | undefined
}

type MiddlewareReturn =
  | void
  | boolean
  | string
  | {
    url: string
    method?: 'navigateTo' | 'redirectTo' | 'reLaunch' | 'switchTab'
    options?: Record<string, unknown>
  }
```

主入口还导出 `Options` 和 `UserOptions` 类型，供插件配置封装使用。

### 虚拟模块

插件在构建时生成 `virtual:uni-middleware`。虚拟模块导出 `middlewares` 映射。在 `main.ts` 中把映射传给 `createNavigationGuardPlugin`。如果需要类型提示，请在 `env.d.ts` 中添加一行：

```ts
/// <reference types="@uni-helper/vite-plugin-uni-middleware/client" />
```

## 页面配置

默认直接写 `pages.json`：

- 顶层 `middleware` 是全局中间件。每个页面都执行它。
- `pages[].middleware` 只作用于该页面。
- `subPackages[].pages[].middleware` 只作用于该子包页面。插件用子包的 `root` 加页面 `path` 拼出完整路由。该路由与 `getCurrentPages()` 返回的 `route` 相同。插件用完整路由作为虚拟模块的 key。
- 插件同时读取并合并 `subPackages` 和 `subpackages`。
- 插件去除主包和子包路由段的首尾斜杠。
- 如果 `middleware` 字段不是数组，构建抛出 `TypeError` 并指出引用位置。
- 全局中间件先执行，页面中间件后执行。同一层按 `middleware` 数组的顺序执行。同一个名字写两遍时，守卫只执行一次。
- 在 `src/middleware` 中找不到名字时，构建失败。终端输出列出已扫描到的名字。

```jsonc
// src/pages.json
{
  "middleware": ["global"],
  "pages": [
    { "path": "pages/index/index" },
    { "path": "pages/vip/index", "middleware": ["auth", "vip"] }
  ],
  "subPackages": [
    {
      "root": "pkg",
      "pages": [
        { "path": "pages/order/index", "middleware": ["auth"] }
      ]
    }
  ]
}
```

上例中子包页面的完整路由是 `pkg/pages/order/index`。

### 中间件名

中间件名不是文件名本身。插件按文件路径推导中间件名。规则如下：

1. 取文件名，并去掉扩展名。
2. 如果文件名是 `index`，使用所在目录名。
3. 从外到内，把目录段拼到文件名前面。遇到与文件名第一段相同的目录段时停止。
4. 把结果转换为 PascalCase，再转换为 camelCase。

`pages.json` 中写的名字是第 4 步的结果。

| 文件 | 中间件名 |
| --- | --- |
| `auth.ts` | `auth` |
| `vip/index.ts` | `vip` |
| `user/profile.ts` | `userProfile` |
| `user/user-list.ts` | `userList` |
| `blog/posts/index.ts` | `blogPosts` |

`user/user-list.ts` 的目录段和文件名第一段都是 `user`。重复部分会被去掉，结果为 `userList`。目录名和文件名按大小写、`-` 和 `_` 切分。`user-list` 与 `userList` 等价。

插件统一转换为 camelCase，以便嵌套目录使用扁平键。例如，`vip/auth.ts` 对应 `vipAuth`。写入 `pages.json` 时，不需要关心分隔符是 `/`、`-` 还是 `.`。

如果名字写错，构建失败。失败信息指出引用页面和所有可用名字：

```text
找不到中间件 "hi-guard"，引用位置为 页面 pages/hi，已扫描到的中间件包括 auth、global、userProfile、userList、vip
```

### 配合 vite-plugin-uni-pages

`vite-plugin-uni-pages` 扫描页面并生成 `pages.json`。本插件读取生成后的文件，所以请同时使用两个插件。请把 `UniPages()` 写在 `UniMiddleware()` 前面。这样本插件读取 `pages.json` 时，文件已经生成：

```ts
// vite.config.ts
import Uni from '@dcloudio/vite-plugin-uni'
import UniMiddleware from '@uni-helper/vite-plugin-uni-middleware'
import UniPages from '@uni-helper/vite-plugin-uni-pages'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    UniPages(),
    Uni(),
    UniMiddleware()
  ],
})
```

uni-app x 项目使用相同配置。`vite-plugin-uni-pages` 在项目根目录生成 `pages.json`，并支持 `.uvue` 页面中的 `definePage`。本插件在 uni-app x 项目中自动读取根目录的 `pages.json`。

全局中间件写在 `pages.config.ts`：

```ts
// pages.config.ts
import { defineUniPages } from '@uni-helper/vite-plugin-uni-pages'

export default defineUniPages({
  middleware: ['global'],
})
```

页面级中间件写在页面文件的 `definePage` 中：

```vue
<!-- src/pages/vip/index.vue -->
<script setup lang="ts">
definePage({
  middleware: ['auth', 'vip'],
})
</script>
```

uni-pages 0.4 起移除 `<route>` 自定义块。写在该块中的字段不会进入 `pages.json`。页面级配置只能写在 `definePage` 中。`middleware` 没有专门的类型声明。`PageItem` 带有字符串索引签名。名字写错时，编辑器不会提示。构建期才会报错。

`definePage` 是全局宏。编辑器需要 uni-pages 的类型声明才能识别它：

```ts
// src/env.d.ts
/// <reference types="@uni-helper/vite-plugin-uni-pages/client" />
```

## 工作方式

- 构建期
  1. 插件扫描 `middlewareDir` 中的 `.js` 和 `.ts` 文件。插件按文件路径推导中间件名。规则见[中间件名](#中间件名)。插件不扫描 `.uts` 和 `.d.ts` 文件。
  2. 插件读取 `pages.json`。插件把顶层 `middleware`、`pages[].middleware` 和 `subPackages[].pages[].middleware` 中的名字替换为扫描到的函数。对于子包页面，插件先用 `root` 和页面 `path` 拼出完整路由。如果名字不存在，构建失败。
  3. 插件生成虚拟模块 `virtual:uni-middleware`。插件只导入被引用的中间件，只输出配置了中间件的页面。开发服务器模式和构建监听模式（`build --watch`）都会监听 `pages.json` 和 `middlewareDir`。
- 运行期
  1. `main.ts` 导入虚拟模块。`main.ts` 把中间件表传给 `createNavigationGuardPlugin(middlewares)`。然后 `main.ts` 使用 `app.use()` 注册插件。经典 uni-app 使用 `onShow` mixin 执行页面兜底。uni-app x 使用 `uni.onBeforeAppRoute` 和 `uni.onAppRoute` 执行页面兜底。
  2. 导航时，守卫按「全局 → 页面」的顺序执行中间件。第一个不放行的结果决定后续处理。如果中间件放行，导航按原参数继续。如果中间件返回跳转地址，守卫改道。如果中间件返回 `false`，守卫取消导航或回退。

中间件表通过 `main.ts` 传递。uni-app 小程序构建把 `node_modules` 中的代码打包到 `common/vendor`，并把每个项目文件打包到单独的 chunk。如果运行时自己导入虚拟模块，`common/vendor` 和中间件 chunk 会互相 `require`。

如果 pages.json 中的中间件名不存在，构建失败。失败信息列出可用名字。如果两个文件推导出同一个名字，先扫描到的文件生效。构建期会给出警告。

## 从 0.0.x 升级到 0.1

0.1 起，`createNavigationGuardPlugin` 必须接收中间件表。零参数调用会抛错：

```diff
// src/main.ts
+import { middlewares } from 'virtual:uni-middleware'
 import { createNavigationGuardPlugin } from '@uni-helper/vite-plugin-uni-middleware/runtime'
 import { createSSRApp } from 'vue'
 import App from './App.vue'

 export function createApp() {
   const app = createSSRApp(App)
-  app.use(createNavigationGuardPlugin())
+  app.use(createNavigationGuardPlugin(middlewares))
   return { app }
 }
```

零参数写法让运行时自己导入虚拟模块。运行时会和中间件文件形成循环依赖。小程序构建会报 `Circular chunk`。产物中的 `middleware/*.js` 还会在 `common/vendor.js` 定义导出之前调用它。

## 关联项目

- [uni-helper/vite-plugin-uni-pages](https://github.com/uni-helper/vite-plugin-uni-pages) - 为 Vite 下的 uni-app 提供基于文件系统的路由
- [uni-helper/vite-plugin-uni-layouts](https://github.com/uni-helper/vite-plugin-uni-layouts) - 为 Vite 下的 uni-app 提供类 nuxt 的 layouts 系统
- [uni-helper/vite-plugin-uni-manifest](https://github.com/uni-helper/vite-plugin-uni-manifest) - 使用 TypeScript 来编写 uni-app 的 manifest.json
- [uni-helper/vite-plugin-uni-platform](https://github.com/uni-helper/vite-plugin-uni-platform) - 基于文件名的按平台编译插件

## 参与贡献

欢迎提交 [Issue](https://github.com/uni-helper/vite-plugin-uni-middleware/issues) 和 [Pull Request](https://github.com/uni-helper/vite-plugin-uni-middleware/pulls)。提交前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 许可证

基于 [MIT](https://github.com/uni-helper/vite-plugin-uni-middleware/blob/main/LICENSE) 许可发布。
