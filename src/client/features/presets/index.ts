import { type Grid, type Asset, type Layer, defaultBrushes } from '../../../shared/domain/model'
import type { Preset } from './shapes'
import { pagoda } from './pagoda'
import { cathedral } from './cathedral'
import { citadel } from './citadel'
import { gate } from './gate'
import { starship } from './starship'
export const presets: Record<string, Preset> = { pagoda, cathedral, citadel, gate, starship }
export function generate(key: string): Asset {
  const p = presets[key],
    base: Grid = [...p.base],
    brushes = defaultBrushes()
  const layers: Layer[] = Array.from({ length: p.height }, (_, y) => {
    const f = p.scales ? p.scales[y] : p.high?.includes(y) ? 2 : 1,
      w = Math.round(base[0] * f),
      d = Math.round(base[1] * f)
    return {
      id: 'layer_' + y,
      name: p.labels[y] || 'Ring course ' + y,
      rows: Array.from({ length: d }, (_, z) =>
        Array.from({ length: w }, (_, x) =>
          p.shape((x + 0.5) / f - base[0] / 2, (z + 0.5) / f - base[1] / 2, y),
        ),
      ),
    }
  })
  if (p.decorate) p.decorate(layers, base, brushes)
  return { layers, base, brushes }
}
