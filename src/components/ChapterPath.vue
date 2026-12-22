<template>
  <nav class="section-path" aria-label="当前章节路径" @keydown.esc.stop="close(true)" @focusout="leave">
    <button v-if="path.length>1" class="ancestors" :class="{deep:path.length>3}" v-tip aria-label="上级章节" :aria-expanded="mode==='parents'"
      @click="open('parents',$event)">…</button>
    <template v-for="h in path.slice(-3)" :key="h.id">
      <button class="crumb" :class="{current:h===path.at(-1)}" v-tip :aria-label="'跳到章节 '+h.text"
        @click="go(h)">{{h.text}}</button>
      <ChevronRight v-if="h!==path.at(-1)" :size="12"/>
    </template>
    <button v-tip aria-label="切换同级章节" class="peers" :aria-expanded="mode==='peers'" @click="open('peers',$event)">
      <ChevronDown :size="14"/>
    </button>
    <div v-if="mode" ref="menu" class="chapter-picker custom-scrollbar"
      @keydown.down.prevent.stop="step(1)" @keydown.up.prevent.stop="step(-1)">
      <button v-for="h in items" :key="h.id" :aria-current="h.id===path.at(-1).id?'location':undefined"
        @click="go(h)">{{h.text}}</button>
    </div>
  </nav>
</template>

<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { ChevronDown, ChevronRight } from '@lucide/vue'
const props = defineProps({ path:Array, headings:Array })
const emit = defineEmits(['jump'])
const mode = ref(''), menu = ref(null)
let origin
// Only collect siblings when requested. Avoid scanning every heading on scroll.
const items = computed(() => mode.value==='parents' ? props.path.slice(0,-1) :
  props.headings.filter(h=>h.parent===props.path.at(-1).parent))
watch(() => props.path, () => close())
function close(restore=false) {
  mode.value = ''
  if (restore) origin?.focus({preventScroll:true})
}
function leave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) close()
}
async function open(type,event) {
  if (mode.value===type) return close()
  origin = event.currentTarget
  mode.value = type
  await nextTick()
  const current = menu.value?.querySelector('[aria-current]') || menu.value?.firstElementChild
  current?.focus({preventScroll:true})
  if (current) menu.value.scrollTop = current.offsetTop - menu.value.clientHeight / 2
}
function step(delta) {
  const buttons = [...menu.value.children]
  buttons[(buttons.indexOf(document.activeElement)+delta+buttons.length)%buttons.length]?.focus()
}
function go(heading) {
  close()
  emit('jump',heading)
}
</script>

<style scoped>
.section-path {display:flex;align-items:center;min-width:0;gap:2px;font-size:13px;color:var(--text-secondary);container-type:inline-size;flex:auto}
svg,.peers,.ancestors {flex:none}
button {padding:5px;border-radius:5px}
.crumb {white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:14em}
.crumb:not(.current) {flex-shrink:4}
.current {color:var(--text-primary);font-weight:550}
.ancestors:not(.deep) {display:none}
@container (max-width:230px) {
  .ancestors:not(.deep) {display:block}
  .crumb:not(.current),.section-path > svg {display:none}
}
.chapter-picker {position:absolute;top:calc(100% + 4px);left:48px;width:min(360px,80%);max-height:min(45vh,380px);
  overflow:auto;background:var(--menu-bg);border:1px solid var(--border-color);box-shadow:var(--overlay-shadow);border-radius:10px;padding:5px;z-index:24}
.chapter-picker button {display:block;text-align:left;width:100%;overflow-wrap:anywhere;padding:7px 10px}
button:hover {background:var(--hover-bg)}
button[aria-current] {background:var(--reading-tint);color:var(--reading-accent)}
</style>
