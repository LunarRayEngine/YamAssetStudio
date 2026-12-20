import type { Feature, Tool } from '../app/registry'
import { paint, register, rename } from '../editor/commands'
import { color } from '../rendering/colors'
import { el, panel, row, select, toggle } from '../ui/controls'
export const brushes: Feature = (app) => {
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
    palette = el('div', 'palette')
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
    ),
  )
  let previous: Map<number, string> | undefined,
    current = 0
  app.watch(() => {
    const { brushes } = s.asset,
      id = s.view.brush
    if (previous === brushes && current === id) return
    previous = brushes
    current = id
    list.replaceChildren(
      ...[...brushes.keys()]
        .sort((a, b) => a - b)
        .map((k) => new Option(k + ' · ' + brushes.get(k), String(k))),
    )
    list.value = String(id)
    name.value = brushes.get(id) ?? ''
    slots.forEach((b, i) => {
      toggle(b, id === i + 1)
      b.title = b.ariaLabel = i + 1 + ' ' + brushes.get(i + 1)
      b.textContent = String(i + 1)
    })
  })
}
