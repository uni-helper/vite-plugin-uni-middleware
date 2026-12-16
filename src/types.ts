export interface Options {
  /**
   * @default "src/middleware"（uni-app-x 为 "middleware"）
   */
  middlewareDir: string
  /**
   * @default "src/pages.json"（uni-app-x 为 "pages.json"）
   */
  pagesJsonPath: string
  /**
   * @default process.cwd()（uni-app-x 优先 UNI_INPUT_DIR）
   */
  programRoot: string
}

export interface UserOptions extends Partial<Options> {}

export interface ResolvedOptions extends Options {}

export interface Middleware {
  path: string
  /**
   * found name
   */
  name: string
  /**
   * import name
   */
  value: string
}
