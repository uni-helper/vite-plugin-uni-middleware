import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { Context } from '../src/context'

const root = resolve(__dirname, 'fixtures')

function createContext(pagesJsonPath: string): Context {
  return new Context({ middlewareDir: 'middleware', pagesJsonPath, programRoot: root })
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
