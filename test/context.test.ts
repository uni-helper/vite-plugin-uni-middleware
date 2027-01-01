import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { Context } from '../src/context'

const root = resolve(__dirname, 'fixtures')
const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

function createTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'uni-middleware-'))
  tempDirs.push(dir)
  for (const [relativePath, content] of Object.entries(files)) {
    const target = join(dir, relativePath)
    mkdirSync(resolve(target, '..'), { recursive: true })
    writeFileSync(target, content, 'utf-8')
  }
  return dir
}

function createContext(pagesJsonPath: string, programRoot = root): Context {
  return new Context({ middlewareDir: 'middleware', pagesJsonPath, programRoot })
}

it('collects global and page middlewares into the virtual module', async () => {
  const code = await createContext('pages.json').virtualModule()

  expect(code).toContain('global: [Global]')
  expect(code).toContain('"pages/index/index": [Auth]')
  expect(code).toContain('"pages/vip/index": [Vip]')
})

it('runs page middlewares in the order pages.json lists them', async () => {
  const code = await createContext('pages.json').virtualModule()

  // The scan order puts auth first.
  // pages.json lists vip first, so vip must run first.
  expect(code).toContain('"pages/order/index": [Vip,Auth]')
})

it('names the pages.json path when the file cannot be parsed', async () => {
  await expect(createContext('invalid-pages.json').virtualModule()).rejects.toThrow('invalid-pages.json')
})

it('fails and lists candidates when a global middleware name is unknown', async () => {
  let message = ''
  try {
    await createContext('unknown-global-pages.json').virtualModule()
  }
  catch (error) {
    message = (error as Error).message
  }

  expect(message).toContain('找不到中间件 "missing"')
  expect(message).toContain('pages.json 顶层的 middleware')
  expect(message).toContain('auth、blogPosts、global、userProfile、userList、vip')
})

it('names the page when a page middleware name is unknown', async () => {
  await expect(createContext('unknown-page-pages.json').virtualModule()).rejects.toThrow('页面 pages/vip/index')
})

it('reads middleware configured on subpackage pages with the root prefix', async () => {
  const code = await createContext('subpackage-pages.json').virtualModule()

  expect(code).toContain('global: [Global]')
  expect(code).toContain('"pkg/pages/order/index": [Auth,Vip]')
})

it('accepts the lowercase subpackages alias', async () => {
  const code = await createContext('lowercase-subpackage-pages.json').virtualModule()

  expect(code).toContain('"pkg/pages/order/index": [Auth]')
})

it('omits unreferenced middlewares and pages without middleware', async () => {
  const programRoot = createTempProject({
    'middleware/used.ts': 'export default () => {}',
    'middleware/unused.ts': 'export default () => {}',
    'pages.json': JSON.stringify({
      pages: [
        { path: 'pages/home/index' },
        {
          path: 'pages/vip/index',
          middleware: ['used'],
        },
      ],
    }),
  })

  const code = await createContext('pages.json', programRoot).virtualModule()

  expect(code).toContain('Used')
  expect(code).not.toContain('Unused')
  expect(code).not.toContain('"pages/home/index"')
  expect(code).toContain('"pages/vip/index": [Used]')
})

it('normalizes slashes and merges subPackages and subpackages', async () => {
  const programRoot = createTempProject({
    'middleware/auth.ts': 'export default () => {}',
    'pages.json': JSON.stringify({
      pages: [
        {
          path: '/pages/home/index/',
          middleware: ['auth'],
        },
      ],
      subPackages: [
        {
          root: '/pkgA/',
          pages: [
            {
              path: '/pages/order/index',
              middleware: ['auth'],
            },
          ],
        },
      ],
      subpackages: [
        {
          root: 'pkgB/',
          pages: [
            {
              path: '/pages/detail/index',
              middleware: ['auth'],
            },
          ],
        },
      ],
    }),
  })

  const code = await createContext('pages.json', programRoot).virtualModule()

  expect(code).toContain('"pages/home/index": [Auth]')
  expect(code).toContain('"pkgA/pages/order/index": [Auth]')
  expect(code).toContain('"pkgB/pages/detail/index": [Auth]')
})

it('throws a clear error when middleware in pages.json is not an array', async () => {
  const programRoot = createTempProject({
    'middleware/auth.ts': 'export default () => {}',
    'pages.json': JSON.stringify({
      pages: [
        { path: 'pages/home/index', middleware: 'auth' },
      ],
    }),
  })

  await expect(createContext('pages.json', programRoot).virtualModule()).rejects.toThrow(
    '页面 pages/home/index must be an array',
  )
})

it('escapes special characters in generated import paths and route keys', async () => {
  const programRoot = createTempProject({
    'middleware/auth.ts': 'export default () => {}',
    'pages.json': JSON.stringify({
      pages: [
        {
          path: 'pages/"home"/index',
          middleware: ['auth'],
        },
      ],
    }),
  })

  const ctx = createContext('pages.json', programRoot)
  const code = await ctx.virtualModule()
  expect(code).toContain(JSON.stringify('pages/"home"/index'))

  const specialPath = 'C:\\proj\\"quote"\\auth.ts'
  ctx.middlewares = [
    {
      name: 'auth',
      value: 'Auth',
      path: specialPath,
    },
  ]
  expect(ctx.middlewareImports).toEqual([`import Auth from ${JSON.stringify(specialPath)};`])
})
