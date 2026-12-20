import type { Feature, Tool } from '../app/registry'
import { cellCorners, DEFAULT_CORNERS } from '../../shared/domain/geometry'
import { selectionAxis } from '../editor/session'
import { deform } from '../editor/commands'
import { row, select, floating, el } from '../ui/controls'
export const geometry: Feature = (app) => {
  const { s, vp } = app
  const body = floating(app.ui.scene, 'Geometry', app.signal)
  const tool: Tool = {
    hover(p) {
      s.view.geoHover = vp.hit(p)
      s.notify('overlay')
    },
    start(start, e) {
      const v = s.view,
        sel = (v.selection = e.button === 0 ? vp.hit(start) : null)
      if (!sel) return
      const { axis, sign } = selectionAxis(sel, v.axis),
        projection = vp.projection(),
        a = projection.axisScreen(sel, axis, sign),
        len = a.x * a.x + a.y * a.y
      const original = cellCorners(s.asset.layers[sel.y], sel.x, sel.z)
      let last = 0
      return (p) => {
        const dx = p.x - start.x,
          dy = p.y - start.y
        let d = len > 9 ? (dx * a.x + dy * a.y) / len : -dy / Math.max(12, projection.scale)
        if (v.snap) d = Math.round(d / v.snap) * v.snap
        if (last !== d) {
          s.execute(deform(sel, original, axis, sign * d))
          app.report('')
          last = d
        }
      }
    },
  }
  const axis = select(
    'Axis',
    [
      ['normal', 'Face axis'],
      ['0', 'X'],
      ['1', 'Y'],
      ['2', 'Z'],
    ],
    (x) => {
      s.view.axis = x
      s.notify('overlay')
    },
  )
  const snap = select(
    'Snap',
    [
      ['0.125', '⅛'],
      ['0.25', '¼'],
      ['0.5', '½'],
      ['1', '1'],
      ['0', 'Off'],
    ],
    (x) => (s.view.snap = +x),
  )
  const actions = ['Push', 'Pull', 'Reset cell'].map((label, i) =>
    app.action(label, () => {
      const v = s.view,
        h = v.selection
      if (!h) return
      const a = selectionAxis(h, v.axis)
      s.execute(
        deform(
          h,
          i === 2 ? DEFAULT_CORNERS : cellCorners(s.asset.layers[h.y], h.x, h.z),
          a.axis,
          [-1, 1, 0][i] * a.sign * (v.snap || 0.125),
        ),
      )
    }),
  )
  const hint = el('small')
  body.append(
    row(...['Vertex', 'Edge', 'Face'].map((label) => app.tool(label.toLowerCase(), label, tool))),
    row(axis, 'Snap', snap),
    row(...actions),
    hint,
  )
  app.watch(() => {
    const v = s.view,
      h = v.selection
    body.parentElement!.hidden = v.lastEdit === 'groups' || v.preview
    axis.value = v.axis
    snap.value = String(v.snap)
    for (const b of actions) b.disabled = !h || app.tools.get(v.mode) !== tool
    hint.textContent = h
      ? h.ids.length + ' selected · drag to deform'
      : 'Select a visible surface to deform'
  })
}
