import type { ModuleNode, Plugin } from 'vite'
import type { ResolvedOptions, UserOptions } from './types'
import { resolve } from 'node:path'
import { normalizePath } from 'vite'
import { resolvedVirtualModuleId, virtualModuleId } from './constant'
import { Context } from './context'
import { defaultMiddlewareDir, defaultPagesJsonPath, defaultProgramRoot } from './uni-app-x'

export type { Options, UserOptions } from './types'

function resolveOptions(userOptions: UserOptions): ResolvedOptions {
  return {
    middlewareDir: userOptions.middlewareDir ?? defaultMiddlewareDir(),
    pagesJsonPath: userOptions.pagesJsonPath ?? defaultPagesJsonPath(),
    programRoot: userOptions.programRoot ?? defaultProgramRoot(),
  }
}

export function VitePluginUniMiddleware(userOptions: UserOptions = {}): Plugin {
  const options = resolveOptions(userOptions)
  const ctx = new Context(options)
  const pagesJsonPath = normalizePath(
    resolve(options.programRoot, options.pagesJsonPath),
  )
  const middlewareDirPath = normalizePath(
    resolve(options.programRoot, options.middlewareDir),
  )
  return {
    name: 'vite-plugin-uni-middleware',
    configureServer({ watcher, moduleGraph, ws }) {
      // Use the same root as the context.
      // If config.root and programRoot differ, the watcher cannot find the correct files.
      const middlewareDirPrefix = middlewareDirPath.endsWith('/')
        ? middlewareDirPath
        : `${middlewareDirPath}/`
      const isMiddlewareFile = (path: string): boolean =>
        normalizePath(path).startsWith(middlewareDirPrefix)
      watcher.add(pagesJsonPath)
      watcher.add(middlewareDirPath)
      const reloadModule = (module: ModuleNode | undefined, path = '*'): void => {
        if (module) {
          moduleGraph.invalidateModule(module)
          if (ws) {
            ws.send({
              path,
              type: 'full-reload',
            })
          }
        }
      }
      const updateVirtualModule = (): void => {
        const module = moduleGraph.getModuleById(resolvedVirtualModuleId)
        reloadModule(module)
      }

      watcher.on('change', (path) => {
        const normalized = normalizePath(path)
        if (pagesJsonPath === normalized || isMiddlewareFile(normalized))
          updateVirtualModule()
      })
      watcher.on('add', (path) => {
        const normalized = normalizePath(path)
        if (pagesJsonPath === normalized || isMiddlewareFile(normalized))
          updateVirtualModule()
      })
      watcher.on('unlink', (path) => {
        if (isMiddlewareFile(path))
          updateVirtualModule()
      })
    },
    async resolveId(id) {
      if (id === virtualModuleId) {
        return resolvedVirtualModuleId
      }
    },
    load(id) {
      if (id === resolvedVirtualModuleId) {
        // Build watch mode does not call `configureServer`. Register watch targets here.
        this?.addWatchFile?.(pagesJsonPath)
        this?.addWatchFile?.(middlewareDirPath)
        return ctx.virtualModule()
      }
    },
  }
}

export default VitePluginUniMiddleware
