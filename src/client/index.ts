import { decorate } from './ui/icons'
import './ui/theme.css'
import './ui/layout.css'
import { el, row } from './ui/controls'
import { Registry } from './app/registry'
import { Session } from './editor/session'
import { viewport } from './rendering/viewport'
import { desktop } from './platform/desktop'
import { pointers } from './app/pointer'
import { documents } from './features/documents'
import { navigation } from './features/navigation'
import { layers } from './features/layers'
import { geometry } from './features/geometry'
import { brushes } from './features/brushes'
import { groups } from './features/groups'
import { timeline } from './features/timeline'
function mount(root: HTMLElement) {
  const scope = new AbortController(),
    s = new Session()
  const header = el('header'),
    scene = el('div', 'scene'),
    side = el('aside'),
    nav = el('nav'),
    footer = el('span'),
    status = el('output'),
    canvas = el('canvas'),
    axes = el('canvas', 'axes')
  canvas.tabIndex = 0
  canvas.ariaLabel = 'Voxel viewport'
  axes.width = axes.height = 60
  scene.append(canvas, axes)
  root.append(header, nav, scene, side, row(footer, status))
  const app = new Registry(
    s,
    { header, scene, side, nav, footer, status, canvas },
    viewport(canvas, axes, s, scope.signal),
    scope.signal,
  )
  const files = desktop()
  for (const feature of [
    documents(files),
    navigation,
    layers,
    brushes(files),
    geometry,
    groups,
    timeline,
    pointers,
  ])
    feature(app)
  decorate(root)
  window.addEventListener(
    'pagehide',
    () => {
      scope.abort()
      root.replaceChildren()
    },
    { once: true },
  )
}
mount(document.querySelector('main')!)
