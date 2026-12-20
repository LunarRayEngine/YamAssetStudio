import { type Asset, type Layer, size } from '../domain/model'
import { writeRig } from './rig'
import { validateRig } from '../domain/rig'
function geometryYaml(layers: Layer[]) {
  const entries = layers.filter((l) => l.geometry?.size)
  if (!entries.length) return ''
  return (
    '\nCornerGeometry:\n' +
    entries
      .map(
        (l) =>
          '  ' +
          l.id +
          ':\n' +
          [...(l.geometry ?? [])]
            .sort(([a], [b]) => {
              const [ax, az] = a.split(',').map(Number),
                [bx, bz] = b.split(',').map(Number)
              return az - bz || ax - bx
            })
            .map(
              ([k, c]) =>
                '    ' +
                JSON.stringify(k) +
                ':\n      corners:\n' +
                c.map((p) => '        - [' + p.join(', ') + ']').join('\n'),
            )
            .join('\n'),
      )
      .join('\n') +
    '\n'
  )
}
export function serialize(asset: Asset) {
  validateRig(asset)
  const { layers, brushes, base, rig } = asset
  const ids = [...brushes.keys()].sort((a, b) => a - b)
  const width = ids.reduce((w, id) => Math.max(w, String(id).length), 2),
    pad = (n: number) => String(n).padStart(width, '0')
  return (
    'gridsize: [' +
    base.join(', ') +
    ']\n\nbrushes:\n  0: null\n' +
    ids.map((id) => '  ' + id + ': ' + JSON.stringify(brushes.get(id))).join('\n') +
    '\n\nLayers:\n' +
    layers
      .map(
        (l) =>
          '  ' +
          l.id +
          ':\n    name: ' +
          JSON.stringify(l.name) +
          '\n    gridsize: [' +
          size(l).join(', ') +
          ']\n    content: |\n' +
          l.rows.map((r) => '      ' + r.map(pad).join(':')).join('\n'),
      )
      .join('\n') +
    '\n' +
    geometryYaml(layers) +
    writeRig(rig)
  )
}
