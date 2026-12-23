import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vite'

// n8ao imports the `postprocessing` library for a class this site does not use.
const stub = fileURLToPath(new URL('./src/scene/pp-stub.js', import.meta.url))

export default defineConfig({
  build: {target: 'es2022', assetsInlineLimit: 0},
  resolve: {alias: {postprocessing: stub}},
})
