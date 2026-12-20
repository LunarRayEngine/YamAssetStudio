import type { Files } from '../../shared/contracts/files'
import type { Feature } from '../app/registry'
import { openDocument, saveDocument, type SourceDocument } from '../../shared/formats/document'
import { blank } from '../../shared/domain/model'
import { ask, el, select } from '../ui/controls'
import { presets, generate } from './presets'
export const documents =
  (files: Files): Feature =>
  (app) => {
    const {
      s,
      ui: { header },
    } = app
    let source: SourceDocument | undefined,
      busy = false
    const discard = () => !s.dirty || ask('Discard unsaved changes to ' + s.name + '?')
    const exclusive = async (fn: () => Promise<void>) => {
      if (busy) return
      busy = true
      try {
        await fn()
      } finally {
        busy = false
      }
    }
    const filename = (path: string) => path.split(/[\\/]/).at(-1)!
    function save(as: boolean) {
      return exclusive(async () => {
        const path = (!as && s.path) || (await files.save(s.path || s.name + '.yaml'))
        if (!path) return
        const revision = s.revision
        await files.write({ path, text: saveDocument(s.asset, source) })
        s.path = path
        s.name = filename(path)
        s.dirty = revision !== s.revision
        s.notify('saved')
        app.report('Saved ' + path)
      })
    }
    const title = el('strong', 'title')
    header.append(
      el('b', 'brand', 'YamAssetStudio'),
      app.action(
        'New',
        () =>
          exclusive(async () => {
            if (await discard()) {
              source = undefined
              s.replace(blank(), 'Untitled')
            }
          }),
        'ctrl+n',
      ),
      app.action(
        'Open',
        () =>
          exclusive(async () => {
            const path = await files.open()
            if (!path) return
            const doc = openDocument(await files.read({ path }))
            if (await discard()) {
              source = doc.source
              s.replace(doc.asset, filename(path), path)
            }
          }),
        'ctrl+o',
      ),
      app.action('Save', () => save(false), 'ctrl+s'),
      app.action('Save As', () => save(true), 'ctrl+shift+s'),
      title,
    )
    const menu = select(
      'Load preset',
      [['', 'Load preset…'], ...Object.entries(presets).map(([id, p]) => [id, p.name])],
      (key) => {
        menu.value = ''
        if (key)
          void exclusive(async () => {
            if (!(await discard())) return
            source = undefined
            s.replace(generate(key), presets[key].name, '', true)
            Object.assign(s.view.camera, {
              yaw: key === 'gate' ? 0.32 : -0.65,
              pitch: key === 'starship' ? 0.65 : key === 'gate' ? 0.36 : 0.48,
            })
            s.notify()
          }).catch(app.report)
      },
    )
    header.append(menu)
    app.watch(() => {
      const text = (s.dirty ? '● ' : '') + s.name
      if (title.textContent !== text) {
        title.textContent = text
        title.title = s.path
        document.title = text + ' — YamAssetStudio'
      }
    })
    files.onClose(() => {
      if (!document.querySelector('dialog[open]'))
        void exclusive(async () => {
          if (await discard()) files.exit()
        }).catch(app.report)
    }, app.signal)
  }
