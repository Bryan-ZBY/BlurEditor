<template>
  <div class="reading-tools custom-scrollbar" role="group" aria-label="阅读工具"
    @keydown="navigate" @click="activate">
    <template v-if="preview">
      <div class="label">浏览文档</div>
      <button @click="emit('read','')"><ListTree/>章节摘要<small>按章节跳转</small></button>
      <button @click="emit('marks')" aria-label="阅读标记"><Bookmark/>阅读标记<small>{{markCount ? markCount+' 个标记' : '标记与备注'}}</small></button>
      <button v-if="compare" @click="emit('compare')"><BookOpenCheck/>对读当前段落<small>留在上方</small></button>
      <button v-if="!guide" @click="emit('read','changes')"><GitCompareArrows/>只看变化<small>与已读或保存版本对比</small></button>
      <button @click="emit('info')"><Info/>文档信息<small>统计与阅读足迹</small></button>
      <div class="label">按内容查看</div>
      <div class="filters">
        <button v-for="(name,key) in kinds" :key="key" :disabled="!counts[key]"
          :aria-label="'只看'+name" @click="emit('read',key)">
          <component :is="icons[key]"/>{{ name }}<span>{{ counts[key] || 0 }}</span>
        </button>
      </div>
      <div class="label">阅读环境</div>
      <button class="compact" :aria-pressed="focus" aria-label="聚焦阅读" @click="emit('focus')">
        <ScanLine/>{{ focus ? '退出聚焦阅读' : '聚焦阅读' }}<kbd>Alt R</kbd>
      </button>
      <button aria-keyshortcuts="Alt+Z" aria-label="禅模式" @click="emit('zen')"><Maximize/>禅模式<kbd>Alt Z</kbd></button>
      <button aria-label="自动隐藏工具栏" :aria-pressed="autoToolbar" @click="emit('auto-toolbar')">
        <PanelTopClose/>自动隐藏工具栏<Check v-if="autoToolbar" class="check"/><small v-else>单栏阅读</small>
      </button>
      <button aria-label="切换内容地图" :aria-pressed="map" @click="emit('map')"><MapIcon/>内容地图<Check v-if="map" class="check"/></button>
      <button v-if="!guide" :aria-pressed="showChanges" @click="emit('changes')"><GitCompareArrows/>段落修改痕迹<Check v-if="showChanges" class="check"/></button>
      <details @click.stop @toggle="customizing=$event.target.open">
        <summary>自定义常用操作 · {{favorites.length}} / 3</summary>
        <div v-if="customizing" class="filters">
          <button v-for="item in shortcuts" :key="item.id" :aria-pressed="favorites.includes(item.id)"
            :aria-label="'固定'+item.label" @click="emit('pin',item.id)">
            <component :is="item.icon"/>{{item.label}}<Check v-if="favorites.includes(item.id)" class="check"/>
          </button>
        </div>
      </details>
    </template>
    <button v-else @click="emit('info')"><Info/>文档信息</button>
    <slot/>
    <button aria-label="快捷键帮助" @click="emit('help')"><CircleHelp/>快捷键帮助<kbd>?</kbd></button>
  </div>
</template>

<script setup>
import { computed,ref } from 'vue'
import {
  Info, ListTree, GitCompareArrows, CodeXml, Workflow, Image, Table2, ListChecks,
  ScanLine, Maximize, Map as MapIcon, Check, CircleHelp, BookOpenCheck, PanelTopClose, Bookmark
} from '@lucide/vue'
import { kinds } from '../services/reading.js'

const props = defineProps({ model:Object, shortcuts:Array,favorites:Array,showChanges:Boolean,preview:Boolean, guide:Boolean, focus:Boolean, map:Boolean, compare:Boolean, autoToolbar:Boolean, markCount:Number })
const emit = defineEmits(['pin','info','changes','read','compare','focus','zen','map','auto-toolbar','marks','help','close'])
const customizing=ref(false)
const icons = {code:CodeXml,chart:Workflow,image:Image,table:Table2,task:ListChecks}
const counts = computed(() => {
  const totals = {}
  for (const {kinds} of props.model.blocks)
    for (const kind of kinds) totals[kind]=(totals[kind] || 0)+1
  return totals
})
function activate(event) {
  if (event.target.closest('button:enabled')) emit('close')
}
function navigate(event) {
  if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const items=[...event.currentTarget.querySelectorAll('button:enabled')].filter(b=>b.offsetWidth)
  const i=items.indexOf(document.activeElement)
  const next = event.key==='Home' ? 0 : event.key==='End' ? items.length-1 :
    (i+(event.key==='ArrowDown'?1:-1)+items.length)%items.length
  items[next]?.focus()
}
</script>

<style scoped>
.reading-tools {
  position:absolute;right:12px;top:calc(100% + 6px);z-index:22;
  width:min(312px,100% - 24px);max-height:calc(100dvh - 110px);overflow:auto;
  color:var(--text-primary);background:var(--menu-bg);border:1px solid var(--menu-border);
  border-radius:12px;box-shadow:var(--overlay-shadow);padding:7px;font:13px/1.5 var(--font-family-ui)
}
.label {font-size:12px;color:var(--text-secondary);padding:8px 10px 4px}
.label:not(:first-child) {border-top:1px solid var(--border-color);margin-top:6px;padding-top:11px}
button,:slotted(button) {
  width:100%;display:flex;align-items:center;gap:10px;padding:8px 10px;
  text-align:left;border-radius:7px;white-space:nowrap;min-height:36px
}
button:enabled:hover,:slotted(button:hover),button[aria-pressed=true],:slotted(button[aria-pressed=true]) {
  background:var(--reading-tint);color:var(--reading-accent)
}
button:disabled {cursor:default;opacity:.6}
button svg {width:16px;height:16px;color:var(--text-secondary);flex:none}
button[aria-pressed=true] svg {color:inherit}
summary{cursor:pointer;padding:8px 10px;color:var(--text-secondary)}
summary:hover{color:var(--reading-accent)}
.filters {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:5px}
kbd,small,.check,.filters span {margin-left:auto;font:12px/1.4 var(--font-family-ui);color:var(--text-secondary);font-variant-numeric:tabular-nums}
kbd {padding:1px 5px;border-radius:4px;background:var(--hover-bg-strong)}
@container editor (min-width:781px) { .compact {display:none} }
@container editor (max-width:310px) { small {display:none} }
@media (pointer:coarse) {button,:slotted(button) {min-height:44px}}
</style>
