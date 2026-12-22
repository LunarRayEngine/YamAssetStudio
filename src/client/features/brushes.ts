import type { Files } from '../../shared/contracts/files'
import type { Feature, Tool } from '../app/registry'
import { paint, register, rename } from '../editor/commands'
import { resolveBrushMaterial, resolveMaterialImage } from '../palette/format'
import { color } from '../rendering/colors'
import { el, panel, row, select, toggle } from '../ui/controls'
import { palettePanel } from './palette'
export const brushes =
  (files: Files): Feature =>
  (app) => {
    const { s, vp } = app
    const stroke = (erase: boolean): Tool => ({
      hover(p) {
        s.view.hover = vp.cell(p)
        s.notify('overlay')
      },
      start(p, e) {
        const value = erase || e.button === 2 ? 0 : s.view.brush
        let last = vp.cell(p)
        s.view.hover = last
        if (last) {
          s.view.showGrid = true
          s.execute(paint(null, last, value))
          s.view.hover = vp.cell(p)
          s.notify('overlay')
        }
        return (q) => {
          const cell = vp.cell(q)
          s.view.hover = cell
          if (cell && (cell.x !== last?.x || cell.z !== last?.z)) {
            s.view.showGrid = true
            s.execute(paint(last, cell, value))
            s.view.hover = vp.cell(q)
          }
          last = cell
          s.notify('overlay')
        }
      },
    })
    app.ui.nav.prepend(
      row(app.tool('paint', 'Paint', stroke(false)), app.tool('erase', 'Erase', stroke(true))),
    )
    const choose = (id: number) => {
      s.view.brush = id
      app.mode('paint')
    }
    const list = select('Material', [], (v) => choose(+v)),
      name = el('input'),
      palette = el('div', 'palette'),
      matchRow = el('div', 'brush-match')
    name.ariaLabel = 'Brush name'
    const slots = Array.from({ length: 8 }, (_, i) => {
      const id = i + 1,
        b = app.action(String(id), () => choose(id), String(id))
      b.style.setProperty('--color', color(id))
      palette.append(b)
      return b
    })
    const add = app.action('+ Brush', () => {
      s.execute(register)
      app.mode('paint')
      name.focus()
      name.select()
    })
    name.onkeydown = (e) => {
      if (e.key === 'Enter') app.run('Rename')
    }
    app.ui.side.append(
      panel(
        'Materials',
        palette,
        row(list, add),
        row(
          name,
          app.action('Rename', () => s.execute(rename(name.value))),
        ),
        matchRow,
        palettePanel(app, files),
      ),
    )
    let previous: Map<number, string> | undefined,
      current = 0,
      lastPaletteRev = -1,
      lastVariant = s.view.materialVariant
    app.watch(() => {
      const { brushes } = s.asset,
        id = s.view.brush,
        variant = s.view.materialVariant
      if (
        previous === brushes &&
        current === id &&
        lastPaletteRev === s.paletteRevision &&
        lastVariant === variant
      )
        return
      previous = brushes
      current = id
      lastPaletteRev = s.paletteRevision
      lastVariant = variant
      list.replaceChildren(
        ...[...brushes.keys()]
          .sort((a, b) => a - b)
          .map((k) => {
            const spec = brushes.get(k)
            const mat = resolveBrushMaterial(s.palette, spec)
            const label = mat ? `${k} · ${spec} ● ${mat.name}` : `${k} · ${spec}`
            return new Option(label, String(k))
          }),
      )
      list.value = String(id)
      const activeSpec = brushes.get(id) ?? ''
      name.value = activeSpec
      slots.forEach((b, i) => {
        const slotId = i + 1
        const spec = brushes.get(slotId)
        const mat = resolveBrushMaterial(s.palette, spec)
        toggle(b, id === slotId)
        if (mat) {
          b.dataset.matched = 'true'
          b.style.backgroundImage = `url("${resolveMaterialImage(mat, variant, 'sides')}")`
          b.title = b.ariaLabel = `${slotId} · ${spec} · ${mat.name}`
        } else {
          delete b.dataset.matched
          b.style.backgroundImage = ''
          b.title = b.ariaLabel = `${slotId} ${spec}`
        }
        b.textContent = String(slotId)
      })
      const activeMat = resolveBrushMaterial(s.palette, activeSpec)
      if (activeMat) {
        const thumb = el('img', 'palette-thumb')
        thumb.src = resolveMaterialImage(activeMat, variant, 'sides')
        thumb.alt = activeMat.name
        const info = el(
          'small',
          '',
          `${activeMat.name} · ${activeMat.opacity} · r ${activeMat.roughness}`,
        )
        matchRow.replaceChildren(thumb, info)
      } else {
        const swatch = el('span', 'fallback-swatch')
        swatch.style.background = color(id)
        const info = el(
          'small',
          '',
          s.palette ? 'Fallback colour (no palette match)' : 'Solid colour',
        )
        matchRow.replaceChildren(swatch, info)
      }
    })
  }
