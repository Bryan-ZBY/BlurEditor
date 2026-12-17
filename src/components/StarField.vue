<template>
  <div ref="sky" class="sky">
    <canvas ref="dust" aria-hidden="true"/>
    <canvas ref="canvas" class="stars" tabindex="0" role="group"
      aria-label="文档星图画布，用方向键切换文档，回车打开，空格预览"
      :style="{cursor:drag ? 'grabbing' : hover ? 'pointer' : 'grab'}"
      @pointerdown="press" @pointermove="move" @pointerup="release"
      @pointerleave="hover=null" @lostpointercapture="drag=null"
      @wheel.prevent.stop="wheel" @keydown="key"/>
    <slot/>
    <div class="controls">
      <button title="缩小" aria-label="缩小星图" @click="zoom(1/1.3)"><Minus/></button>
      <button class="ratio" title="重置视角" aria-label="重置视角" @click="reset">{{percent}}%</button>
      <button title="放大" aria-label="放大星图" @click="zoom(1.3)"><Plus/></button>
      <button title="定位所选文档" aria-label="定位所选文档" @click="center(selected,true)"><LocateFixed/></button>
      <button title="显示全图" aria-label="适应画布" @click="reset"><Maximize/></button>
    </div>
    <div class="instructions">拖动旋转　滚轮缩放　Shift + 拖动平移</div>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, shallowRef, ref, watch } from 'vue'
import { LocateFixed, Minus, Plus, Maximize } from '@lucide/vue'
import { drawScene, makeScene, pickStar } from '../services/starScene.js'

const props=defineProps({ list:Array, edges:Array, selected:String, matches:Set })
const emit=defineEmits(['select','open','preview'])
const sky=ref(null), canvas=ref(null), dust=ref(null), percent=ref(100)
const hover=ref(null), drag=shallowRef(null)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const initial={x:0,y:0,z:0,panX:0,panY:0,pitch:0,yaw:0,zoom:1}
const camera={...initial}, target={...initial}
let scene, size, frame, last, resize

function request() {
  if (!frame && size) frame=requestAnimationFrame(paint)
}
function paint(now) {
  frame=null
  const alpha=reduced.matches || drag.value ? 1 : 1-Math.exp(-Math.min(60,now-(last ?? now-16))/68)
  last=now
  let moving=false
  for (const k of Object.keys(target)) {
    const delta=target[k]-camera[k]
    if (Math.abs(delta)<(k.startsWith('pan') ? .1 : .0008) || alpha===1) camera[k]=target[k]
    else { camera[k]+=delta*alpha; moving=true }
  }
  drawScene(canvas.value.getContext('2d'),scene,size,camera,props.selected,hover.value,props.matches,
    moving || drag.value?.moved)
  if (moving) request()
  else last=null
}
function reset() {
  Object.assign(target,initial)
  percent.value=100
  hover.value=null
  request()
}
function center(path,exact=false) {
  const p=scene.byPath.get(path)?.position
  if (!p) return
  // In a small graph retain the surrounding documents when changing selection.
  const wide=!exact && props.list.length<=10 && target.zoom<=1.1
  const weight=wide ? .52 : 1
  Object.assign(target,{x:p.x*weight,y:p.y*weight,z:p.z*weight,panX:0,panY:0,
    zoom:Math.max(wide ? 1.05 : 1.22,target.zoom)})
  percent.value=Math.round(target.zoom*100)
  hover.value=null
  request()
}
function zoom(factor,x=0,y=0) {
  const next=Math.min(12,Math.max(.45,target.zoom*factor))
  const scale=next/target.zoom
  target.panX=x+(target.panX-x)*scale
  target.panY=y+(target.panY-y)*scale
  target.zoom=next
  percent.value=Math.round(next*100)
  hover.value=null
  request()
}
function wheel(e) {
  const scale=e.deltaMode ? .06 : .0014
  zoom(Math.exp(-Math.max(-.5,Math.min(.5,e.deltaY*scale))),e.offsetX-size.width/2,e.offsetY-size.height/2)
}
function press(e) {
  if (e.button!==0 || !e.isPrimary) return
  canvas.value.setPointerCapture(e.pointerId)
  Object.assign(target,camera)
  percent.value=Math.round(target.zoom*100)
  drag.value={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.shiftKey,start:{...camera},
    path:pickStar(scene,e.offsetX,e.offsetY)}
}
function move(e) {
  const d=drag.value
  if (!d) { hover.value=pickStar(scene,e.offsetX,e.offsetY); return }
  if (d.id!==e.pointerId) return
  const dx=e.clientX-d.x, dy=e.clientY-d.y
  if (!d.moved && Math.hypot(dx,dy)<4) return
  d.moved=true
  hover.value=null
  if (d.pan) {
    target.panX=d.start.panX+dx
    target.panY=d.start.panY+dy
  } else {
    target.yaw=d.start.yaw+dx*.007
    target.pitch=d.start.pitch-dy*.007
  }
  request()
}
function release(e) {
  const d=drag.value
  if (!d || d.id!==e.pointerId) return
  drag.value=null
  if (d.moved) request()
  if (!d.moved && d.path) emit('select',d.path)
}
function key(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const at=props.list.findIndex(node=>node.path===props.selected)
  const step={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key]
  if (step) emit('select',props.list[(at+step+props.list.length)%props.list.length].path)
  else if (e.key==='Enter') emit('open')
  else if (e.key===' ') emit('preview')
  else if (e.key==='0') reset()
  else if (['-','+','='].includes(e.key)) zoom(e.key==='-'?1/1.3:1.3)
  else return
  e.preventDefault()
  e.stopPropagation()
}

// The distant sky is rendered only on resize, never in the interaction loop.
function measure() {
  const width=sky.value.clientWidth, height=sky.value.clientHeight
  if (!width || !height) return
  size={width,height}
  const ratio=Math.min(devicePixelRatio || 1,2)
  for (const surface of [canvas.value,dust.value]) {
    surface.width=width*ratio
    surface.height=height*ratio
    surface.getContext('2d').scale(ratio,ratio)
  }
  const ctx=dust.value.getContext('2d')
  let seed=104
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  ctx.fillStyle='#c5d5ff'
  for (let i=0;i<width*height/620;i++) {
    const r=.4+random()**4*1.25
    ctx.globalAlpha=.12+random()*.45
    ctx.fillRect(random()*width,random()*height,r,r)
  }
  request()
}
watch(()=>props.list,list=>{
  scene=makeScene(list,props.edges)
  reset()
},{immediate:true})
watch([hover,()=>props.selected,()=>props.matches],request)
onMounted(()=>{
  resize=new ResizeObserver(measure)
  resize.observe(sky.value)
  measure()
})
onBeforeUnmount(()=>{resize.disconnect();cancelAnimationFrame(frame)})
defineExpose({center,reset,focus:()=>canvas.value.focus({preventScroll:true})})
</script>
<style scoped>
.sky {position:relative;isolation:isolate;min-height:0;min-width:0;overflow:hidden;color:#dbe2fd;
 background:radial-gradient(ellipse 70% 65% at 35% 38%,#332c654d,transparent),
 radial-gradient(ellipse 55% 50% at 75% 65%,#14406a4f,transparent),#080d1d}
canvas{position:absolute;inset:0;width:100%;height:100%}
.stars{touch-action:none;outline-offset:-3px}
.stars:focus-visible{outline:2px solid #a69aff}
.controls,.instructions{position:absolute;bottom:18px;display:flex;align-items:center}
.instructions{left:20px;bottom:25px;font-size:12px;color:#a0abce;pointer-events:none}
.controls{right:18px;border:1px solid #a6baf337;border-radius:11px;background:#121a32ed;padding:3px;gap:1px}
button{display:grid;place-items:center;color:#d7def5;border-radius:7px;width:32px;height:31px}
button:hover{background:#a8baff26;color:white}
button:focus-visible{outline-color:#c9c2ff}
svg{width:16px;height:16px}
.ratio{font-size:12px;width:49px;font-variant-numeric:tabular-nums}
@media(max-width:1050px){.instructions{display:none}}
@media(max-width:740px){.controls{right:9px;bottom:9px}}
</style>
