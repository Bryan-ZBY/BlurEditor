<template>
  <div ref="list" class="result-group" :style="{height: layout.height + 'px'}" @keydown="navigate">
    <template v-for="row in visible" :key="row.index">
      <button v-if="row.group" class="group-label" :data-row="row.index"
        :style="place(row)" :data-tip="row.group.entry.path" :aria-expanded="!collapsed.has(row.group.entry.path)"
        @click="toggle(row.group.entry.path)">
        <ChevronRight :size="14" /><span>{{ row.group.entry.name }} · {{ row.group.hits.length }}</span>
      </button>
      <button v-else class="search-hit" :data-row="row.index" :style="place(row)"
        :data-tip="row.hit.entry.path + ' · 空格预览'" @click="emit('open',row.hit)"
        @keydown.space.stop.prevent="!$event.repeat && emit('peek',row.hit)">
        <span v-if="row.hit.line!=null">{{row.hit.line+1}}　{{ row.hit.before }}<mark>{{row.hit.query}}</mark>{{row.hit.after}}</span>
        <span v-else>{{row.hit.entry.path}}</span>
      </button>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ChevronRight } from '@lucide/vue'

const props = defineProps({ groups: Array, query: String })
const emit = defineEmits(['open','peek'])
const list = ref(null), collapsed = ref(new Set())
const top = ref(0), height = ref(0)
let viewport, observer
function toggle(key) {
  if (collapsed.value.has(key)) collapsed.value.delete(key)
  else collapsed.value.add(key)
}
const layout = computed(() => {
  let y = 0
  const rows = []
  function add(group, hit, size) {
    rows.push({ index: rows.length, y, size, group, hit })
    y += size
  }
  for (const group of props.groups) {
    add(group, null, 34)
    if (!collapsed.value.has(group.entry.path))
      for (const hit of group.hits) add(null, hit, hit.line == null ? 34 : 52)
  }
  return { rows, height: y }
})
const place = row => ({ top: row.y + 'px', height: row.size + 'px' })
const visible = computed(() => {
  const rows = layout.value.rows
  let lo = 0, hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid].y < top.value - 220) lo = mid + 1
    else hi = mid
  }
  let end = lo
  while (end < rows.length && rows[end].y < top.value + height.value + 220) end++
  return rows.slice(lo, end)
})
function measure() {
  top.value = viewport.getBoundingClientRect().top - list.value.getBoundingClientRect().top
  height.value = viewport.clientHeight
}
function reset() {
  collapsed.value.clear()
  viewport.scrollTop = 0
  measure()
}
onMounted(() => {
  viewport = list.value.parentElement
  reset()
  viewport.addEventListener('scroll', measure)
  observer = new ResizeObserver(measure)
  observer.observe(viewport)
  observer.observe(list.value)
})
watch(() => props.query, reset)
onBeforeUnmount(() => {
  viewport.removeEventListener('scroll', measure)
  observer.disconnect()
})
async function navigate(e) {
  if (e.altKey || e.ctrlKey || !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
  let index = Number(e.target.dataset.row)
  const rows = layout.value.rows
  if (e.key === 'Home') index = 0
  else if (e.key === 'End') index = rows.length - 1
  else index += e.key === 'ArrowUp' ? -1 : 1
  const row = rows[index]
  if (!row) return
  e.stopPropagation()
  e.preventDefault()
  if (row.y < top.value) viewport.scrollTop += row.y - top.value
  else if (row.y + row.size > top.value + height.value)
    viewport.scrollTop += row.y + row.size - top.value - height.value
  measure()
  await nextTick()
  list.value?.querySelector('[data-row="' + index + '"]')?.focus({ preventScroll: true })
}
</script>
<style scoped>
.result-group{position:relative;overflow-anchor:none}
button{position:absolute;left:0;width:100%;border-radius:7px;text-align:left;padding:5px 8px;overflow:hidden}
button:hover{color:var(--text-primary);background:var(--hover-bg)}
.group-label{display:flex;align-items:center;gap:5px;font-weight:600;color:var(--text-primary)}
.group-label span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.group-label svg{flex:none}
.group-label[aria-expanded=true] svg{transform:rotate(90deg)}
.search-hit{padding-left:16px;font-size:12px;line-height:19px}
.search-hit span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:pre-wrap;overflow-wrap:anywhere;overflow:hidden}
mark{background:var(--match);color:var(--text-primary);border-radius:4px}
</style>
