declare module 'virtual:uni-middleware' {
  // Import runtime types from the package export to keep one declaration source.
  import type { Middleware } from '@uni-helper/vite-plugin-uni-middleware/runtime'

  export const middlewares: {
    global: Middleware[]
    [route: string]: Middleware[]
  }
}
