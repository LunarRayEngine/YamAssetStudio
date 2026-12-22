import { type Asset, type Cell, blank } from '../../shared/domain/model'
import { FACE_DEFS } from '../../shared/domain/geometry'
import { validateRig } from '../../shared/domain/rig'
import type { MaterialPalette, MaterialVariantName } from '../palette/format'
export interface Handle extends Cell {
  y: number
  face: number
  ids: number[]
}
export const camera = () => ({ origin: false, yaw: -0.65, pitch: 0.53, zoom: 1, panX: 0, panY: 0 })
export const initialView = () => ({
  camera: camera(),
  active: 0,
  ghost: true,
  isolated: false,
  showGrid: true,
  world: true,
  group: '',
  selected: new Set<string>(),
  hidden: new Set<string>(),
  solo: '',
  clip: '',
  time: 0,
  preview: false,
  playing: false,
  mode: 'paint',
  lastEdit: 'paint',
  brush: 3,
  axis: 'normal',
  snap: 0.125,
  materialVariant: 'inactive' as MaterialVariantName,
})
export interface View extends ReturnType<typeof initialView> {
  hover?: (Cell & { face?: number }) | null
  geoHover?: Handle | null
  selection?: Handle | null
}
export function selectionAxis(sel: Handle, axis: string) {
  return axis === 'normal'
    ? { axis: FACE_DEFS[sel.face].axis, sign: FACE_DEFS[sel.face].sign }
    : { axis: Number(axis), sign: 1 }
}

export type Change = 'scene' | 'overlay' | 'document' | 'saved' | 'controls'
export interface Edit {
  asset: Asset
  index?: number
  brush?: number
}
export type Command = (asset: Asset, view: Readonly<View>) => Edit | undefined
export class Session {
  private current = blank()
  get asset() {
    return this.current
  }
  path = ''
  name = 'Untitled'
  dirty = false
  revision = 0
  palette: MaterialPalette | null = null
  paletteRevision = 0
  view: View = initialView()
  private listeners = new Set<(change: Change) => void>()
  subscribe(fn: (change: Change) => void, signal: AbortSignal) {
    this.listeners.add(fn)
    signal.addEventListener('abort', () => this.listeners.delete(fn))
  }
  notify(change: Change = 'scene') {
    for (const fn of this.listeners) fn(change)
  }
  setPalette(palette: MaterialPalette | null) {
    this.palette = palette
    this.paletteRevision++
    this.notify('scene')
  }
  replace(asset: Asset, name: string, path = '', dirty = false) {
    const materialVariant = this.view.materialVariant
    this.current = asset
    this.name = name
    this.path = path
    this.dirty = dirty
    this.revision++
    this.view = {
      ...initialView(),
      active: asset.layers.length - 1,
      showGrid: !path && !dirty,
      materialVariant,
    }
    this.notify('document')
  }
  select(index: number) {
    if (!this.asset.layers[index]) return
    Object.assign(this.view, {
      active: index,
      hover: null,
      selection: null,
      geoHover: null,
      showGrid: true,
    })
    this.notify()
  }
  execute(command: Command) {
    const edit = command(this.asset, this.view)
    if (!edit) return
    validateRig(edit.asset)
    if (edit.index !== undefined) this.view.selected.clear()
    this.current = edit.asset
    this.dirty = true
    this.revision++
    if (edit.index !== undefined)
      Object.assign(this.view, {
        active: edit.index,
        hover: null,
        selection: null,
        geoHover: null,
        showGrid: true,
      })
    if (edit.brush) this.view.brush = edit.brush
    this.notify('document')
  }
}
