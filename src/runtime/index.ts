import type { ObjectPlugin } from 'vue'
import type { GuardPage, GuardRouteEvent, GuardUni } from './guard'
import type { Middleware, MiddlewareMap } from './types'
import { createGuard } from './guard'

export * from './types'

/** uni runtime with application route events. uni-app-x provides `onBeforeAppRoute` and `onAppRoute`. */
type RouteAwareUni = GuardUni & {
  onBeforeAppRoute?: (callback: (event: GuardRouteEvent) => void) => void
  onAppRoute?: (callback: (event: GuardRouteEvent) => void) => void
}

/** Mark a middleware function and get type hints for `to` and `from`. */
export function defineMiddleware(middleware: Middleware): Middleware {
  return middleware
}

/**
 * Create a navigation guard plugin. Register it with `app.use()` in `main.ts`.
 *
 * Before a call to `navigateTo`, `redirectTo`, `reLaunch`, or `switchTab`, the guard runs middleware first.
 * A blocked navigation does not occur.
 * TabBar clicks, cold start, and direct H5 URL changes do not use these four APIs.
 * The page `onShow` fallback checks these entries.
 *
 * The caller passes the middleware map. This module does not import `virtual:uni-middleware`.
 * The virtual module imports middleware files, and middleware files can import this module.
 * uni-app can pack both sides into chunks that require each other.
 *
 * uni-app-x vapor mode does not support `app.mixin()`.
 * If the runtime provides both `uni.onBeforeAppRoute` and `uni.onAppRoute`, the guard uses those events for the page fallback check.
 * Other projects continue to use `app.mixin()`.
 *
 * @param middlewares Middleware map exported by `virtual:uni-middleware`.
 */
export function createNavigationGuardPlugin(middlewares: MiddlewareMap): ObjectPlugin {
  // A missing map would make auth middlewares fail silently. Throw the error here.
  if (!middlewares) {
    throw new Error(
      '[vite-plugin-uni-middleware] createNavigationGuardPlugin() needs the middlewares from `virtual:uni-middleware`',
    )
  }

  const runtimeUni = uni as unknown as RouteAwareUni
  const guard = createGuard({
    // SAFETY: Each uni API declares its own parameter type. The guard passes url and three callbacks. These fields are common to the four navigation APIs.
    uni: runtimeUni,
    // SAFETY: The guard reads only route, options, and $page.fullPath from the page stack. All platforms provide these fields. @dcloudio/types does not declare them.
    getPages: () => getCurrentPages() as unknown as GuardPage[],
    middlewares,
    reportError: (error: unknown) => console.error('[vite-plugin-uni-middleware]', error),
  })

  return {
    install(app) {
      guard.install()
      if (typeof runtimeUni.onAppRoute === 'function' && typeof runtimeUni.onBeforeAppRoute === 'function') {
        runtimeUni.onBeforeAppRoute(event => guard.handleBeforeAppRoute(event))
        runtimeUni.onAppRoute(event => guard.handleAppRoute(event))
        return
      }
      if (typeof app.mixin !== 'function') {
        throw new TypeError(
          '[vite-plugin-uni-middleware] this runtime provides neither uni.onBeforeAppRoute and uni.onAppRoute nor app.mixin, so the page fallback cannot be installed; use HBuilderX 5.31 or later for uni-app-x',
        )
      }
      app.mixin({
        // Run the fallback check when a page shows. The guard reads the page stack and does not use the page instance.
        onShow() {
          guard.handlePageShow()
        },
      })
    },
  }
}
