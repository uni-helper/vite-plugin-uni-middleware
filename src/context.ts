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
    /** uni-app accepts both `subPackages` and `subpackages`. */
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
    // jsonc-parser returns partial output when pages.json has a syntax error.
    // Page middlewares would fail silently. Throw the error here.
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
    // A subpackage page route is the root plus the page path.
    // This route matches the route from `getCurrentPages()`.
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
   * Run middlewares in the order that pages.json lists them.
   * If a name occurs more than once, run it only once.
   *
   * Throw an error when a name is unknown.
   * If the plugin skipped an unknown name, auth middlewares could fail silently.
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
