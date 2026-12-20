import { defineConfig, PluginOption } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

const bunIndex = './src/bun/index.ts'
const neuConfig = JSON.parse(fs.readFileSync('neutralino.config.json', 'utf8'))
const neuResourcesRoot = '.' + neuConfig.cli.resourcesPath

/** Vite plugin to prepare resources and package the desktop app */
const buntralino = (): PluginOption => [
  {
    name: 'vite-plugin-buntralino:copy-icon',
    enforce: 'post',
    async buildStart() {
      // Copy the app icon when developing an app
      await fs.promises.mkdir('./app', {
        recursive: true,
      })
      await fs.promises.copyFile('public/icon.png', path.join(neuResourcesRoot + '/icon.png'))
    },
  },
  {
    name: 'vite-plugin-buntralino:build',
    apply: 'build',
    enforce: 'post',
    async closeBundle() {
      // Build Buntralino after Vite builds
      if (process.platform !== 'win32' || process.env.YAM_ALL_TARGETS) {
        await Bun.$`buntralino build ${bunIndex}`
        return
      }
      const out = './build/Windows x64'
      await fs.promises.mkdir(out, { recursive: true })
      await Bun.$`bunx --bun @neutralinojs/neu build`
      const name = neuConfig.cli.binaryName
      await Bun.$`bun build ${bunIndex} --compile --target=bun-windows-x64 --outfile ${path.join(out, name + '.exe')}`
      await fs.promises.copyFile(
        'dist/' + name + '/' + name + '-win_x64.exe',
        path.join(out, 'neutralino.exe'),
      )
      await fs.promises.copyFile('dist/' + name + '/resources.neu', path.join(out, 'resources.neu'))
    },
  },
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [buntralino()],
  server: {
    host: '127.0.0.1',
    open: false,
    watch: { ignored: ['**/.tmp/**', '**/build/**', '**/app/assets/**'] },
  },
  build: {
    outDir: neuResourcesRoot,
  },
})
