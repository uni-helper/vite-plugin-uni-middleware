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
  return { handlers, add, invalidateModule, send, module }
}

it('reloads the virtual module for changes under a relative middlewareDir', () => {
  const { handlers, add, invalidateModule, send, module } = attachPlugin({
    middlewareDir: './middleware',
    pagesJsonPath: 'pages.json',
    programRoot: fixtureRoot,
  })

  expect(add).toHaveBeenCalledWith(normalizePath(resolve(fixtureRoot, 'pages.json')))
  handlers.change(normalizePath(resolve(fixtureRoot, 'middleware/auth.ts')))

  expect(invalidateModule).toHaveBeenCalledWith(module)
  expect(send).toHaveBeenCalledWith({ path: '*', type: 'full-reload' })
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
