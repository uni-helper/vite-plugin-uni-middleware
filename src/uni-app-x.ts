import process from 'node:process'

/**
 * Return true if the current build is a uni-app-x project.
 * The compiler sets `UNI_APP_X=true` before it starts Vite.
 */
export function isUniAppXProject(): boolean {
  return process.env.UNI_APP_X === 'true'
}

/** Return the default middleware directory. uni-app-x uses `middleware` in the project root. */
export function defaultMiddlewareDir(): string {
  return isUniAppXProject()
    ? 'middleware'
    : 'src/middleware'
}

/** Return the default pages.json path. uni-app-x uses `pages.json` in the project root. */
export function defaultPagesJsonPath(): string {
  return isUniAppXProject()
    ? 'pages.json'
    : 'src/pages.json'
}

/** Return the default program root. uni-app-x uses `UNI_INPUT_DIR` when the variable is set. */
export function defaultProgramRoot(): string {
  if (isUniAppXProject() && process.env.UNI_INPUT_DIR)
    return process.env.UNI_INPUT_DIR
  return process.cwd()
}
