<template>
  <div ref="el" class="panel-sizer" role="separator" aria-orientation="vertical" :aria-label="label" tabindex="0"
    :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="width" data-tip="拖动调节宽度，双击恢复默认"
    @keydown.left.prevent.stop="adjust(width+12)" @keydown.right.prevent.stop="adjust(width-12)"
    @keydown.home.prevent.stop="reset" @dblclick="reset" @pointerdown="start" @pointermove="move"
    @lostpointercapture="finish" @pointercancel="cancel"/>
</template>
<script setup>
import {onMounted,ref} from 'vue'
const props=defineProps({label:String,storage:String,min:Number,max:Number})
const width=ref(props.min)
let drag
function apply(panel,n){
  width.value=Math.round(Math.max(props.min,Math.min(n,props.max)))
  panel.style.setProperty('--panel-size',width.value+'px')
}
const el=ref(null)
onMounted(()=>{
  const saved=Number(localStorage.getItem(props.storage))
  if(saved)apply(el.value.parentElement,saved)
  else width.value=el.value.parentElement.offsetWidth || props.min
})
function reset(){
  el.value.parentElement.style.removeProperty('--panel-size')
  localStorage.removeItem(props.storage)
  width.value=el.value.parentElement.offsetWidth
}
function adjust(n){
  apply(el.value.parentElement,n)
  localStorage.setItem(props.storage,String(width.value))
}
function start(e){
  if(e.button || !e.isPrimary)return
  e.preventDefault()
  drag={x:e.clientX,width:e.currentTarget.parentElement.offsetWidth,id:e.pointerId}
  e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e){
  if(drag?.id===e.pointerId)apply(e.currentTarget.parentElement,drag.width+drag.x-e.clientX)
}
function cancel(){
  if(drag)apply(el.value.parentElement,drag.width)
  drag=null
}
function finish(){
  if(drag)adjust(width.value)
  drag=null
}
</script>
<style scoped>
.panel-sizer{position:absolute;inset:0 auto 0 0;width:7px;z-index:5;touch-action:none;cursor:ew-resize}
.panel-sizer:is(:hover,:focus-visible,:active){border-left:2px solid var(--reading-accent)}
</style>
