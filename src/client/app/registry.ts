import type { Session } from '../editor/session'
import type { Viewport } from '../rendering/viewport'
import type { Point } from '../rendering/projection'
import { button, toggle } from '../ui/controls'
export interface Tool {
  navigation?: boolean
  hover?(p: Point): void
  start(p: Point, e: PointerEvent): ((p: Point) => void) | void
}
export interface Layout {
  header: HTMLElement
  scene: HTMLElement
  side: HTMLElement
  nav: HTMLElement
  footer: HTMLElement
  status: HTMLElement
  canvas: HTMLCanvasElement
}
export type Feature = (app: Registry) => void
export class Registry {
  private actions = new Map<string, () => unknown>()
  private keys = new Map<string, string>()
  tools = new Map<string, Tool>()
  dragging = false
  constructor(
    readonly s: Session,
    readonly ui: Layout,
    readonly vp: Viewport,
    readonly signal: AbortSignal,
  ) {
    document.addEventListener(
      'keydown',
      (e) => {
        if (document.querySelector('dialog[open]') || this.dragging || e.altKey) return
        const ctrl = e.ctrlKey || e.metaKey
        if (
          !ctrl &&
          e.target instanceof HTMLElement &&
          ['SELECT', 'INPUT', 'TEXTAREA'].includes(e.target.tagName)
        )
          return
        const key = (ctrl ? 'ctrl+' : '') + (e.shiftKey ? 'shift+' : '') + e.key.toLowerCase()
        const id = this.keys.get(key)
        if (id) {
          e.preventDefault()
          this.run(id)
        }
      },
      { signal },
    )
  }
  report = (error: unknown) => {
    this.ui.status.textContent = error instanceof Error ? error.message : String(error)
  }
  run(id: string) {
    try {
      this.report('')
      Promise.resolve(this.actions.get(id)?.()).catch(this.report)
    } catch (e) {
      this.report(e)
    }
  }
  action(label: string, fn: () => unknown, key?: string, id = label) {
    if (this.actions.has(id) || (key && this.keys.has(key))) throw Error('Duplicate action ' + id)
    this.actions.set(id, fn)
    if (key) this.keys.set(key, id)
    return button(label, () => this.run(id), label + (key ? ' (' + key + ')' : ''))
  }
  watch(fn: () => void) {
    this.s.subscribe(fn, this.signal)
    fn()
  }
  mode(id: string) {
    const v = this.s.view
    if (!this.tools.get(id)?.navigation) {
      if (id !== v.lastEdit) v.selection = null
      v.lastEdit = id
    }
    if (!this.tools.get(id)?.navigation) {
      v.playing = v.preview = false
      if (id !== 'groups') {
        v.hidden.clear()
        v.selected.clear()
        v.solo = ''
      }
    }
    v.mode = id
    v.hover = v.geoHover = null
    this.ui.canvas.style.cursor = this.tools.get(id)?.navigation ? 'grab' : 'crosshair'
    this.s.notify('scene')
  }
  tool(id: string, label: string, tool: Tool, key?: string) {
    if (this.tools.has(id)) throw Error('Duplicate tool ' + id)
    this.tools.set(id, tool)
    const b = this.action(label, () => this.mode(id), key)
    this.watch(() => toggle(b, this.s.view.mode === id))
    return b
  }
}
