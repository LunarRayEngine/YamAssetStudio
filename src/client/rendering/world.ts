import type { Point, Scene } from './projection'
type Context = CanvasRenderingContext2D
const colors = ['#ff7479', '#87e192', '#76aeff']
function line(ctx: Context, a: Point, b: Point, color: string, width = 1) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}
export function ground(ctx: Context, { P, W, H, scale, sp }: Scene) {
  const center = P(0, 0, 0)
  const radius = Math.ceil(
    Math.hypot(W + Math.abs(center.x), H + Math.abs(center.y)) / (scale * sp),
  )
  const step = 2 ** Math.max(0, Math.ceil(Math.log2(6 / (scale * sp))))
  const span = Math.ceil(radius / step) * step
  ctx.save()
  for (let i = -span; i <= span; i += step) {
    if (!i) continue
    const color = i % (step * 4) === 0 ? '#91a8c13b' : '#91a8c11c'
    line(ctx, P(i, 0, -span), P(i, 0, span), color)
    line(ctx, P(-span, 0, i), P(span, 0, i), color)
  }
  line(ctx, P(-span, 0, 0), P(span, 0, 0), colors[0] + '99', 1.3)
  line(ctx, P(0, -span, 0), P(0, span, 0), colors[1] + '80', 1.3)
  line(ctx, P(0, 0, -span), P(0, 0, span), colors[2] + '99', 1.3)
  ctx.restore()
}
function label(ctx: Context, p: Point, text: string, color: string) {
  ctx.font = '600 11px Segoe UI, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#11151dee'
  ctx.strokeText(text, p.x, p.y)
  ctx.fillStyle = color
  ctx.fillText(text, p.x, p.y)
}
export function axesAtOrigin(ctx: Context, { P }: Scene) {
  ctx.save()
  const o = P(0, 0, 0)
  for (const [i, p] of [P(3, 0, 0), P(0, 3, 0), P(0, 0, 3)].entries()) {
    const len = Math.hypot(p.x - o.x, p.y - o.y)
    if (len < 6) continue
    const x = (p.x - o.x) / len,
      y = (p.y - o.y) / len,
      color = colors[i]
    const at = (u: number, v = 0) => ({ x: o.x + x * u - y * v, y: o.y + y * u + x * v })
    line(ctx, o, p, '#11151dbb', 4.5)
    line(ctx, o, p, color, 2.5)
    for (let n = 1; n < 3; n++) line(ctx, at((n * len) / 3, -3), at((n * len) / 3, 3), color, 2)
    for (const side of [-1, 1]) line(ctx, p, at(len - 6, side * 3), color, 2)
    label(ctx, at(len + 19), 'XYZ'[i] + (len >= 42 ? ' 3u' : ''), color)
  }
  ctx.beginPath()
  ctx.arc(o.x, o.y, 4, 0, 2 * Math.PI)
  ctx.fillStyle = 'white'
  ctx.fill()
  ctx.strokeStyle = '#101419'
  ctx.lineWidth = 1.5
  ctx.stroke()
  label(ctx, { x: o.x, y: o.y + 15 }, '0, 0, 0', '#fff')
  ctx.restore()
}
export function pivotMark(ctx: Context, p: Point) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2)
  ctx.strokeStyle = '#14171c'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.strokeStyle = '#ffca6f'
  ctx.lineWidth = 2
  ctx.stroke()
  label(ctx, { x: p.x + 24, y: p.y - 14 }, 'Pivot', '#ffca6f')
  ctx.restore()
}
