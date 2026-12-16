import process from 'node:process'

/**
 * 返回当前构建是否为 uni-app-x 项目。
 * 编译器在启动 Vite 前设置 `UNI_APP_X=true`。
 */
export function isUniAppXProject(): boolean {
  return process.env.UNI_APP_X === 'true'
}

/** 返回中间件目录的默认值。uni-app-x 使用项目根目录的 `middleware`。 */
export function defaultMiddlewareDir(): string {
  return isUniAppXProject() ? 'middleware' : 'src/middleware'
}

/** 返回 pages.json 路径的默认值。uni-app-x 使用项目根目录的 `pages.json`。 */
export function defaultPagesJsonPath(): string {
  return isUniAppXProject() ? 'pages.json' : 'src/pages.json'
}

/** 返回程序根目录的默认值。uni-app-x 优先使用编译器设置的 `UNI_INPUT_DIR`。 */
export function defaultProgramRoot(): string {
  if (isUniAppXProject() && process.env.UNI_INPUT_DIR)
    return process.env.UNI_INPUT_DIR
  return process.cwd()
}
