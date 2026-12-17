import { Euler, Quaternion, Vector3 } from 'three'

// A small perspective scene. Project the curved leaves into vector paths so
// the book also works in WebViews without a hardware WebGL context.
// Extra canvas space lets a raised page extend above the resting book.
export const width = 336, height = 218, bleed = 40
const pi = Math.PI
const palettes = [
  ['#c9c8ff','#9693f5','#6662ce','#ffb269'],
  ['#b4e9ec','#66c2ca','#237b93','#ffc374'],
  ['#fdd9c1','#ef9b91','#b15779','#ffdf85'],
  ['#c8e0f9','#83adeb','#4d65af','#ffd296']
]

const jadePalettes = [
  ['#e7e2d8','#b6afa4','#645e59','#c69955'],
  ['#eee6d7','#b3a99e','#70635c','#d59255']
]

export function drawBook(ctx, page, tiltX, tiltY, turn, theme) {
  const jade = theme === 'whitejade' || theme === 'inkstone'
  const colors = jade ? jadePalettes : palettes
  const [sky, middle, ink, gold] = colors[page % colors.length]
  const coverFill = jade ? ['#484446','#93897b'] : ['#463bac','#8478f9']
  const coverEdge = jade ? ['#383539','#c9b28d'] : ['#393284','#ada7ff']
  const paperShadow = jade ? '#c3bcb3' : '#b9b5d4'
  const paperEdge = jade ? '#e9e5dd' : '#dedbef'
  const pageEdges = jade ? [paperShadow, paperEdge, '#a39b92'] : ['#bdb7d9', '#e3dff1', '#a29bbf']
  const lineInk = jade ? '#aaa49d' : '#aaa6bf'
  const rotation = new Quaternion().setFromEuler(new Euler(.81 + tiltY * .09, -.30 + tiltX * .17, -.06, 'XYZ'))
  const v = new Vector3()
  function project(x, y, z) {
    v.set(x, y, z).applyQuaternion(rotation)
    const scale = 640 / (640 - v.z)
    return [169 + v.x * scale, 104 - v.y * scale]
  }
  function path(points, fill, stroke, size = 1) {
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = size
      ctx.stroke()
    }
  }
  function gradient(start, end, stops) {
    const g = ctx.createLinearGradient(...start, ...end)
    for (const [at, color] of stops) g.addColorStop(at, color)
    return g
  }
  function sample(fn, start = 0, end = 1, n = 16) {
    return Array.from({ length:n + 1 }, (_, i) => fn(start + (end - start) * i / n))
  }
  const strip = (point, a, b, top, bottom) => [
    ...sample(t => point(t, top), a, b), ...sample(t => point(t, bottom), b, a)
  ]
  ctx.clearRect(0, -bleed, width, height + bleed * 2)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.save()
  ctx.translate(166, 157)
  ctx.rotate(.14)
  ctx.scale(1, .32)
  const shadow = ctx.createRadialGradient(0, 0, 15, 0, 0, 136)
  shadow.addColorStop(0, '#17133388')
  shadow.addColorStop(1, '#17133300')
  ctx.fillStyle = shadow
  ctx.fillRect(-136, -136, 272, 272)
  ctx.restore()

  // Board, linen binding, and the fore edges of the stacked paper.
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 2; layer++) {
      const cover = (u, w) => project(side * u * 115, -17 + layer * 5 + u * 7, (w - .5) * 151)
      path(strip(cover, 0, 1, 0, 1), coverFill[layer], coverEdge[layer], 2.5)
    }
    for (let layer = 0; layer < 6; layer++) {
      const edge = (u, w) => project(side * u * (110 - layer * .7),
        -11 + layer * 2 + u * 8 + (5 + layer * 1.5) * Math.sin(pi * u), (w - .5) * 142)
      path(strip(edge, 0, 1, 0, 1), pageEdges[layer % 2], pageEdges[2], .45)
    }
  }
  for (const side of [-1, 1]) {
    const point = (u, w) => project(side * u * 106, u * 9 + 16 * Math.sin(u * pi), (w - .5) * 142)
    const paper = gradient(point(0, .5), point(1, .5), [
      [0, paperShadow], [.08, jade ? paperEdge : '#dfddee'], [.32, '#fffefb'],
      [.74, jade ? '#faf7f1' : side < 0 ? '#f0effd' : '#faf9ff'], [1, paperEdge]
    ])
    path(strip(point, 0, 1, 0, 1), paper, '#fcfbff', .8)
    const rule = (start, end, w, color, weight) =>
      path(sample(u => point(u, w), start, end, 9), null, color, weight)
    if (side < 0) {
      path(strip(point, .16, .86, .17, .66),
        gradient(point(.5,.17),point(.5,.66),[[0,sky],[1,'#fff9ed']]))
      path(sample(t => point(.37 + .083 * Math.cos(t), .31 + .062 * Math.sin(t)), 0, pi * 2, 28), gold)
      for (const [y, color, phase] of [[.46, middle, .6], [.55, ink, 3]]) {
        path([...sample(u => point(u, y + .062 * Math.sin(9 * u + phase + page) + .02 * Math.cos(16 * u)), .16, .86),
          ...sample(u => point(u,.66), .86, .16)], color)
      }
      rule(.17, .85, .74, jade ? '#948d86' : '#8e8aa9', 1.8)
      rule(.39, .85, .80, jade ? '#b5afa5' : '#b5b0c7', 1.8)
    } else {
      rule(.15, .62, .2, ink, 5)
      for (let i = 0; i < 8; i++) {
        rule(.15, [.8, .86, .76, .58, .83, .76, .84, .5][i], .31 + i * .064 + (i > 3 ? .055 : 0), lineInk, 1.8)
      }
      const ribbon = (u, w) => {
        const fall = Math.max(0, w - 1)
        return project(u * 106, u * 9 + 16 * Math.sin(u * pi) + 1 - fall * 144, (w - .5) * 142 + fall * 18)
      }
      path([ribbon(.22,.89), ribbon(.35,.89), ribbon(.35,1.18), ribbon(.285,1.135), ribbon(.22,1.18)],
        gradient(ribbon(.22,.95),ribbon(.22,1.15),jade
          ? [[0,'#d7ad61'],[.27,'#ffe1a8'],[.4,'#a36a31'],[1,'#cf994c']]
          : [[0,'#ffba59'],[.27,'#ffce85'],[.4,'#e8793d'],[1,'#ffa650']]))
    }
  }
  if (turn) {
    // Turn each leaf around its binding with a small curl at the free edge.
    const t = Math.abs(turn)
    const leaf = (u, w) => {
      const angle = pi * t - Math.sin(pi * t) * u * (.29 + .2 * w)
      return project(Math.sign(turn) * 106 * u * Math.cos(angle),
        9 * u + 16 * Math.sin(pi * u) + 106 * u * Math.sin(angle), (w - .5) * 142)
    }
    path(strip(leaf, 0, 1, 0, 1), gradient(leaf(0,.5), leaf(1,.5), [[0,jade ? paperShadow : '#bdb7dd'],[.5,'#fff'],[1,jade ? paperEdge : '#e9e6fb']]), '#fefbff')
    for (let i = 0; i < 8; i++) path(sample(u => leaf(u,.2 + i * .08),.16,.83), null, jade ? lineInk : '#bbb8d2', 1.7)
  }
}
