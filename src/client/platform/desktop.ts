import neu from '@neutralinojs/lib'
import type { Files } from '../../shared/contracts/files'
export function desktop(): Files {
  const native = 'NL_TOKEN' in window || 'NL_PORT' in window
  // Buntralino initializes Neutralino itself when loaded. A browser preview
  // has no native socket and must not start the bridge.
  const connection = native ? import('buntralino-client') : undefined
  const filters = [{ name: 'Voxel asset', extensions: ['yaml', 'yml'] }]
  function check() {
    if (!native) throw Error('Open the desktop window for file access')
  }
  return {
    async open() {
      check()
      return (await neu.os.showOpenDialog('Open asset', { filters }))[0]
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
