<template>
  <Teleport :to="anchor.host || 'body'">
    <div ref="menu" class="action-menu custom-scrollbar" :class="menuClass" role="menu" :aria-label="label"
      @keydown.stop="key" @pointerdown.stop @mousedown.prevent @click.stop @contextmenu.prevent>
      <strong v-if="heading">{{heading}}</strong>
      <button v-for="item in items" :key="item.id" type="button" role="menuitem" :disabled="item.disabled"
        :class="{section:item.section, danger:item.danger}" @click="choose(item)">
        <component v-if="item.icon" :is="item.icon" :size="16"/>
        {{item.label}}<kbd v-if="item.keys">{{item.keys.replace('Control+','Ctrl+')}}</kbd>
      </button>
    </div>
  </Teleport>
</template>
<script setup>
import {onMounted,onBeforeUnmount,ref,watch,nextTick} from 'vue'
const props=defineProps({items:Array,anchor:Object,label:String,heading:String,menuClass:String})
const emit=defineEmits(['choose','close'])
const menu=ref(null)
const events=new AbortController()
const options={signal:events.signal,capture:true}
function buttons(){return Array.from(menu.value.querySelectorAll('button:enabled'))}
function place(){
  const el=menu.value
  if (!el) return
  el.style.left=el.style.top='0px'
  const box=el.getBoundingClientRect(), {x,y}=props.anchor
  el.style.left=Math.max(6,Math.min(x,innerWidth-box.width-6))-box.left+'px'
  el.style.top=Math.max(6,Math.min(y,innerHeight-box.height-6))-box.top+'px'
}
function close(){emit('close')}
function outside(e){if (!menu.value?.contains(e.target)) close()}
function choose(item){emit('choose',item.id);close()}
function key(e){
  if(e.key==='Escape'||e.key==='Tab'){
    e.preventDefault()
    props.anchor.origin?.focus({preventScroll:true})
    close()
    return
  }
  const keyName=[e.ctrlKey||e.metaKey?'Ctrl':'',e.shiftKey?'Shift':'',e.key.toUpperCase()].filter(Boolean).join('+')
  const command=props.items.find(item=>!item.disabled && item.keys?.replace('Control+','Ctrl+')===keyName)
  if(command && !e.altKey && !e.isComposing){
    e.preventDefault()
    choose(command)
    return
  }
  if(!['Home','End','ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  const list=buttons(),i=list.indexOf(document.activeElement)
  list[e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus()
}
watch(()=>props.anchor,()=>nextTick(place))
onMounted(()=>{
  place()
  buttons()[0]?.focus({preventScroll:true})
  for(const name of ['pointerdown','contextmenu','scroll','focusin']) document.addEventListener(name,outside,options)
  for(const name of ['blur','resize']) window.addEventListener(name,close,{signal:events.signal})
})
onBeforeUnmount(()=>events.abort())
</script>
<style scoped>
.action-menu{position:fixed;z-index:10500;padding:5px;width:max-content;min-width:min(213px,100vw - 12px);max-width:min(340px,100vw - 12px);max-height:calc(100dvh - 12px);overflow:auto;background:var(--menu-bg);border:1px solid var(--menu-border);box-shadow:var(--overlay-shadow);border-radius:11px;color:var(--text-primary);font:13px/1.45 var(--font-family-ui);user-select:none}
strong{display:block;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:6px 10px;color:var(--text-secondary);font-size:12px}
button{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:6px;width:100%;text-align:left}
button.section{margin-top:7px;position:relative}
button.section:before{content:"";position:absolute;left:4px;right:4px;top:-4px;border-top:1px solid var(--border-color)}
button:disabled{opacity:.5;cursor:default}
button:enabled:is(:hover,:focus-visible){color:var(--reading-accent);background:var(--reading-tint)}
kbd{margin-left:auto;padding-left:16px;font:12px var(--font-family-ui);color:var(--text-secondary)}
svg{color:var(--text-secondary);flex:none}
button.danger{color:var(--danger,#d65b61)}
@media(pointer:coarse){button{min-height:44px}}
</style>
