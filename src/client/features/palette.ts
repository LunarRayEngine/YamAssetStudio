import type { Files } from '../../shared/contracts/files'
import type { Registry } from '../app/registry'
import { registerBrush, rename } from '../editor/commands'
import {
  type PaletteMaterial,
  parsePalette,
  resolveMaterialImage,
} from '../palette/format'
import { button, el, row, toggle } from '../ui/controls'

export function palettePanel(app: Registry, files: Files): HTMLElement {
  const { s } = app
  const native = 'NL_TOKEN' in window || 'NL_PORT' in window
  const wrap = el('div', 'palette-section')
  const meta = el('small', 'palette-meta')
  const search = el('input')
  search.type = 'search'
  search.placeholder = 'Search materials…'
  search.ariaLabel = 'Search palette materials'
  const grid = el('div', 'palette-grid')
  const emptyHint = el('small', 'palette-hint', 'Import an engine palette YAML to preview textured materials.')

  const fileInput = el('input')
  fileInput.type = 'file'
  fileInput.accept = '.yaml,.yml'
  fileInput.hidden = true

  let busy = false
  let query = ''
  let lastPaletteRev = -1
  let lastBrushes: Map<number, string> | undefined
  let lastVariant = s.view.materialVariant

  async function persist(palettePath?: string) {
    try {
      await files.saveSettings({
        ...(palettePath ? { palettePath } : {}),
        materialVariant: s.view.materialVariant,
      })
    } catch {
      // Persistence errors should not interrupt active editing.
    }
  }

  async function loadFromText(text: string, sourcePath?: string, savePath = false) {
    const parsed = parsePalette(text, sourcePath)
    s.setPalette(parsed)
    app.report(`Loaded palette ${parsed.label} (${parsed.materials.size} materials)`)
    if (savePath && sourcePath) await persist(sourcePath)
  }

  async function runExclusive(fn: () => Promise<void>) {
    if (busy) return
    busy = true
    try {
      await fn()
    } catch (err) {
      app.report(err)
    } finally {
      busy = false
    }
  }

  function pickFile() {
    void runExclusive(async () => {
      if (!native) {
        fileInput.value = ''
        fileInput.click()
        return
      }
      const path = await files.openPalette()
      if (!path) return
      const text = await files.read({ path })
      await loadFromText(text, path, true)
    })
  }

  fileInput.onchange = () => {
    const file = fileInput.files?.[0]
    if (!file) return
    void runExclusive(async () => {
      const text = await file.text()
      await loadFromText(text, file.name, false)
    })
  }

  const importBtn = app.action('Import palette', pickFile)
  const replaceBtn = app.action('Replace', pickFile)
  const reloadBtn = app.action('Reload', () =>
    runExclusive(async () => {
      const sourcePath = s.palette?.sourcePath
      if (!sourcePath || !native) {
        pickFile()
        return
      }
      const text = await files.read({ path: sourcePath })
      await loadFromText(text, sourcePath, false)
    }),
  )
  const unloadBtn = app.action('Unload', () =>
    runExclusive(async () => {
      s.setPalette(null)
      await persist(undefined)
      app.report('Unloaded material palette')
    }),
  )
  const activeToggle = app.action('Active', () => {
    s.view.materialVariant = s.view.materialVariant === 'active' ? 'inactive' : 'active'
    s.notify('scene')
    void persist(s.palette?.sourcePath)
  })
  activeToggle.title = 'Preview active material variants'

  const headerRow = row(el('strong', '', 'Engine palette'), importBtn)
  const controlsRow = row(replaceBtn, reloadBtn, unloadBtn, activeToggle)

  search.oninput = () => {
    query = search.value.trim().toLowerCase()
    renderGrid()
  }

  function findBrushId(matId: string): number | undefined {
    for (const [id, spec] of s.asset.brushes) {
      if (spec.trim() === matId) return id
    }
    return undefined
  }

  function selectMaterial(mat: PaletteMaterial) {
    const existing = findBrushId(mat.id)
    if (existing !== undefined) {
      s.view.brush = existing
      app.mode('paint')
      return
    }
    s.execute(registerBrush(mat.id))
    app.mode('paint')
  }

  function assignMaterial(mat: PaletteMaterial) {
    s.execute(rename(mat.id))
    app.report(`Assigned brush ${s.view.brush} to ${mat.id}`)
  }

  function renderGrid() {
    const palette = s.palette
    if (!palette) {
      grid.replaceChildren()
      return
    }
    const variant = s.view.materialVariant
    const items: HTMLElement[] = []
    for (const mat of palette.materials.values()) {
      if (
        query &&
        !mat.id.toLowerCase().includes(query) &&
        !mat.name.toLowerCase().includes(query)
      )
        continue
      const matchedId = findBrushId(mat.id)
      const card = el('div', 'palette-item')
      if (matchedId !== undefined) card.dataset.matched = 'true'
      if (matchedId === s.view.brush) card.dataset.selected = 'true'

      const thumb = el('img', 'palette-thumb')
      thumb.src = resolveMaterialImage(mat, variant, 'sides')
      thumb.alt = mat.name
      thumb.decoding = 'async'
      thumb.loading = 'lazy'

      const main = el('button', 'palette-select')
      main.type = 'button'
      main.title = `${mat.name} (${mat.id}) · ${mat.opacity} · roughness ${mat.roughness}${
        matchedId !== undefined ? ` · Brush ${matchedId}` : ' · Click to create brush'
      }`
      main.onclick = () => selectMaterial(mat)

      const text = el('span', 'palette-label')
      text.append(el('span', 'palette-name', mat.name))
      const sub = el('small', 'palette-id', mat.id)
      if (matchedId !== undefined) {
        sub.append(' · #' + matchedId)
      }
      text.append(sub)

      const badges = el('span', 'palette-badges')
      if (mat.opacity !== 'opaque') badges.append(el('span', 'palette-badge', mat.opacity === 'cutout' ? 'Cut' : 'α'))
      if (mat.hasActiveVariant) badges.append(el('span', 'palette-badge', 'Act'))

      main.append(thumb, text, badges)

      const useBtn = button('Use', () => assignMaterial(mat), `Assign ${mat.id} to brush ${s.view.brush}`)
      useBtn.className = 'palette-use'

      card.append(main, useBtn)
      items.push(card)
    }
    if (!items.length) {
      grid.replaceChildren(el('small', 'palette-hint', 'No matching materials'))
    } else {
      grid.replaceChildren(...items)
    }
  }

  wrap.append(headerRow, emptyHint, meta, controlsRow, search, grid, fileInput)

  app.watch(() => {
    const palette = s.palette
    const hasPalette = palette !== null
    importBtn.hidden = hasPalette
    emptyHint.hidden = hasPalette
    meta.hidden = !hasPalette
    controlsRow.hidden = !hasPalette
    search.hidden = !hasPalette
    grid.hidden = !hasPalette
    toggle(activeToggle, s.view.materialVariant === 'active')
    reloadBtn.disabled = !hasPalette || !palette.sourcePath || !native

    if (
      lastPaletteRev !== s.paletteRevision ||
      lastBrushes !== s.asset.brushes ||
      lastVariant !== s.view.materialVariant
    ) {
      lastPaletteRev = s.paletteRevision
      lastBrushes = s.asset.brushes
      lastVariant = s.view.materialVariant
      if (palette) {
        meta.textContent = `${palette.label} · ${palette.materials.size} materials`
        meta.title = palette.sourcePath ?? palette.label
      } else {
        meta.textContent = ''
        meta.title = ''
      }
      renderGrid()
    }
  })

  // Restore saved palette and variant preview on startup.
  void files
    .loadSettings()
    .then(async (settings) => {
      if (app.signal.aborted) return
      if (settings.materialVariant) {
        s.view.materialVariant = settings.materialVariant
        s.notify('scene')
      }
      if (settings.palettePath && native) {
        const text = await files.read({ path: settings.palettePath })
        if (app.signal.aborted) return
        await loadFromText(text, settings.palettePath, false)
      }
    })
    .catch((err) => {
      if (!app.signal.aborted) {
        app.report('Could not restore saved palette: ' + (err instanceof Error ? err.message : String(err)))
      }
    })

  return wrap
}
