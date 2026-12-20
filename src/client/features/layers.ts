import type { Feature } from '../app/registry'
import { size, layerYSpans, cleanNum } from '../../shared/domain/model'
import { restructure, type Operation } from '../../shared/domain/layers'
import { fill } from '../editor/commands'
import { ask, el, numeric, panel, row, select } from '../ui/controls'
export const layers: Feature = (app) => {
  const { s } = app
  const list = select('Active layer', [], (i) => s.select(+i)),
    info = el('small'),
    x = numeric('Base X'),
    z = numeric('Base Z')
  const change = (label: string, op: Operation, message?: string) =>
    app.action(label, async () => {
      const edit = restructure(s.asset, s.view.active, op)
      if (!message || (await ask(message))) s.execute(() => edit)
    })
  list.size = 5
  list.className = 'layers'
  const up = app.action('↑', () => s.select(s.view.active + 1)),
    down = app.action('↓', () => s.select(s.view.active - 1)),
    del = change('Delete', 'delete', 'Delete layer and its extension fields?')
  app.ui.side.append(
    panel(
      'Layers',
      list,
      row(up, down, change('+ Layer', 'add'), change('Copy', 'copy'), del),
      info,
      row(
        app.action('Fill', () => s.execute(fill(s.view.brush))),
        app.action('Clear', () => s.execute(fill(0))),
        change('Reset', 'reset', 'Clear all cells and reset this grid?'),
      ),
      row(
        change('Subdivide ×2', 'subdivide'),
        change(
          'Coarsen ÷2',
          'coarsen',
          'Merge 2×2 blocks by dominant material and discard this layer’s deformations?',
        ),
      ),
    ),
    panel(
      'Base grid',
      row(
        'X',
        x,
        'Z',
        z,
        app.action('Apply', () =>
          s.execute((a, v) => restructure(a, v.active, [+x.value, +z.value])),
        ),
      ),
    ),
  )
  let revision = -1,
    index = -1,
    lastLayers: string[] = []
  app.watch(() => {
    const { active, hover } = s.view,
      { layers, base, brushes } = s.asset,
      l = layers[active]
    if (revision !== s.revision || index !== active) {
      if (x.dataset.base !== base.join() || !s.dirty) {
        x.value = String(base[0])
        z.value = String(base[1])
        x.dataset.base = base.join()
      }
      revision = s.revision
      index = active
      if (lastLayers.length !== layers.length || layers.some((l, i) => l.name !== lastLayers[i])) {
        lastLayers = layers.map((l) => l.name)
        list.replaceChildren(
          ...lastLayers.map((name, i) => new Option('Y' + i + ' · ' + name, String(i))).reverse(),
        )
      }
      list.value = String(active)
      up.disabled = active === layers.length - 1
      down.disabled = !active
      del.disabled = layers.length === 1
      const { spans, total } = layerYSpans(layers, base)
      info.textContent =
        size(l).join(' × ') +
        ' grid · ' +
        cleanNum(spans[active][2]) +
        (spans[active][2] === 1 ? ' unit high' : ' units high')
      app.ui.footer.textContent =
        [base[0], cleanNum(total), base[1]].join(' × ') +
        ' units · ' +
        layers.reduce(
          (n, l) => n + l.rows.reduce((r, row) => r + row.filter(Boolean).length, 0),
          0,
        ) +
        ' filled cells'
    }
    app.ui.footer.dataset.hover = hover
      ? 'X ' +
        hover.x +
        ' · Y ' +
        active +
        ' · Z ' +
        hover.z +
        ' · ' +
        (brushes.get(l.rows[hover.z]?.[hover.x]) ?? 'Empty')
      : 'Y ' + active
  })
}
