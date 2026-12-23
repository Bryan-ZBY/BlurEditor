<template>
  <div class="doc-outline" :class="{ 'is-dark': isDark, collapsed: isCollapsed }">
    <ActionMenu v-if="menu" label="章节操作" :heading="menu.heading.text" :anchor="menu" :items="options" @choose="run" @close="menu=null"/>
    <PanelSizer v-if="!shared && !isCollapsed" label="调节大纲宽度" storage="mdv-outline-width" :min="190" :max="430"/>
    <div class="outline-header" @click="toggleCollapse">
      <div class="header-left">
        <svg
          class="collapse-icon"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        <span class="outline-title">文档大纲</span>
      </div>
      <div class="header-right">
        <span v-if="filteredHeadings.length" class="outline-count">{{ filteredHeadings.length }}</span>
      </div>
    </div>
    <Transition name="expand">
      <div v-show="!isCollapsed" class="outline-body custom-scrollbar">
        <div class="outline-search">
          <input
            v-model.trim="searchKeyword"
            type="text"
            class="outline-search-input"
            placeholder="搜索标题" aria-label="搜索标题"
            @click.stop
          />
          <button v-if="searchKeyword" class="outline-search-clear" aria-label="清空标题搜索" @click.stop="searchKeyword = ''">
            ×
          </button>
        </div>
        <div class="outline-actions">
          <button @click="collapsed=new Set(headings.filter(h=>h.branch).map(h=>h.id))">折叠</button>
          <button @click="collapsed.clear();level=6">展开</button>
          <select v-model.number="level" aria-label="大纲显示层级"><option v-for="n in 6" :key="n" :value="n">至 H{{ n }}</option></select>
        </div>
        <Transition name="fade" mode="out-in">
          <div v-if="filteredHeadings.length === 0" key="empty" class="outline-empty">
            <div class="empty-icon-wrapper">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h7" />
              </svg>
              <div class="empty-glow"></div>
            </div>
            <span>暂无标题</span>
          </div>
          <ul v-else key="list" ref="list" class="outline-list">
            <li
              v-for="(heading, index) in filteredHeadings"
              :key="heading.id"
              class="outline-item"
              :class="[`level-${heading.level}`, { active: heading.id === propsActiveId }]"
              :aria-current="heading.id === propsActiveId ? 'location' : undefined"
              :data-heading-id="heading.id" tabindex="0" @keydown.enter.self="scrollToHeading(heading)"
              @contextmenu.prevent="showMenu(heading,$event)" @click="scrollToHeading(heading)"
            >
              <button v-if="heading.branch" class="tree-fold" :aria-expanded="!collapsed.has(heading.id)"
                :aria-label="(collapsed.has(heading.id) ? '展开' : '折叠') + heading.text" @click.stop="fold(heading.id)">
                <ChevronRight :size="14" aria-hidden="true"/>
              </button>
              <div v-else class="item-gutter">
                <span class="outline-dot"></span>
                <div class="indent-line" :style="{ '--level': heading.level }"></div>
              </div>
              <span class="outline-text">{{ heading.text }}</span>
              <div class="outline-copy"><button data-tip="复制章节链接" @click.stop="copy(heading,true,$event.currentTarget)">#</button><button data-tip="复制章节内容" @click.stop="copy(heading,false,$event.currentTarget)">复制</button></div>
            </li>
          </ul>
        </Transition>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import ActionMenu from './ActionMenu.vue'
import {CornerDownRight,Link2,Copy,ListTree} from '@lucide/vue'
import PanelSizer from './PanelSizer.vue'
import { ChevronRight } from '@lucide/vue'
const props = defineProps({ headings: Array, source: String, activeHeadingId: String, isDark: Boolean, shared:Boolean })
const emit = defineEmits(['scrollToHeading', 'notify'])
const isCollapsed = ref(false),
  searchKeyword = ref(''),
  collapsed = ref(new Set()),
  level = ref(6)
const list = ref(null)
const menu=ref(null)
function showMenu(heading,event){
  const origin=event.currentTarget,rect=origin.getBoundingClientRect()
  menu.value={heading,origin,x:event.clientX||rect.left,y:event.clientY||rect.bottom}
}
const options=computed(()=>{
  const h=menu.value.heading
  const items=[{id:'jump',label:'跳到章节',icon:CornerDownRight},{id:'link',label:'复制章节链接',icon:Link2},
    {id:'section',label:'复制整节 Markdown',icon:Copy}]
  if(h.branch)items.push({id:'fold',label:collapsed.value.has(h.id)?'展开子目录':'折叠子目录',icon:ListTree})
  return items
})
function run(id){
  const {heading}=menu.value
  if(id==='jump')return scrollToHeading(heading)
  if(id==='fold')return fold(heading.id)
  copy(heading,id==='link')
}
watch(()=>props.shared, shared=>{ if (shared) isCollapsed.value=false })
const filteredHeadings = computed(() => {
  const query = searchKeyword.value.toLowerCase()
  const hidden = new Set()
  return props.headings.filter(h => {
    if (query) return h.text.toLowerCase().includes(query)
    if (h.parent && (collapsed.value.has(h.parent) || hidden.has(h.parent))) {
      hidden.add(h.id)
      return false
    }
    return h.level <= level.value
  })
})
function fold(id) {
  if (!collapsed.value.delete(id)) collapsed.value.add(id)
}
async function copy(h, link,button) {
  const value = link ? '#' + h.id : props.source.split('\n').slice(h.line, h.end).join('\n')
  try {
    await navigator.clipboard.writeText(value)
    if(!button)return emit('notify','已复制','success')
    clearTimeout(button.feedbackTimer)
    button.dataset.copied=''
    button.feedbackTimer=setTimeout(()=>delete button.dataset.copied,1300)
  } catch {
    emit('notify', '复制失败', 'error')
  }
}
watch([() => props.activeHeadingId, list, isCollapsed], async ([, el, hidden], [, before]) => {
  if (!el || hidden) return
  await nextTick()
  el.querySelector('.active')?.scrollIntoView({ block: before ? 'nearest' : 'center' })
}, { flush:'post' })
const propsActiveId = computed(() => props.activeHeadingId || '')

function toggleCollapse() {
  isCollapsed.value = !isCollapsed.value
}

function scrollToHeading(heading) {
  emit('scrollToHeading', { heading })
}
</script>

<style scoped>
.outline-actions,.outline-copy { display:flex;gap:8px;font-size:12px;color:var(--text-secondary);align-items:center }
.outline-actions {justify-content:space-between;padding:6px 12px}
.outline-actions select {background:var(--outline-bg)}
.outline-copy {display:none}
.outline-item:hover .outline-copy,.outline-item:focus-within .outline-copy {display:flex}
.outline-copy button:hover,.outline-actions button:hover {color:var(--brand)}

.doc-outline {
  width:min(var(--panel-size,230px),max(190px,44%),90vw);
  border-left: 1px solid var(--outline-border);
  background: var(--outline-bg);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;

  overflow: hidden;
  position: relative;
}

.doc-outline::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, transparent, var(--accent-indigo), var(--accent-purple), transparent);
  opacity: 0;
  transition: opacity 0.3s ease;
}

.doc-outline:hover::before {
  opacity: 0.3;
}

.doc-outline.collapsed {
  width: 36px;
}

.outline-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--outline-border);
  cursor: pointer;
  color: var(--outline-text);
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
  user-select: none;
  transition: all 0.2s ease;
}

.outline-header:hover {
  background: var(--outline-item-hover);
  color: var(--outline-text-hover);
}

.outline-search {
  position: relative;
  padding: 0.5rem;
  border-bottom: 1px solid var(--outline-border);
}

.outline-search-input {
  width: 100%;
  border-radius: 0.5rem;
  border: 1px solid var(--outline-border);
  background: var(--editor-bg);
  color: var(--text-primary);
  padding: 0.35rem 2rem 0.35rem 0.6rem;
  font-size: 0.75rem;
  outline: none;
}

.outline-search-input:focus {
  border-color: var(--outline-active);
  box-shadow: 0 0 0 2px var(--outline-glow);
}

.outline-search-clear {
  position: absolute;
  right: 0.8rem;
  top: 50%;
  transform: translateY(-50%);
  border: none;
  background: transparent;
  color: var(--outline-text);
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  overflow: hidden;
}

.collapse-icon {
  width: 1rem;
  height: 1rem;
  transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  flex-shrink: 0;
}

.collapsed .collapse-icon {
  transform: rotate(-90deg);
}

.outline-title {
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-right {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.outline-count {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  background: var(--brand);
  color: var(--on-brand);
  font-size: 0.7rem;
  font-weight: 600;
  min-width: 1.5rem;
  text-align: center;
  box-shadow: 0 2px 8px var(--accent-glow);
}

.outline-body {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem 0;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  max-height: 0;
}

.outline-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.625rem;
  padding: 2.5rem 1rem;
  color: var(--outline-text);
  font-size: 0.8125rem;
  text-align: center;
}

.empty-icon-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.outline-empty svg {
  width: 2rem;
  height: 2rem;
  opacity: 0.4;
  animation: float 3s ease-in-out infinite;
}

.empty-glow {
  position: absolute;
  inset: -6px;
  background: radial-gradient(circle, var(--outline-glow) 0%, transparent 70%);
  border-radius: 50%;
  animation: pulseGlow 3s ease-in-out infinite;
  pointer-events: none;
}

.outline-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.outline-item {
  display: flex;
  align-items: center;
  gap: 0;
  padding: 0.375rem 0.75rem;
  cursor: pointer;
  color: var(--outline-text);
  font-size: 0.8125rem;
  line-height: 1.4;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  border-left: 2px solid transparent;
  margin: 0 0.5rem;
  border-radius: 0 0.5rem 0.5rem 0;
  opacity: 0;
  animation: fadeInLeft 0.35s ease forwards;
  position: relative;
}

.outline-item:hover {
  background: var(--outline-item-hover);
  color: var(--outline-text-hover);
}

.outline-item.active {
  color: var(--outline-active);
  background: var(--outline-item-active);
  border-left-color: var(--outline-active);
}

.outline-item.level-1 {
  padding-left: 0.75rem;
  font-weight: 600;
}

.outline-item.level-2 {
  padding-left: 1.5rem;
}

.outline-item.level-3 {
  padding-left: 2.25rem;
  font-size: 0.75rem;
}

.outline-item.level-4 {
  padding-left: 3rem;
  font-size: 0.75rem;
}

.outline-item.level-5 {
  padding-left: 3.75rem;
  font-size: 0.75rem;
}

.outline-item.level-6 {
  padding-left: 4.5rem;
  font-size: 0.75rem;
}

.tree-fold[aria-expanded=true] svg {transform:rotate(90deg)}
.tree-fold:hover {background:var(--hover-bg-strong);border-radius:4px}
.tree-fold,.item-gutter {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  margin-right: 0.375rem;
  position: relative;
  flex-shrink: 0;
}

.outline-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.4;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  z-index: 1;
}

.outline-item:hover .outline-dot {
  opacity: 0.7;
  transform: scale(1.3);
}

.outline-item.active .outline-dot {
  opacity: 1;
  background: var(--outline-active);
  transform: scale(1.4);
  box-shadow: 0 0 8px var(--accent-glow);
}

.indent-line {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 1px;
  height: 0;
  background: linear-gradient(180deg, var(--outline-border), transparent);
  opacity: 0;
  transition: all 0.2s ease;
}

.outline-item:hover .indent-line {
  opacity: 0.5;
  height: 100%;
}

.outline-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@keyframes fadeInLeft {
  from {
    opacity: 0;
    transform: translateX(-8px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-4px);
  }
}

@keyframes pulseGlow {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(1);
  }
  50% {
    opacity: 0.7;
    transform: scale(1.15);
  }
}
</style>
