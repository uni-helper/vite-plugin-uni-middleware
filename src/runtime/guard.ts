import type { Middleware, MiddlewareReturn, NavigateMethod, RouteLocation } from './types'

/**
 * Subset of uni APIs that the runtime uses.
 * Tests can replace these APIs with a fake implementation.
 * This interface also avoids direct dependency on the full global `uni` type.
 */
export interface GuardUni {
  addInterceptor: (method: string, hook: { invoke: (args: NavigationArgs) => unknown }) => void
  navigateTo: (args: NavigationArgs) => unknown
  redirectTo: (args: NavigationArgs) => unknown
  reLaunch: (args: NavigationArgs) => unknown
  switchTab: (args: NavigationArgs) => unknown
  navigateBack: (args?: Record<string, unknown>) => unknown
}

export interface NavigationArgs {
  url: string
  success?: (result: unknown) => void
  fail?: (result: unknown) => void
  complete?: (result: unknown) => void
  [key: string]: unknown
}

/** Fields used by uni-app-x application route events. */
export interface GuardRouteEvent {
  path: string
  query?: Record<string, unknown>
  routeEventId?: string
}

/** Page in the page stack. The guard reads only the fields that it needs. */
export interface GuardPage {
  route: string
  /** uni-app-x UniPage uses `options` for page query parameters. */
  options?: Record<string, unknown>
  $page?: { fullPath?: string }
}

/** Shape of the `virtual:uni-middleware` module exports. */
export interface MiddlewareMap {
  global?: Middleware[]
  [route: string]: Middleware[] | undefined
}

export interface GuardOptions {
  uni: GuardUni
  /** Read the page stack. This matches `getCurrentPages()`. */
  getPages: () => GuardPage[]
  /** Global and page middlewares. Each key is a page route. */
  middlewares: MiddlewareMap
  reportError?: (error: unknown) => void
}

export interface Guard {
  /** Register interceptors for the four navigation APIs. */
  install: () => void
  /** Call this from page `onShow`. Cover entries that interceptors do not see. */
  handlePageShow: () => void
  /** Call this from `uni.onBeforeAppRoute`. Record a navigation that an interceptor allowed. */
  handleBeforeAppRoute: (event: GuardRouteEvent) => void
  /** Call this from `uni.onAppRoute`. Handle entries that interceptors do not cover. */
  handleAppRoute: (event: GuardRouteEvent) => void
}

type Action
  = | { type: 'block' }
    | { type: 'navigate', method: NavigateMethod, url: string, options: Record<string, unknown> }

/**
 * A synchronous run returns `action`.
 * If a middleware returns a Promise, the run returns `promise`.
 * The guard selects the navigation after the Promise settles.
 * Synchronous middlewares keep the original platform navigation.
 * Asynchronous middlewares run only once.
 */
type Evaluation = { action: Action | undefined } | { promise: Promise<Action | undefined> }

const NAVIGATE_METHODS: NavigateMethod[] = ['navigateTo', 'redirectTo', 'reLaunch', 'switchTab']

interface AllowedNavigation {
  route: string
}

/**
 * Create a navigation guard.
 * Interceptors check middleware before navigation.
 * The `onShow` fallback covers entries that do not use the four navigation APIs,
 * such as TabBar clicks, cold start, and direct H5 URL changes.
 */
export function createGuard(options: GuardOptions): Guard {
  const { uni, getPages, middlewares } = options
  const reportError = options.reportError ?? ((error: unknown) => console.error('[vite-plugin-uni-middleware]', error))

  // Navigation from the guard enters the interceptors again.
  // Use `bypass` to allow it and prevent recursion.
  let bypass = false
  // Routes that an interceptor allowed but that have not shown yet.
  // More than one navigation can wait for page display at the same time.
  const allowedNavigations: AllowedNavigation[] = []
  // In uni-app-x, `onAppRoute` runs after page `onShow`.
  // A navigation from `onShow` can consume an entry in `allowedNavigations`.
  // Keep allowed events by route event ID to prevent a duplicate middleware run.
  const allowedRouteEvents = new Set<string>()
  // Last displayed route.
  // Skip a repeated onShow for this route, for example when the app returns to the foreground.
  let shownRoute: string | undefined
  // Pages left on the fallback path.
  // Use this list to stop redirect loops such as A→B→A.
  const redirectChain: string[] = []

  function toLocation(page: GuardPage): RouteLocation {
    return {
      route: page.route,
      url: page.$page?.fullPath || fullPathFromOptions(page.route, page.options),
    }
  }

  function locationOfUrl(url: string): RouteLocation | undefined {
    const route = url.split('?')[0].replace(/^\/+/, '')
    return route ? { route, url } : undefined
  }

  function middlewaresFor(route: string): Middleware[] {
    return [...(middlewares.global ?? []), ...(middlewares[route] ?? [])]
  }

  function toAction(result: MiddlewareReturn | undefined): Action | undefined {
    if (result === undefined || result === true)
      return undefined
    if (result === false)
      return { type: 'block' }
    if (typeof result === 'string')
      return { type: 'navigate', method: 'redirectTo', url: result, options: {} }
    if (result !== null && typeof result === 'object' && typeof result.url === 'string') {
      const method = result.method ?? 'redirectTo'
      if (NAVIGATE_METHODS.includes(method))
        return { type: 'navigate', method, url: result.url, options: result.options ?? {} }
    }
    reportError(new TypeError('[vite-plugin-uni-middleware] middleware returned an invalid value; return undefined, true, false, a url string, or { url, method?, options? }'))
    return undefined
  }

  function evaluate(to: RouteLocation, from: RouteLocation | undefined): Evaluation {
    const list = middlewaresFor(to.route)
    for (let index = 0; index < list.length; index++) {
      const middleware = list[index]
      let result: MiddlewareReturn | Promise<MiddlewareReturn>
      try {
        result = middleware(to, from)
      }
      catch (error) {
        // Report the error and continue. One broken middleware must not trap the user.
        reportError(error)
        continue
      }
      if (isPromise(result))
        return { promise: continueAsync(list, index, result, to, from) }
      const action = toAction(result)
      if (action)
        return { action }
    }
    return { action: undefined }
  }

  async function continueAsync(
    list: Middleware[],
    start: number,
    first: Promise<MiddlewareReturn>,
    to: RouteLocation,
    from: RouteLocation | undefined,
  ): Promise<Action | undefined> {
    let result: MiddlewareReturn | undefined
    try {
      result = await first
    }
    catch (error) {
      reportError(error)
    }

    for (let index = start; index < list.length; index++) {
      if (index > start) {
        try {
          result = await list[index](to, from)
        }
        catch (error) {
          reportError(error)
          result = undefined
        }
      }
      const action = toAction(result)
      if (action)
        return action
    }
    return undefined
  }

  /** Run the navigation selected by a middleware. If `args` is set, forward caller callbacks so caller promises settle. */
  function apply(action: Action, args?: NavigationArgs): void {
    if (action.type === 'block')
      return

    const call: NavigationArgs = { ...action.options, url: action.url }
    if (args) {
      call.success = args.success
      call.fail = args.fail
      call.complete = args.complete
    }
    bypass = true
    try {
      uni[action.method](call)
    }
    finally {
      bypass = false
    }
  }

  /** Repeat the original navigation call after an async middleware allows it. */
  function replay(method: NavigateMethod, args: NavigationArgs): void {
    bypass = true
    try {
      uni[method]({ ...args })
    }
    finally {
      bypass = false
    }
  }

  function takeAllowedNavigation(route: string): AllowedNavigation | undefined {
    const index = allowedNavigations.findIndex(entry => entry.route === route)
    if (index === -1)
      return undefined
    const [entry] = allowedNavigations.splice(index, 1)
    return entry
  }

  function markAllowed(method: NavigateMethod, route: string): AllowedNavigation | undefined {
    // `switchTab` to the current page does not show the page again.
    // Do not keep an allow entry for it, or the next entry to this page skips middleware.
    if (method === 'switchTab' && lastPageLocation()?.route === route)
      return undefined
    const entry: AllowedNavigation = { route }
    allowedNavigations.push(entry)
    return entry
  }

  function allow(method: NavigateMethod, args: NavigationArgs, route: string): void {
    const allowed = markAllowed(method, route)
    clearAllowedOnFail(args, allowed)
    replay(method, args)
  }

  /**
   * Remove the allow entry when the platform rejects the navigation.
   * If the guard kept the entry, a later fallback entry to the same route could skip middleware, for example from a TabBar click or a cold start.
   */
  function clearAllowedOnFail(args: NavigationArgs, allowed: AllowedNavigation | undefined): void {
    if (!allowed)
      return
    const fail = args.fail
    args.fail = (result) => {
      const index = allowedNavigations.indexOf(allowed)
      if (index !== -1)
        allowedNavigations.splice(index, 1)
      fail?.(result)
    }
  }

  function lastPageLocation(): RouteLocation | undefined {
    const pages = getPages()
    const page = pages[pages.length - 1]
    return page ? toLocation(page) : undefined
  }

  function intercept(method: NavigateMethod, args: NavigationArgs): NavigationArgs | false {
    if (bypass)
      return args

    const to = typeof args?.url === 'string' ? locationOfUrl(args.url) : undefined
    if (!to)
      return args

    const evaluation = evaluate(to, lastPageLocation())

    if ('promise' in evaluation) {
      // The guard cannot get a result synchronously.
      // Cancel this navigation with `false`, then run it again after the middleware settles.
      void evaluation.promise.then((action) => {
        if (action)
          apply(action, args)
        else
          allow(method, args, to.route)
      })
      return false
    }

    if (!evaluation.action) {
      // The middleware allows the navigation. Let the platform run it.
      const allowed = markAllowed(method, to.route)
      clearAllowedOnFail(args, allowed)
      return args
    }

    apply(evaluation.action, args)
    return false
  }

  function settleShown(action: Action | undefined, route: string): void {
    const pages = getPages()
    if (pages[pages.length - 1]?.route !== route)
      return
    if (!action) {
      redirectChain.length = 0
      return
    }
    if (action.type === 'block') {
      if (pages.length < 2) {
        reportError(new Error(`middleware returned false on ${route}, but it is the first page in the stack, so there is nothing to go back to; return a redirect url instead`))
        return
      }
      // Recheck the page when it shows again after the user leaves it.
      shownRoute = undefined
      bypass = true
      try {
        uni.navigateBack({})
      }
      finally {
        bypass = false
      }
      return
    }
    const target = locationOfUrl(action.url)?.route
    if (target && redirectChain.includes(target)) {
      reportError(new Error(`middlewares redirect between ${route} and ${target} in a loop, stopped`))
      return
    }
    redirectChain.push(route)
    // `navigateTo` keeps the old page in the stack.
    // Recheck the old page when the user returns to it.
    shownRoute = undefined
    apply(action)
  }

  function evaluateShownPage(route: string, to: RouteLocation, from: RouteLocation | undefined, wasAllowed: boolean): void {
    if (wasAllowed) {
      redirectChain.length = 0
      shownRoute = route
      return
    }
    if (route === shownRoute)
      return
    shownRoute = route
    const evaluation = evaluate(to, from)
    if ('promise' in evaluation)
      void evaluation.promise.then(action => settleShown(action, route))
    else
      settleShown(evaluation.action, route)
  }

  /**
   * Run the fallback check after page display.
   * Use this path for entries that interceptors do not cover.
   * Skip allowed routes and repeated display of the same route.
   */
  function handlePageShow(): void {
    const pages = getPages()
    const page = pages[pages.length - 1]
    if (!page)
      return

    const wasAllowed = takeAllowedNavigation(page.route) !== undefined
    const previous = pages[pages.length - 2]
    evaluateShownPage(page.route, toLocation(page), previous ? toLocation(previous) : undefined, wasAllowed)
  }

  function handleBeforeAppRoute(event: GuardRouteEvent): void {
    const allowed = takeAllowedNavigation(event.path)
    if (!allowed)
      return
    if (event.routeEventId)
      allowedRouteEvents.add(event.routeEventId)
    else
      allowedNavigations.push(allowed)
  }

  function findPreviousPage(route: string, pages: GuardPage[]): GuardPage | undefined {
    for (let index = pages.length - 1; index >= 0; index--) {
      if (pages[index].route === route)
        return pages[index - 1]
    }
    return pages[pages.length - 2]
  }

  function handleAppRoute(event: GuardRouteEvent): void {
    if (event.routeEventId && allowedRouteEvents.delete(event.routeEventId)) {
      redirectChain.length = 0
      shownRoute = event.path
      return
    }
    const wasAllowed = takeAllowedNavigation(event.path) !== undefined
    const previous = findPreviousPage(event.path, getPages())
    evaluateShownPage(
      event.path,
      { route: event.path, url: fullPathFromOptions(event.path, event.query) },
      previous ? toLocation(previous) : undefined,
      wasAllowed,
    )
  }

  /** Register interceptors for the four navigation APIs. A second call registers again. The plugin installs the guard once. */
  function install(): void {
    for (const method of NAVIGATE_METHODS)
      uni.addInterceptor(method, { invoke: args => intercept(method, args) })
  }

  return { handlePageShow, handleBeforeAppRoute, handleAppRoute, install }
}

function isPromise(value: unknown): value is Promise<MiddlewareReturn> {
  return typeof (value as PromiseLike<unknown> | undefined)?.then === 'function'
}

/**
 * uni-app-x UniPage has no `$page.fullPath`.
 * Build the full URL from `route` and `options`.
 */
function fullPathFromOptions(route: string, options: Record<string, unknown> | undefined): string {
  const query = Object.entries(options ?? {})
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  return query ? `/${route}?${query}` : `/${route}`
}
