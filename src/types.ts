export interface Options {
  /**
   * @default "src/middleware" (uni-app-x uses "middleware")
   */
  middlewareDir: string
  /**
   * @default "src/pages.json" (uni-app-x uses "pages.json")
   */
  pagesJsonPath: string
  /**
   * @default process.cwd() (uni-app-x uses "UNI_INPUT_DIR" when it is set)
   */
  programRoot: string
}

export interface UserOptions extends Partial<Options> {}

export interface ResolvedOptions extends Options {}

export interface Middleware {
  path: string
  /**
   * Middleware name in pages.json.
   */
  name: string
  /**
   * Import binding name in the virtual module.
   */
  value: string
}
