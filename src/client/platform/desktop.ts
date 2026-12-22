import neu from '@neutralinojs/lib'
import type { EditorSettings, Files } from '../../shared/contracts/files'

const SETTINGS_KEY = 'yamassetstudio.settings'

function sanitizeSettings(raw: unknown): EditorSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const obj = raw as Record<string, unknown>
  const out: EditorSettings = {}
  if (typeof obj.palettePath === 'string' && obj.palettePath.trim()) {
    out.palettePath = obj.palettePath.trim()
  }
  if (obj.materialVariant === 'inactive' || obj.materialVariant === 'active') {
    out.materialVariant = obj.materialVariant
  }
  return out
}

export function desktop(): Files {
  const native = 'NL_TOKEN' in window || 'NL_PORT' in window
  // Buntralino initializes Neutralino itself when loaded. A browser preview
  // has no native socket and must not start the bridge.
  const connection = native ? import('buntralino-client') : undefined
  const filters = [{ name: 'Voxel asset', extensions: ['yaml', 'yml'] }]
  const paletteFilters = [{ name: 'Material palette', extensions: ['yaml', 'yml'] }]
  function check() {
    if (!native) throw Error('Open the desktop window for file access')
  }
  return {
    async open() {
      check()
      return (await neu.os.showOpenDialog('Open asset', { filters }))[0]
    },
    async openPalette() {
      check()
      return (await neu.os.showOpenDialog('Import material palette', { filters: paletteFilters }))[0]
    },
    async save(name) {
      check()
      const path = await neu.os.showSaveDialog('Save asset', {
        filters,
        defaultPath: name,
        forceOverwrite: false,
      })
      if (path && !/\.ya?ml$/i.test(path)) throw Error('Include .yaml or .yml in the filename')
      return path || undefined
    },
    async read(payload) {
      const bridge = await connection
      if (!bridge) throw Error('Open the desktop window for file access')
      await bridge.ready
      const text = await bridge.run('read', payload)
      if (typeof text !== 'string') throw Error('Read failed')
      return text
    },
    async write(payload) {
      const bridge = await connection
      if (!bridge) throw Error('Open the desktop window for file access')
      await bridge.ready
      if ((await bridge.run('write', payload)) !== true) throw Error('Write failed')
    },
    async loadSettings() {
      if (!native) {
        try {
          const text = localStorage.getItem(SETTINGS_KEY)
          return text ? sanitizeSettings(JSON.parse(text)) : {}
        } catch {
          return {}
        }
      }
      const bridge = await connection
      if (!bridge) return {}
      await bridge.ready
      return sanitizeSettings(await bridge.run('loadSettings'))
    },
    async saveSettings(settings) {
      const clean = sanitizeSettings(settings)
      if (!native) {
        try {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean))
        } catch {
          // Ignore storage quota / privacy errors in browser preview.
        }
        return
      }
      const bridge = await connection
      if (!bridge) return
      await bridge.ready
      if ((await bridge.run('saveSettings', clean)) !== true) throw Error('Failed to save settings')
    },
    onClose(fn, signal) {
      if (native) {
        void neu.events.on('windowClose', fn)
        signal.addEventListener('abort', () => void neu.events.off('windowClose', fn))
      }
    },
    exit() {
      void neu.app.exit()
    },
  }
}
