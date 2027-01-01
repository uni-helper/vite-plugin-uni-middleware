import type { GuardPage, MiddlewareMap } from '../src/runtime/guard'
import { expect, it, vi } from 'vitest'
import { createGuard } from '../src/runtime/guard'
import { createFakeUni } from './helpers/fake-uni'

function createPage(route: string, fullPath = `/${route}`): GuardPage {
  return {
    route,
    $page: { fullPath },
  }
}

function setup(middlewares: MiddlewareMap, stack: GuardPage[], reportError = vi.fn()) {
  const { uni, calls, failingUrls } = createFakeUni()
  const guard = createGuard({
    uni,
    getPages: () => stack,
    middlewares,
    reportError,
  })
  guard.install()
  return {
    uni,
    calls,
    failingUrls,
    guard,
    reportError,
    stack,
  }
}

it('runs middlewares before navigating and leaves the navigation untouched', () => {
  const middleware = vi.fn()
  const { uni, calls } = setup({
    global: [middleware],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/home/index?id=1' })

  expect(middleware).toHaveBeenCalledTimes(1)
  expect(calls.map(call => [call.method, call.args.url])).toEqual([
    ['navigateTo', '/pages/home/index?id=1'],
  ])
})

it('gives middlewares the target and current page as route locations', () => {
  const middleware = vi.fn()
  const { uni } = setup({
    global: [middleware],
  }, [
    createPage('pages/home/index', '/pages/home/index?tab=1'),
  ])

  uni.navigateTo({ url: '/pages/vip/index?level=2' })

  expect(middleware).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index?level=2' },
    { route: 'pages/home/index', url: '/pages/home/index?tab=1' },
  )
})

it('builds page locations from UniPage options when $page.fullPath is missing', () => {
  const middleware = vi.fn()
  const stack: GuardPage[] = [
    {
      route: 'pages/home/index',
      options: { tab: '1', from: 'home' },
    },
  ]
  const { uni } = setup({
    global: [middleware],
  }, stack)

  uni.navigateTo({ url: '/pages/vip/index?level=2' })

  expect(middleware).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index?level=2' },
    { route: 'pages/home/index', url: '/pages/home/index?tab=1&from=home' },
  )
})

it('reads query parameters from UniPage options on the fallback', () => {
  const middleware = vi.fn()
  const stack: GuardPage[] = [
    { route: 'pages/home/index' },
    {
      route: 'pages/vip/index',
      options: { level: '2' },
    },
  ]
  const { guard } = setup({
    'pages/vip/index': [middleware],
  }, stack)

  guard.handlePageShow()

  expect(middleware).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index?level=2' },
    { route: 'pages/home/index', url: '/pages/home/index' },
  )
})

it('cancels the navigation and redirects when a middleware returns a url', () => {
  const { uni, calls } = setup({
    'pages/secret/index': [
      () => '/pages/login/index',
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/secret/index' })

  expect(calls).toEqual([
    {
      method: 'redirectTo',
      args: { url: '/pages/login/index' },
    },
  ])
})

it('uses the method from an object result and falls back to redirectTo', () => {
  const { uni, calls } = setup({
    'pages/a/index': [
      () => ({ url: '/pages/login/index', method: 'reLaunch' }),
    ],
    'pages/b/index': [
      () => ({ url: '/pages/login/index' }),
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/a/index' })
  uni.navigateTo({ url: '/pages/b/index' })

  expect(calls).toEqual([
    {
      method: 'reLaunch',
      args: { url: '/pages/login/index' },
    },
    {
      method: 'redirectTo',
      args: { url: '/pages/login/index' },
    },
  ])
})

it('stops at the first middleware that blocks', () => {
  const second = vi.fn(() => '/pages/other/index')
  const { uni, calls } = setup({
    global: [
      () => '/pages/login/index',
      second,
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/secret/index' })

  expect(second).not.toHaveBeenCalled()
  expect(calls.map(call => call.args.url)).toEqual(['/pages/login/index'])
})

it('runs global middlewares before page middlewares', () => {
  const order: string[] = []
  const { uni } = setup({
    'global': [
      () => {
        order.push('global')
      },
    ],
    'pages/a/index': [
      () => {
        order.push('page')
      },
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/a/index' })

  expect(order).toEqual(['global', 'page'])
})

it('waits for an async middleware before letting the navigation through', async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const middleware = vi.fn(async () => {
    await gate
  })
  const { uni, calls } = setup({
    global: [middleware],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/a/index' })
  expect(calls).toHaveLength(0)

  release()
  await vi.waitFor(() => expect(calls).toHaveLength(1))

  expect(calls[0].method).toBe('navigateTo')
  expect(calls[0].args.url).toBe('/pages/a/index')
  expect(middleware).toHaveBeenCalledTimes(1)
})

it('waits for an async middleware before redirecting', async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const { uni, calls } = setup({
    'pages/secret/index': [
      async () => {
        await gate
        return '/pages/login/index'
      },
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/secret/index' })
  expect(calls).toHaveLength(0)

  release()
  await vi.waitFor(() => expect(calls).toHaveLength(1))

  expect(calls[0]).toEqual({
    method: 'redirectTo',
    args: { url: '/pages/login/index' },
  })
})

it('cancels the navigation when a middleware returns false', () => {
  const { uni, calls } = setup({
    global: [
      () => false,
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/secret/index' })

  expect(calls).toHaveLength(0)
})

it('reports a broken middleware and lets the navigation continue', () => {
  const error = new Error('boom')
  const { uni, calls, reportError } = setup({
    global: [
      () => {
        throw error
      },
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/a/index' })

  expect(reportError).toHaveBeenCalledWith(error)
  expect(calls.map(call => call.method)).toEqual(['navigateTo'])
})

it.each([
  ['null', null],
  [
    'an unsupported method',
    { url: '/pages/login/index', method: 'navigateBack' },
  ],
] as const)('reports a middleware result with %s and lets the navigation continue', (_label, result) => {
  const { uni, calls, reportError } = setup({
    global: [
      () => result as never,
    ],
  }, [
    createPage('pages/home/index'),
  ])

  expect(() => uni.navigateTo({ url: '/pages/a/index' })).not.toThrow()
  expect(reportError).toHaveBeenCalledTimes(1)
  expect(calls.map(call => call.method)).toEqual(['navigateTo'])
})

it('guards a tab bar entry that never reaches the navigation apis', () => {
  const middleware = vi.fn(() => '/pages/login/index')
  const stack = [
    createPage('pages/home/index'),
  ]
  const { guard, calls } = setup({
    'pages/vip/index': [middleware],
  }, stack)

  guard.handlePageShow()
  expect(calls).toHaveLength(0)

  stack.push(createPage('pages/vip/index'))
  guard.handlePageShow()

  expect(calls).toEqual([
    {
      method: 'redirectTo',
      args: { url: '/pages/login/index' },
    },
  ])
  expect(middleware).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index' },
    { route: 'pages/home/index', url: '/pages/home/index' },
  )
})

it('waits for an async middleware on the onShow fallback', async () => {
  const stack = [
    createPage('pages/secret/index'),
  ]
  const { guard, calls } = setup({
    'pages/secret/index': [
      async () => '/pages/login/index',
    ],
  }, stack)

  guard.handlePageShow()
  expect(calls).toHaveLength(0)

  await vi.waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].method).toBe('redirectTo')
})

it('ignores an async fallback result after another page is shown', async () => {
  const blocker = Promise.withResolvers<string>()
  const middleware = vi.fn(() => blocker.promise)
  const stack = [
    createPage('pages/secret/index'),
  ]
  const { guard, calls } = setup({
    'pages/secret/index': [middleware],
  }, stack)

  guard.handlePageShow()
  stack.splice(0, stack.length, createPage('pages/home/index'))
  guard.handlePageShow()
  blocker.resolve('/pages/login/index')
  await blocker.promise
  await Promise.resolve()

  expect(middleware).toHaveBeenCalledTimes(1)
  expect(calls).toHaveLength(0)
})

it('keeps allow marks from navigation that resolves while another page is opening', async () => {
  const blocker = Promise.withResolvers<void>()
  const pending = vi.fn(async () => {
    await blocker.promise
  })
  const quick = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, calls, guard } = setup({
    'pages/pending/index': [pending],
    'pages/quick/index': [quick],
  }, stack)

  uni.navigateTo({ url: '/pages/pending/index' })
  uni.navigateTo({ url: '/pages/quick/index' })
  blocker.resolve()
  await vi.waitFor(() => expect(calls).toHaveLength(2))

  stack.push(createPage('pages/quick/index'))
  guard.handlePageShow()
  stack.push(createPage('pages/pending/index'))
  guard.handlePageShow()

  expect(quick).toHaveBeenCalledTimes(1)
  expect(pending).toHaveBeenCalledTimes(1)
})

it('does not skip a later entry after switchTab targets the current page', () => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, guard } = setup({
    'pages/home/index': [middleware],
  }, stack)

  guard.handlePageShow()
  uni.switchTab({ url: '/pages/home/index' })
  stack.push(createPage('pages/other/index'))
  guard.handlePageShow()
  stack.push(createPage('pages/home/index'))
  guard.handlePageShow()

  expect(middleware).toHaveBeenCalledTimes(3)
})

it('does not run middlewares again when the same page shows twice', () => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/vip/index'),
  ]
  const { guard } = setup({
    global: [middleware],
  }, stack)

  guard.handlePageShow()
  guard.handlePageShow()

  expect(middleware).toHaveBeenCalledTimes(1)
})

it('does not run middlewares again for a page the interceptor already allowed', () => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, guard } = setup({
    global: [middleware],
  }, stack)

  uni.navigateTo({ url: '/pages/vip/index' })
  stack.push(createPage('pages/vip/index'))
  guard.handlePageShow()

  expect(middleware).toHaveBeenCalledTimes(1)
})

it('does not repeat an allowed page when its onShow starts another navigation', () => {
  const vip = vi.fn()
  const next = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, guard } = setup({
    'pages/vip/index': [vip],
    'pages/next/index': [next],
  }, stack)

  uni.navigateTo({ url: '/pages/vip/index' })
  guard.handleBeforeAppRoute({ path: 'pages/vip/index', routeEventId: 'route-1' })
  // Page onShow starts another navigation before the allowed event reaches onAppRoute.
  uni.navigateTo({ url: '/pages/next/index' })
  guard.handleAppRoute({ path: 'pages/vip/index', routeEventId: 'route-1' })

  expect(vip).toHaveBeenCalledTimes(1)
  expect(next).toHaveBeenCalledTimes(1)

  guard.handleBeforeAppRoute({ path: 'pages/next/index', routeEventId: 'route-2' })
  guard.handleAppRoute({ path: 'pages/next/index', routeEventId: 'route-2' })
  expect(next).toHaveBeenCalledTimes(1)
})

it('uses the route event path and query for the uni-app-x fallback', () => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/home/index'),
    createPage('pages/vip/index'),
    createPage('pages/next/index'),
  ]
  const { guard } = setup({
    'pages/vip/index': [middleware],
  }, stack)

  guard.handleBeforeAppRoute({ path: 'pages/vip/index', routeEventId: 'route-1' })
  guard.handleAppRoute({
    path: 'pages/vip/index',
    query: { level: '2' },
    routeEventId: 'route-1',
  })

  expect(middleware).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index?level=2' },
    { route: 'pages/home/index', url: '/pages/home/index' },
  )
})

it('goes back when a shown page is blocked and the stack has a previous page', () => {
  const stack = [
    createPage('pages/home/index'),
    createPage('pages/secret/index'),
  ]
  const { guard, calls } = setup({
    'pages/secret/index': [
      () => false,
    ],
  }, stack)

  guard.handlePageShow()

  expect(calls).toEqual([
    {
      method: 'navigateBack',
      args: { url: '' },
    },
  ])
})

it('reports a blocked first page instead of navigating nowhere', () => {
  const stack = [
    createPage('pages/secret/index'),
  ]
  const { guard, calls, reportError } = setup({
    'pages/secret/index': [
      () => false,
    ],
  }, stack)

  guard.handlePageShow()

  expect(calls).toHaveLength(0)
  expect(reportError).toHaveBeenCalledTimes(1)
})

it('stops two pages that redirect to each other', () => {
  const middlewares: MiddlewareMap = {
    'pages/a/index': [
      () => '/pages/b/index',
    ],
    'pages/b/index': [
      () => '/pages/a/index',
    ],
  }
  const stack = [
    createPage('pages/a/index'),
  ]
  const { guard, calls, reportError } = setup(middlewares, stack)

  guard.handlePageShow()
  expect(calls.map(call => call.args.url)).toEqual(['/pages/b/index'])

  stack.splice(0, stack.length, createPage('pages/b/index'))
  guard.handlePageShow()

  expect(calls).toHaveLength(1)
  expect(reportError).toHaveBeenCalledTimes(1)
})

it('re-checks a route whose first navigation the platform rejected', () => {
  const store = { isLogin: true }
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, calls, failingUrls, guard } = setup({
    'pages/vip/index': [
      () => store.isLogin ? undefined : '/pages/login/index',
    ],
  }, stack)

  // The middleware allows the navigation, but the platform rejects it (stack full or invalid URL).
  // The page does not open.
  failingUrls.add('/pages/vip/index')
  uni.navigateTo({ url: '/pages/vip/index' })
  expect(calls).toHaveLength(0)

  // The user logs out and enters the same page from the TabBar.
  // The interceptor does not run.
  store.isLogin = false
  stack.push(createPage('pages/vip/index'))
  guard.handlePageShow()

  expect(calls).toEqual([
    {
      method: 'redirectTo',
      args: { url: '/pages/login/index' },
    },
  ])
})

it('re-checks a page after the guard redirected away from it', () => {
  const stack = [
    createPage('pages/vip/index'),
  ]
  const { calls, guard } = setup({
    'pages/vip/index': [
      () => ({ url: '/pages/login/index', method: 'navigateTo' }),
    ],
  }, stack)

  guard.handlePageShow()
  expect(calls.map(call => call.method)).toEqual(['navigateTo'])

  // The old page stays in the stack after navigateTo.
  // The user goes back to it.
  stack.splice(0, stack.length, createPage('pages/vip/index'))
  guard.handlePageShow()

  expect(calls.map(call => call.method)).toEqual(['navigateTo', 'navigateTo'])
})

it('normalizes leading slashes in uni-app-x route events and ignores empty paths', () => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, guard } = setup({
    'pages/vip/index': [middleware],
  }, stack)

  uni.navigateTo({ url: '/pages/vip/index' })
  guard.handleBeforeAppRoute({ path: '/pages/vip/index', routeEventId: 'route-1' })
  guard.handleAppRoute({ path: '/pages/vip/index', routeEventId: 'route-1' })

  expect(middleware).toHaveBeenCalledTimes(1)

  guard.handleBeforeAppRoute({ path: '' })
  guard.handleAppRoute({ path: '/' })
  guard.handleAppRoute({} as never)
  expect(middleware).toHaveBeenCalledTimes(1)

  const fallback = vi.fn()
  const fallbackStack = [
    createPage('pages/home/index'),
    createPage('pages/vip/index'),
  ]
  const env = setup({
    'pages/vip/index': [fallback],
  }, fallbackStack)
  env.guard.handleAppRoute({
    path: '/pages/vip/index',
    query: { level: '2' },
  })
  expect(fallback).toHaveBeenCalledWith(
    { route: 'pages/vip/index', url: '/pages/vip/index?level=2' },
    { route: 'pages/home/index', url: '/pages/home/index' },
  )
})

it.each([
  ['./detail', 'pages/home/detail', '/pages/home/detail'],
  ['../vip/index?id=1', 'pages/vip/index', '/pages/vip/index?id=1'],
  ['detail#top', 'pages/home/detail', '/pages/home/detail#top'],
  ['/pages/vip/index#section', 'pages/vip/index', '/pages/vip/index#section'],
  ['/pages/vip/index?id=1#section', 'pages/vip/index', '/pages/vip/index?id=1#section'],
] as const)('resolves %s before matching page middleware and skips duplicate onShow', (url, expectedRoute, expectedUrl) => {
  const middleware = vi.fn()
  const stack = [
    createPage('pages/home/index'),
  ]
  const { uni, guard } = setup({
    [expectedRoute]: [middleware],
  }, stack)

  uni.navigateTo({ url })
  expect(middleware).toHaveBeenCalledTimes(1)
  expect(middleware).toHaveBeenCalledWith(
    { route: expectedRoute, url: expectedUrl },
    { route: 'pages/home/index', url: '/pages/home/index' },
  )

  stack.push(createPage(expectedRoute, expectedUrl))
  guard.handlePageShow()
  expect(middleware).toHaveBeenCalledTimes(1)
})

it('stops a self-redirect on the fallback path without navigating', () => {
  const stack = [
    createPage('pages/login/index'),
  ]
  const { guard, calls, reportError } = setup({
    global: [
      () => '/pages/login/index',
    ],
  }, stack)

  guard.handlePageShow()

  expect(calls).toHaveLength(0)
  expect(reportError).toHaveBeenCalledTimes(1)
})

it('preserves action option callbacks when the caller passes none', () => {
  const success = vi.fn()
  const fail = vi.fn()
  const complete = vi.fn()
  const { uni } = setup({
    'pages/secret/index': [
      () => ({
        url: '/pages/login/index',
        options: { success, fail, complete },
      }),
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({ url: '/pages/secret/index' })

  expect(success).toHaveBeenCalledTimes(1)
  expect(fail).not.toHaveBeenCalled()
  expect(complete).toHaveBeenCalledTimes(1)
})

it('runs both option and caller callbacks when both are provided', () => {
  const order: string[] = []
  const { uni } = setup({
    'pages/secret/index': [
      () => ({
        url: '/pages/login/index',
        options: {
          success: () => order.push('option-success'),
          complete: () => order.push('option-complete'),
        },
      }),
    ],
  }, [
    createPage('pages/home/index'),
  ])

  uni.navigateTo({
    url: '/pages/secret/index',
    success: () => order.push('caller-success'),
    complete: () => order.push('caller-complete'),
  })

  expect(order).toEqual([
    'option-success',
    'caller-success',
    'option-complete',
    'caller-complete',
  ])
})
