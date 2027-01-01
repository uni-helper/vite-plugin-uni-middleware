/** Page location passed to a middleware. */
export interface RouteLocation {
  /** Page route without a leading slash, for example `pages/login/index`. It matches `page.route` from `getCurrentPages()`. */
  route: string
  /**
   * Full URL with a leading slash and query string, for example `/pages/login/index?from=home`.
   * If the fallback cannot read the query string, this field contains only `/${route}`.
   * uni-app-x rebuilds the query string from UniPage `options` and the route event `query`.
   */
  url: string
}

/** Navigation API that a middleware can select. */
export type NavigateMethod = 'navigateTo' | 'redirectTo' | 'reLaunch' | 'switchTab'

/**
 * Middleware return value.
 * - `undefined` or `true`: allow the navigation.
 * - `false`: cancel the navigation. On the fallback path, move back one page.
 * - `string`: redirect to the URL with `uni.redirectTo`.
 * - object: select the navigation API. `method` defaults to `redirectTo`.
 */
export type MiddlewareReturn =
  | void
  | boolean
  | string
  | {
    url: string
    method?: NavigateMethod
    options?: Record<string, unknown>
  }

export type Middleware = (to: RouteLocation, from?: RouteLocation) => MiddlewareReturn | Promise<MiddlewareReturn>

/** Shape of the `virtual:uni-middleware` module exports. */
export interface MiddlewareMap {
  global?: Middleware[]
  [route: string]: Middleware[] | undefined
}
