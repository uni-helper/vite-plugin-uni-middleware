import type { Plugin } from 'vite'
import { resolve } from 'node:path'
import { normalizePath } from 'vite'
import { afterEach, expect, it, vi } from 'vitest'
import { resolvedVirtualModuleId } from '../src/constant'
import { VitePluginUniMiddleware } from '../src/index'

const fixtureRoot = resolve(__dirname, 'fixtures/x')
const classicFixtureRoot = resolve(__dirname, 'fixtures')

afterEach(() => {
  vi.unstubAllEnvs()
})

async function loadVirtualModule(plugin: Plugin): Promise<string> {
  // SAFETY: The test calls the plugin resolveId and load hooks directly and provides no Vite plugin context.
  const resolveId = plugin.resolveId as unknown as (id: string) => Promise<string | undefined>
  // SAFETY: Same as above. The load hook does not read this.
  const load = plugin.load as unknown as (id: string) => Promise<string>
  const id = await resolveId.call({}, 'virtual:uni-middleware')

  expect(id).toBe(resolvedVirtualModuleId)
  return load.call({}, id as string)
}

it('uses the project-root layout for uni-app-x projects', async () => {
  vi.stubEnv('UNI_APP_X', 'true')
  vi.stubEnv('UNI_INPUT_DIR', fixtureRoot)
  const plugin = VitePluginUniMiddleware()

  const code = await loadVirtualModule(plugin)

  expect(code).toContain(`import Auth from "${normalizePath(resolve(fixtureRoot, 'middleware/auth.ts'))}";`)
  expect(code).toContain('"pages/index/index": [Auth]')
  expect(code).not.toContain('Legacy')
  expect(code).not.toContain('Types')
})

it('prefers explicit options in uni-app-x projects', async () => {
  vi.stubEnv('UNI_APP_X', 'true')
  vi.stubEnv('UNI_INPUT_DIR', fixtureRoot)
  const plugin = VitePluginUniMiddleware({
    middlewareDir: 'middleware',
    pagesJsonPath: 'subpackage-pages.json',
    programRoot: classicFixtureRoot,
  })

  const code = await loadVirtualModule(plugin)

  expect(code).toContain('"pkg/pages/order/index": [Auth,Vip]')
})

it('uses uni-app-x defaults when options are undefined', async () => {
  vi.stubEnv('UNI_APP_X', 'true')
  vi.stubEnv('UNI_INPUT_DIR', fixtureRoot)
  const plugin = VitePluginUniMiddleware({
    middlewareDir: undefined,
    pagesJsonPath: undefined,
    programRoot: undefined,
  })

  const code = await loadVirtualModule(plugin)

  expect(code).toContain('"pages/index/index": [Auth]')
})
