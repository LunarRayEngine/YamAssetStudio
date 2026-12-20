const quickColors = [
  '#76a565',
  '#936244',
  '#929faf',
  '#d18b45',
  '#e7cc8c',
  '#70513c',
  '#429bd1',
  '#df4f32',
]
export function color(id: number) {
  if (id <= 8) return quickColors[id - 1]
  return 'hsl(' + Math.round((id * 137.507764) % 360) + ' 62% 55%)'
}
export function shading(id: number, light: number) {
  const factors = [1.22, 0.91, 0.72],
    f = factors[light]
  if (id <= 8) {
    const n = parseInt(quickColors[id - 1].slice(1), 16)
    return (
      'rgb(' +
      [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * f))).join(',') +
      ')'
    )
  }
  return 'hsl(' + Math.round((id * 137.507764) % 360) + ' 62% ' + Math.round(55 * f) + '%)'
}
