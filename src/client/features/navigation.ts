import type { Feature, Tool } from '../app/registry'
import { camera } from '../editor/session'
import { row, toggle } from '../ui/controls'
export const navigation: Feature = (app) => {
  const {
    s,
    ui: { nav, canvas },
  } = app
  function update() {
    s.view.hover = s.view.geoHover = null
    s.notify()
  }
  const drag = (pan: boolean): Tool => ({
    navigation: true,
    start(last) {
      return (p) => {
        const c = s.view.camera,
          dx = p.x - last.x,
          dy = p.y - last.y
        last = p
        if (pan) {
          c.panX += dx
          c.panY += dy
        } else {
          c.yaw += dx * 0.012
          c.pitch = Math.max(0.18, Math.min(Math.PI / 2, c.pitch + dy * 0.009))
        }
        update()
      }
    },
  })
  function zoom(f: number) {
    const c = s.view.camera
    c.zoom = Math.max(0.35, Math.min(5, c.zoom * f))
    update()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.001))
  }
  nav.append(
    row(
      app.action('Edit', () => app.mode(s.view.lastEdit), 'e'),
      app.tool('pan', 'Pan', drag(true), 'h'),
      app.tool('orbit', 'Orbit', drag(false), 'r'),
    ),
    row(
      app.action('↶', () => {
        s.view.camera.yaw -= Math.PI / 4
        update()
      }),
      app.action('↷', () => {
        s.view.camera.yaw += Math.PI / 4
        update()
      }),
      app.action('−', () => zoom(1 / 1.2)),
      app.action('+', () => zoom(1.2)),
      app.action('Fit', () => {
        s.view.camera = camera()
        update()
      }),
      app.action(
        'Origin',
        () => {
          const c = s.view.camera
          c.origin = true
          c.panX = c.panY = 0
          s.view.world = true
          update()
        },
        'o',
      ),
      app.action('Top', () => {
        s.view.camera = { ...camera(), pitch: Math.PI / 2, yaw: 0 }
        s.view.showGrid = true
        update()
      }),
    ),
  )
  const visibility = row()
  nav.append(visibility)
  for (const [k, label] of [
    ['ghost', 'Ghost above'],
    ['isolated', 'Isolate'],
    ['showGrid', 'Grid'],
    ['world', 'World'],
  ] as const) {
    const b = app.action(label, () => {
      s.view[k] = !s.view[k]
      update()
    })
    app.watch(() => toggle(b, s.view[k]))
    visibility.append(b)
  }
}
