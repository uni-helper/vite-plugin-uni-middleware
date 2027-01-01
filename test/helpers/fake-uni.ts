import type { GuardRouteEvent, GuardUni, NavigationArgs } from '../../src/runtime/guard'

export interface NavigationCall {
  method: string
  args: NavigationArgs
}

export type FakeUniRuntime = GuardUni & {
  onBeforeAppRoute?: (callback: (event: GuardRouteEvent) => void) => void
  onAppRoute?: (callback: (event: GuardRouteEvent) => void) => void
}

interface FakeUni {
  uni: FakeUniRuntime
  calls: NavigationCall[]
  failingUrls: Set<string>
  beforeRouteCallbacks: Array<(event: GuardRouteEvent) => void>
  routeCallbacks: Array<(event: GuardRouteEvent) => void>
}

/**
 * Fake uni runtime.
 * Interceptor semantics follow the `queue` implementation in `@dcloudio/uni-h5`.
 * If `invoke` returns `false`, cancel the navigation.
 * If `invoke` returns another value, continue with the original arguments.
 */
export function createFakeUni(options: { routeEvents?: boolean } = {}): FakeUni {
  const interceptors = new Map<string, Array<(args: NavigationArgs) => unknown>>()
  const calls: NavigationCall[] = []
  // URLs that the platform rejects (missing page or full stack). Use these URLs to simulate failed navigation.
  const failingUrls = new Set<string>()
  const beforeRouteCallbacks: Array<(event: GuardRouteEvent) => void> = []
  const routeCallbacks: Array<(event: GuardRouteEvent) => void> = []

  function run(method: string, args: NavigationArgs): void {
    for (const invoke of interceptors.get(method) ?? []) {
      if (invoke(args) === false)
        return
    }
    if (failingUrls.has(args.url)) {
      args.fail?.({ errMsg: `${method}:fail` })
      args.complete?.({ errMsg: `${method}:fail` })
      return
    }
    calls.push({ method, args })
    args.success?.({ errMsg: `${method}:ok` })
    args.complete?.({ errMsg: `${method}:ok` })
  }

  const uni = {
    addInterceptor(method: string, hook: { invoke: (args: NavigationArgs) => unknown }): void {
      interceptors.set(method, [
        ...(interceptors.get(method) ?? []),
        hook.invoke,
      ])
    },
    navigateTo: (args: NavigationArgs) => run('navigateTo', args),
    redirectTo: (args: NavigationArgs) => run('redirectTo', args),
    reLaunch: (args: NavigationArgs) => run('reLaunch', args),
    switchTab: (args: NavigationArgs) => run('switchTab', args),
    navigateBack: (args: Record<string, unknown> = {}) => run('navigateBack', { url: '', ...args }),
    ...(options.routeEvents
      ? {
          onBeforeAppRoute: (callback: (event: GuardRouteEvent) => void) => {
            beforeRouteCallbacks.push(callback)
          },
          onAppRoute: (callback: (event: GuardRouteEvent) => void) => {
            routeCallbacks.push(callback)
          },
        }
      : {}),
  }

  return {
    uni,
    calls,
    failingUrls,
    beforeRouteCallbacks,
    routeCallbacks,
  }
}
