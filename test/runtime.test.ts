import type { GuardPage } from '../src/runtime/guard'
import { afterEach, expect, it, vi } from 'vitest'
import { createNavigationGuardPlugin } from '../src/runtime'
import { createFakeUni } from './helpers/fake-uni'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('refuses to create a guard without the middleware map', () => {
  // 漏传中间件表时必须报错。静默跳过会让鉴权中间件失效，页面却正常显示
  // @ts-expect-error 中间件表是必填参数
  expect(() => createNavigationGuardPlugin()).toThrow('virtual:uni-middleware')
})

it('uses route events instead of app.mixin when they are available', () => {
  const stack: GuardPage[] = [{ route: 'pages/home/index' }]
  const { uni, calls, beforeRouteCallbacks, routeCallbacks } = createFakeUni({ routeEvents: true })
  vi.stubGlobal('uni', uni)
  vi.stubGlobal('getCurrentPages', () => stack)
  const mixin = vi.fn()
  const plugin = createNavigationGuardPlugin({ 'pages/vip/index': [() => '/pages/login/index'] })

  // SAFETY: 测试只提供 app.mixin，插件 install 不会访问其他 App 成员
  plugin.install({ mixin } as never)

  expect(beforeRouteCallbacks).toHaveLength(1)
  expect(routeCallbacks).toHaveLength(1)
  expect(mixin).not.toHaveBeenCalled()

  stack.push({ route: 'pages/vip/index' })
  const event = { path: 'pages/vip/index', routeEventId: 'route-1' }
  beforeRouteCallbacks[0](event)
  routeCallbacks[0](event)

  expect(calls).toEqual([{ method: 'redirectTo', args: { url: '/pages/login/index' } }])
})

it('skips the route fallback for a page the interceptor allowed', () => {
  const stack: GuardPage[] = [{ route: 'pages/home/index' }]
  const { uni, calls, beforeRouteCallbacks, routeCallbacks } = createFakeUni({ routeEvents: true })
  vi.stubGlobal('uni', uni)
  vi.stubGlobal('getCurrentPages', () => stack)
  const middleware = vi.fn()
  const plugin = createNavigationGuardPlugin({ global: [middleware] })

  // SAFETY: 测试只提供 app.mixin，插件 install 不会访问其他 App 成员
  plugin.install({ mixin: vi.fn() } as never)

  uni.navigateTo({ url: '/pages/vip/index' })
  stack.push({ route: 'pages/vip/index' })
  const event = { path: 'pages/vip/index', routeEventId: 'route-1' }
  beforeRouteCallbacks[0](event)
  routeCallbacks[0](event)

  expect(middleware).toHaveBeenCalledTimes(1)
  expect(calls).toHaveLength(1)
  expect(calls[0].method).toBe('navigateTo')
})

it('falls back to app.mixin when uni.onAppRoute is not available', () => {
  const stack: GuardPage[] = [{ route: 'pages/home/index' }]
  const { uni, calls } = createFakeUni()
  vi.stubGlobal('uni', uni)
  vi.stubGlobal('getCurrentPages', () => stack)
  const mixin = vi.fn<(hooks: { onShow: () => void }) => void>()
  const plugin = createNavigationGuardPlugin({ 'pages/vip/index': [() => '/pages/login/index'] })

  // SAFETY: 测试只提供 app.mixin，插件 install 不会访问其他 App 成员
  plugin.install({ mixin } as never)

  expect(mixin).toHaveBeenCalledTimes(1)
  const hooks = mixin.mock.calls[0][0]
  stack.push({ route: 'pages/vip/index' })
  hooks.onShow()

  expect(calls).toEqual([{ method: 'redirectTo', args: { url: '/pages/login/index' } }])
})

it('fails when the runtime provides neither route events nor app.mixin', () => {
  const { uni } = createFakeUni()
  vi.stubGlobal('uni', uni)
  vi.stubGlobal('getCurrentPages', () => [])
  const plugin = createNavigationGuardPlugin({})

  // SAFETY: 测试提供没有 mixin 的 App，用来验证运行时缺少兜底入口时的报错
  expect(() => plugin.install({} as never)).toThrow('HBuilderX 5.31')
})
