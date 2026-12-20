import type { Scene } from './projection'
// Sample each bilinear patch more densely as its diagonal midpoint error increases.
export function* triangles(
  q: number[][],
  { si, co, sp, cp }: Pick<Scene, 'si' | 'co' | 'sp' | 'cp'>,
) {
  const lerp3 = (a: number[], b: number[], t: number) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
  const [A, B, C, D] = q,
    warp =
      Math.hypot(A[0] - B[0] + C[0] - D[0], A[1] - B[1] + C[1] - D[1], A[2] - B[2] + C[2] - D[2]) *
      0.25
  const seg = warp <= 1e-5 ? 1 : warp > 0.08 ? 4 : 2,
    pt = (u: number, v: number) => lerp3(lerp3(A, B, u), lerp3(D, C, u), v)
  for (let iu = 0; iu < seg; iu++)
    for (let iv = 0; iv < seg; iv++) {
      const u0 = iu / seg,
        u1 = (iu + 1) / seg,
        v0 = iv / seg,
        v1 = (iv + 1) / seg
      const sub = [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)]
      for (const ids of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const a = sub[ids[0]],
          b = sub[ids[1]],
          c = sub[ids[2]],
          u = b.map((v, k) => v - a[k]),
          v = c.map((v, k) => v - a[k])
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        if (n[0] * si * cp + n[1] * sp + n[2] * co * cp <= 1e-9) continue
        yield [a, b, c]
      }
    }
}
