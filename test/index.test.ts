import type { UserOptions } from '../src/types'
import { resolve } from 'node:path'
import { normalizePath } from 'vite'
import { expect, it, vi } from 'vitest'
import { VitePluginUniMiddleware } from '../src/index'

const fixtureRoot = resolve(__dirname, 'fixtures')

function attachPlugin(options: UserOptions) {
  const plugin = VitePluginUniMiddleware(options)
  const handlers: Record<string, (path: string) => void> = {}
  const add = vi.fn()
  const invalidateModule = vi.fn()
  const send = vi.fn()
  const module = { id: 'virtual:uni-middleware' }
  // SAFETY: The test provides only watcher, moduleGraph, and ws for configureServer.
  const configureServer = plugin.configureServer as unknown as (server: unknown) => void
  configureServer({
    watcher: {
      add,
      on: (event: string, handler: (path: string) => void) => {
        handlers[event] = handler
      },
    },
    moduleGraph: {
      getModuleById: () => module,
      invalidateModule,
    },
    ws: { send },
  })
  return {
    handlers,
    add,
    invalidateModule,
    send,
    module,
  }
}

it('reloads the virtual module for changes under a relative middlewareDir', () => {
  const { handlers, add, invalidateModule, send, module } = attachPlugin({
    middlewareDir: './middleware',
    pagesJsonPath: 'pages.json',
    programRoot: fixtureRoot,
  })

  expect(add).toHaveBeenCalledWith(normalizePath(resolve(fixtureRoot, 'pages.json')))
  expect(add).toHaveBeenCalledWith(normalizePath(resolve(fixtureRoot, 'middleware')))
  handlers.change(normalizePath(resolve(fixtureRoot, 'middleware/auth.ts')))

  expect(invalidateModule).toHaveBeenCalledWith(module)
  expect(send).toHaveBeenCalledWith({ path: '*', type: 'full-reload' })
})

it('reloads the virtual module when pages.json is added', () => {
  const { handlers, invalidateModule, send, module } = attachPlugin({
    middlewareDir: 'middleware',
    pagesJsonPath: 'pages.json',
    programRoot: fixtureRoot,
  })

  handlers.add(normalizePath(resolve(fixtureRoot, 'pages.json')))

  expect(invalidateModule).toHaveBeenCalledWith(module)
  expect(send).toHaveBeenCalledWith({ path: '*', type: 'full-reload' })
})

it('registers pages.json and middlewareDir with Rollup watch mode on load', async () => {
  const plugin = VitePluginUniMiddleware({
    middlewareDir: 'middleware',
    pagesJsonPath: 'pages.json',
    programRoot: fixtureRoot,
  })
  const addWatchFile = vi.fn()
  // SAFETY: The test provides only addWatchFile for the Rollup load context.
  const load = plugin.load as unknown as (this: { addWatchFile: (id: string) => void }, id: string) => Promise<string>

  await load.call({ addWatchFile }, '\0virtual:uni-middleware')

  expect(addWatchFile).toHaveBeenCalledWith(normalizePath(resolve(fixtureRoot, 'pages.json')))
  expect(addWatchFile).toHaveBeenCalledWith(normalizePath(resolve(fixtureRoot, 'middleware')))
})

it('ignores files in a directory that shares the middlewareDir prefix', () => {
  const { handlers, invalidateModule, send } = attachPlugin({
    middlewareDir: 'middleware',
    pagesJsonPath: 'pages.json',
    programRoot: fixtureRoot,
  })

  handlers.change(normalizePath(resolve(fixtureRoot, 'middleware-backup/auth.ts')))

  expect(invalidateModule).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})
