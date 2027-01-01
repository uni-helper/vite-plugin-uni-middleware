import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['./src/index.ts', './src/runtime/index.ts'],
  format: 'esm',
  dts: true,
  deps: {
    // Keep `vue` external. Inlined declarations create duplicate `App` and `ObjectPlugin` types and break `app.use()`.
    neverBundle: ['vue'],
  },
})
