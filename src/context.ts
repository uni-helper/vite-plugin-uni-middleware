import type { ParseError } from 'jsonc-parser'
import type { Middleware, ResolvedOptions } from './types'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse, printParseErrorCode } from 'jsonc-parser'
import { scanMiddlewares } from './scan'

interface PagesJsonPage {
  middleware?: string[]
  path: string
}

interface PagesJsonSubPackage {
  root: string
  pages?: PagesJsonPage[]
}

export class Context {
  options: ResolvedOptions
  middlewares: Middleware[] = []
  pagesJson: {
    middleware?: string[]
    pages?: PagesJsonPage[]
    /** uni-app 同时接受 `subPackages` 和 `subpackages` 两种写法 */
    subPackages?: PagesJsonSubPackage[]
    subpackages?: PagesJsonSubPackage[]
  } = {}

  constructor(options: ResolvedOptions) {
    this.options = options
  }

  async virtualModule(): Promise<string> {
    this.middlewares = await scanMiddlewares(this.options)

    const pagesJsonRaw = readFileSync(
      resolve(this.options.programRoot, this.options.pagesJsonPath),
      {
        encoding: 'utf-8',
      },
    )
    // pages.json 有语法错误时 jsonc-parser 会返回残缺结果，页面级中间件会静默失效，所以这里直接报错
    const errors: ParseError[] = []
    this.pagesJson = parse(pagesJsonRaw, errors) ?? {}
    if (errors.length > 0) {
      const [first] = errors
      throw new Error(
        `[vite-plugin-uni-middleware] cannot parse ${this.options.pagesJsonPath}: ${printParseErrorCode(first.error)} at offset ${first.offset}`,
      )
    }

    return `${this.middlewareImports.join('\n')}
    export const middlewares = {
      global: [${this.globalMiddlewares.map(v => v.value).join(',')}],
      ${this.pagesMiddlewaresCode.join(',\n')}
    }`
  }

  get pagesMiddlewaresCode(): string[] {
    return this.pagesMiddlewares.map(
      v => `"${v.key}": [${v.value.map(v => v.value).join(',')}]`,
    )
  }

  get middlewareImports(): string[] {
    return this.middlewares.map(v => `import ${v.value} from "${v.path}";`)
  }

  get globalMiddlewares(): Middleware[] {
    return this.findMiddlewaresByMiddlewareNameList(
      this.pagesJson.middleware,
      'pages.json 顶层的 middleware',
    )
  }

  get pagesMiddlewares(): { value: Middleware[], key: string }[] {
    // 子包页面路由是 root 加页面 path。该路由与 getCurrentPages() 返回的 route 相同。
    const subPackages = this.pagesJson.subPackages ?? this.pagesJson.subpackages ?? []
    const pages = [
      ...(this.pagesJson.pages ?? []),
      ...subPackages.flatMap(subPackage => (subPackage.pages ?? []).map(page => ({
        ...page,
        path: `${subPackage.root}/${page.path}`,
      }))),
    ]
    return pages.map((page) => {
      const middlewares = this.findMiddlewaresByMiddlewareNameList(
        page.middleware,
        `页面 ${page.path}`,
      )
      return {
        value: middlewares,
        key: page.path,
      }
    })
  }

  /**
   * pages.json 里写的顺序就是执行顺序；同一个名字写了两遍也只跑一次。
   *
   * 名字写错时直接抛错：跳过这一条会让中间件静默失效，静态资源、接口
   * 鉴权这些依赖中间件的地方很难发现。
   */
  findMiddlewaresByMiddlewareNameList(names: string[] = [], where = 'pages.json'): Middleware[] {
    return [...new Set(names)].flatMap((name) => {
      const middleware = this.middlewares.find(m => m.name === name)
      if (!middleware) {
        throw new Error(this.missingMiddlewareMessage(name, where))
      }
      return [middleware]
    })
  }

  missingMiddlewareMessage(name: string, where: string): string {
    const scanned = this.middlewares.map(m => m.name)
    const candidates = scanned.length
      ? `已扫描到的中间件包括 ${scanned.join('、')}`
      : `${this.options.middlewareDir} 里没有扫描到任何中间件文件`
    return `找不到中间件 "${name}"，引用位置为 ${where}，${candidates}`
  }
}
