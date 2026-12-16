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
 * 假的 uni 运行时。拦截器语义照 `@dcloudio/uni-h5` 的 `queue` 实现：
 * `invoke` 返回 `false` 取消导航，返回其它值继续用原参数调用。
 */
export function createFakeUni(options: { routeEvents?: boolean } = {}): FakeUni {
  const interceptors = new Map<string, Array<(args: NavigationArgs) => unknown>>()
  const calls: NavigationCall[] = []
  // 平台拒绝的地址(页面不存在、页面栈满等)，用来模拟导航失败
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
      interceptors.set(method, [...(interceptors.get(method) ?? []), hook.invoke])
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

  return { uni, calls, failingUrls, beforeRouteCallbacks, routeCallbacks }
}
