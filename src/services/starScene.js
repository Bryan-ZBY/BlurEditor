import { Euler, Quaternion, Vector3 } from 'three'
import { starLayout } from './starMap.js'

export const overviewLimit = 3200

export function makeScene(list, edges) {
  const positions = starLayout(list)
  const points = list.map(node => ({
    node, position: positions.get(node.path), links: [],
    radius: Math.max(2, 6 - Math.log10(list.length) * 1.3) + Math.min(6, Math.sqrt(node.neighbors.size) * 1.5)
  }))
  const byPath = new Map(points.map(p => [p.node.path, p]))
  const arcs = []
  for (const link of edges) {
    const from = byPath.get(link.source.path), to = byPath.get(link.target.path)
    if (!from || !to) continue
    const arc = { from, to, both:link.target.outgoing.has(link.source.path) }
    arcs.push(arc)
    from.links.push(arc)
    to.links.push(arc)
  }
  return { points, byPath, arcs, labels:[], sprites:new Map() }
}

export function pickStar(scene, x, y) {
  let best = 17 ** 2
  let path
  for (const point of scene.points) {
    if (!point.visible) continue
    const d = (point.x - x) ** 2 + (point.y - y) ** 2
    if (d < best) { path = point.node.path; best = d }
  }
  return path ?? scene.labels.find(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)?.path
}

function circle(ctx, x, y, radius, fill, line, thickness=1) {
  ctx.beginPath()
  ctx.arc(x,y,radius,0,Math.PI*2)
  if (fill) { ctx.fillStyle=fill; ctx.fill() }
  if (line) { ctx.lineWidth=thickness; ctx.strokeStyle=line; ctx.stroke() }
}

function arc(ctx, {from:a,to:b,both}, bright) {
  const dx=b.x-a.x, dy=b.y-a.y
  if (Math.abs(dx)+Math.abs(dy)<3) return
  const cx=(a.x+b.x)/2 - dy*.075, cy=(a.y+b.y)/2 + dx*.075
  const color=a.node.group.color
  if (bright) {
    const ink=ctx.createLinearGradient(a.x,a.y,b.x,b.y)
    ink.addColorStop(0,color)
    ink.addColorStop(1,b.node.group.color)
    ctx.strokeStyle=ink
  } else ctx.strokeStyle=color
  ctx.lineWidth=bright ? 1.45 : .95
  ctx.beginPath()
  ctx.moveTo(a.x,a.y)
  ctx.quadraticCurveTo(cx,cy,b.x,b.y)
  ctx.stroke()
  if (!bright || Math.hypot(dx,dy)<65) return
  // Arrowheads along the curve indicate the link direction, including pairs
  // with a link back. The sidebar also exposes both directions as text.
  function arrow(t, sign) {
    const u=1-t
    const x=u*u*a.x + 2*t*u*cx + t*t*b.x, y=u*u*a.y + 2*t*u*cy + t*t*b.y
    const angle=Math.atan2((u*(cy-a.y)+t*(b.y-cy))*sign, (u*(cx-a.x)+t*(b.x-cx))*sign)
    ctx.beginPath()
    ctx.moveTo(x-7*Math.cos(angle-.48),y-7*Math.sin(angle-.48))
    ctx.lineTo(x,y)
    ctx.lineTo(x-7*Math.cos(angle+.48),y-7*Math.sin(angle+.48))
    ctx.stroke()
  }
  arrow(.64,1)
  if (both) arrow(.36,-1)
}

function label(ctx, scene, p, w, h, primary, matched) {
  const text = p.node.name.length>19 ? p.node.name.slice(0,18)+'…' : p.node.name
  ctx.font=(primary ? '600 14px ' : '13px ') + '"Segoe UI","Microsoft YaHei UI",sans-serif'
  const width=ctx.measureText(text).width+16
  const left=Math.max(4,Math.min(w-width-4,p.x-width/2))
  const right=left+width
  const gap=p.r+(primary ? 17 : 6)
  // Try above the star if its caption would hide a neighbour or a control.
  const top=[p.y+gap, p.y-gap-24].find(y=>{
    if (y<1 || y+24>h || (left<243 && y<58) || (right>w-210 && y+24>h-59)) return false
    if (scene.labels.some(l=>l.right+3>left && l.left<right+3 && l.bottom>y && l.top<y+24)) return false
    return scene.points.length>250 || !scene.points.some(q=>q!==p && q.visible &&
      q.x+q.r+2>left && q.x-q.r-2<right && q.y+q.r+2>y && q.y-q.r-2<y+24)
  })
  if (top==null) return
  const bottom=top+24
  scene.labels.push({left,top,right,bottom,path:p.node.path})
  ctx.fillStyle=primary?'#151b35ed':'#080e20cf'
  ctx.beginPath()
  ctx.roundRect(left,top,width,24,7)
  ctx.fill()
  if (primary) {
    ctx.strokeStyle=p.node.group.color+'88'
    ctx.lineWidth=1
    ctx.stroke()
  }
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillStyle=primary ? '#fff' : matched ? p.node.group.color : '#e0e6fb'
  ctx.fillText(text,left+width/2,top+12.5)
}

// Reuse the same tiny sprite for thousands of background documents. Keep
// selected, matching and adjacent stars individually drawn in the foreground.
function sprite(scene, color) {
  if (!scene.sprites.has(color)) {
    const image=document.createElement('canvas')
    image.width=image.height=24
    const ctx=image.getContext('2d')
    circle(ctx,12,12,12,color)
    circle(ctx,11,10,6,'#ffffff99')
    scene.sprites.set(color,image)
  }
  return scene.sprites.get(color)
}

export function drawScene(ctx, scene, size, camera, selected, hover, matches, moving=false) {
  const {width:w,height:h}=size
  const {points,arcs,byPath}=scene
  const focus=byPath.get(hover || selected)
  const rotation=new Quaternion().setFromEuler(new Euler(camera.pitch,camera.yaw,0,'YXZ'))
  const v=new Vector3()
  // Reserve a margin for labels and controls. Camera coordinates are in
  // world units so the same selection survives a window resize.
  const sx=Math.max(70,w*.42), sy=Math.max(60,h*.395)
  const crowded=points.length>400
  ctx.clearRect(0,0,w,h)
  for (const p of points) {
    v.copy(p.position).sub(camera).applyQuaternion(rotation)
    const perspective=4.8/(4.8-v.z)
    p.x=w/2 + camera.panX + v.x*sx*camera.zoom*perspective
    p.y=h/2 + camera.panY + v.y*sy*camera.zoom*perspective
    p.r=Math.max(1.5, p.radius * perspective * Math.min(1.35,Math.sqrt(camera.zoom)))
    p.active=p===focus
    p.match=matches?.has(p.node.path)
    p.related=focus?.node.neighbors.has(p.node.path)
    p.visible=p.x>=0 && p.x<=w && p.y>=0 && p.y<=h
    p.dim=matches ? !p.match : hover && !p.active && !p.related
  }

  // Bound the background web in very dense repositories. Incident links
  // of the current node are drawn separately, even beyond the overview limit.
  let count=0
  const budget=moving && crowded ? 800 : overviewLimit
  const stride=Math.max(1,arcs.length/budget)
  for (let i=0;i<arcs.length;i+=stride) {
    const a=arcs[Math.floor(i)]
    if (a.from.active || a.to.active || (!a.from.visible && !a.to.visible)) continue
    if (count++ >= budget) break
    ctx.globalAlpha=a.from.dim || a.to.dim ? .065 : crowded ? .13 : .39
    arc(ctx,a,false)
  }
  for (const a of focus?.links || []) {
    ctx.globalAlpha=matches && !a.from.match && !a.to.match ? .12 : .81
    arc(ctx,a,true)
  }

  function star(p) {
    const {x,y,r,node}=p
    const color=node.group.color
    ctx.globalAlpha=p.dim ? .31 : 1
    if (crowded && !p.active && !p.related && !p.match && node.path!==selected &&
        (scene.sprites.size<256 || scene.sprites.has(color))) {
      ctx.drawImage(sprite(scene,color),x-r,y-r,r*2,r*2)
      return
    }
    if (!crowded || p.active || (p.match && matches.size<250) || (p.related && focus.links.length<250)) {
      const halo=ctx.createRadialGradient(x,y,0,x,y,r*(p.active ? 6 : 4))
      halo.addColorStop(0,color+'b5')
      halo.addColorStop(.33,color+'44')
      halo.addColorStop(1,color+'00')
      circle(ctx,x,y,r*(p.active ? 6 : 4),halo)
    }
    circle(ctx,x,y,r,color)
    if (r>3) circle(ctx,x-r*.12,y-r*.16,r*.54,'#ffffffc4')
    if (p.active || p.match || p.node.path===selected) {
      circle(ctx,x,y,r+5,null,color,1.45)
      if (p.active) {
        circle(ctx,x,y,r+11,null,color+'66')
        for (let i=0;i<4;i++) {
          const t=i*Math.PI/2
          circle(ctx,x+(r+11)*Math.cos(t),y+(r+11)*Math.sin(t),1.5,'#fff')
        }
      }
    }
  }
  for (const p of points) if (p.visible && p!==focus) star(p)
  if (focus?.visible) star(focus)
  ctx.globalAlpha=1
  scene.labels.length=0
  if (focus?.visible && !focus.dim) label(ctx,scene,focus,w,h,true,false)
  const limit=Math.min(52,Math.max(7,w*h/11000))
  for (const priority of [true,false]) {
    for (const p of points) {
      if (scene.labels.length>=limit) break
      if (p===focus || !p.visible || p.dim || !!(p.related || p.match)!==priority) continue
      label(ctx,scene,p,w,h,false,p.match)
    }
  }
}
