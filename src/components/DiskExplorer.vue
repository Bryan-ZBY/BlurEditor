<template>
  <section class="explorer">
    <button v-if="!root && !recentOnly" class="explorer-search command-search" @click="$emit('commands')">
      <Search/>搜索文件和命令<kbd>Ctrl K</kbd>
    </button>
    <div v-else-if="root" class="explorer-search">
      <Search :size="16" />
      <input ref="search" v-model="query" list="past-searches" @keydown.enter="!$event.isComposing && results[0] && openResult(results[0])" placeholder="搜索文件名和正文" aria-label="搜索目录文件名和正文" @keydown.esc="!$event.isComposing && (query = '')" />
      <datalist id="past-searches"><option v-for="v in history" :key="v">{{v}}</option></datalist>
      <button class="option" :aria-pressed="sensitive" title="区分大小写" @click="sensitive=!sensitive">Aa</button>
      <button class="option" :aria-pressed="regex" title="正则表达式" @click="regex=!regex">.*</button>
      <button v-if="query" title="清空搜索" @click="query = ''"><X /></button>
    </div>
    <div v-if="!recentOnly && (root || !historyItems.length)" class="section-label">
      <strong :title="root?.path">{{ root?.name || '本地目录' }}</strong>
      <button v-if="root" title="新建文件" @click="create(root, false)"><FilePlus2 /></button>
      <button v-if="root" title="新建文件夹" @click="create(root, true)"><FolderPlus /></button>
      <button v-if="root" title="刷新目录" @click="disk.refresh.value++"><RefreshCw /></button>
    </div>
    <div class="tree-scroll custom-scrollbar" @keydown="browse">
      <button v-if="!root && !recentOnly && historyItems.length" class="folder-action choose-folder" @click="disk.choose('folder')">
        <Folder :size="16"/>选择本地文件夹
      </button>
      <div v-else-if="!root && !recentOnly" class="folder-empty">
        <svg class="folder-art" viewBox="0 0 80 64" fill="none" aria-hidden="true">
          <path d="M10 16Q10 11 15 11H30L38 18H64Q69 18 69 23V51Q69 56 64 56H15Q10 56 10 51Z" fill="currentColor" opacity=".44"/>
          <g transform="rotate(-9 41 27)">
            <rect x="24" y="6" width="35" height="41" rx="4" fill="var(--menu-bg)" stroke="currentColor"/>
            <path d="M31 15H49M31 21H43" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </g>
          <path d="M9 32Q8 27 14 27H68Q74 27 73 33L69 52Q68 56 63 56H18Q13 56 12 51Z" fill="var(--brand-soft)" stroke="currentColor" stroke-width="1.4"/>
          <path d="M35 41H47" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <p>选择文件夹后，可以浏览文档<br/>并搜索整个目录的正文。</p>
        <button class="folder-action" @click="disk.choose('folder')">选择本地文件夹</button>
      </div>
      <template v-else-if="root && query.trim()">
        <div class="tree-hint" role="status">{{ error || ((searching || catalog.scanning.value ? '搜索中 · ' : '') + groups.length + ' 个文件 · ' + results.length + ' 条' + (results.length>=5000?'（前 5000 条）':'') + (catalog.skipped.value?' · 跳过 '+catalog.skipped.value+' 项':'')) }}</div>
        <SearchResults :groups="groups" :query="query" @open="openResult" @peek="peek($event, 'hits')" />
      </template>
      <template v-else-if="root">
        <div v-if="!rows.length" class="tree-hint">{{ pending.has(root.path) ? '正在加载…' : '此目录没有 Markdown 或文本文件' }}</div>
        <div v-for="row in rows" :key="row.entry.path" class="tree-row"
          :style="{ paddingLeft: 6 + row.depth * 14 + 'px' }" :class="{ selected: current?.entry?.path === row.entry.path }"
          @contextmenu.prevent="showMenu(row, $event)">
          <button class="tree-link" :title="row.entry.path + (row.entry.folder ? '' : ' · 空格预览')" @click="toggle(row.entry)"
            :aria-expanded="row.entry.folder ? expanded.has(row.entry.path) : undefined"
            :aria-busy="pending.has(row.entry.path) || undefined"
            @keydown.space.stop.prevent="!$event.repeat && (row.entry.folder ? toggle(row.entry) : peek(row, 'tree'))">
            <ChevronRight v-if="row.entry.folder" :class="{ rotated: expanded.has(row.entry.path) }" />
            <component :is="row.entry.folder ? Folder : FileText" :class="{ folder: row.entry.folder }"/>
            <span>{{ row.entry.name }}</span>
          </button>
          <button v-if="!row.entry.folder" class="tree-more" :aria-label="'预览 ' + row.entry.name" title="快速预览  空格" @click="peek(row, 'tree')"><Eye /></button>
          <button class="tree-more" :aria-label="'管理 ' + row.entry.name" @click.stop="showMenu(row, $event)"><Ellipsis /></button>
        </div>
      </template>
      <div v-if="disk.recent.value.length" class="recent-block">
        <div class="section-label"><History :size="14" />最近打开</div>
        <button v-for="{entry,label,progress} in historyItems" :key="entry.fileKey || entry.path" class="tree-link"
          :title="[entry.path,progress?.section].filter(Boolean).join(' · ')" @click="disk.open(entry)"
          @keydown.space.stop.prevent="!$event.repeat && (entry.folder ? disk.open(entry) : peek({entry}, 'recent'))">
          <component :is="entry.folder ? Folder : FileText"/><span>{{ label }}</span>
          <small v-if="progress" class="read-percent">{{ progress.percent }}%</small>
        </button>
      </div>
    </div>
    <QuickLook ref="quick" :catalog="catalog" :theme="theme" @open="openPreview" />
    <div class="explorer-foot">
      <button role="switch" :aria-checked="disk.autosave.value" title="停止输入 1.5 秒后保存已关联的磁盘文件" @click="disk.autosave.value = !disk.autosave.value">
        <Save />自动保存<i :class="{ on: disk.autosave.value }"></i>
      </button>
    </div>
    <Teleport to="body">
      <div v-if="menu" class="disk-menu" :style="menu.position" @click.stop>
        <strong>{{ menu.entry.name }}</strong>
        <button v-if="menu.entry.folder" @click="act('file')">新建文件</button>
        <button v-if="menu.entry.folder" @click="act('folder')">新建文件夹</button>
        <button v-if="!menu.entry.folder" @click="act('copy')">创建副本</button>
        <button @click="act('path')">复制路径</button>
        <template v-if="fs.desktop">
          <button @click="act('reveal')">在资源管理器中显示</button>
          <button @click="act('rename')">重命名</button>
          <button @click="act('move')">移动到…</button>
          <button class="destructive" @click="act('trash')">移入回收站</button>
        </template>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, ref, shallowReactive, shallowRef, watch, onMounted, onUnmounted } from 'vue'
import QuickLook from './QuickLook.vue'
import SearchResults from './SearchResults.vue'
import {
  Eye,
  FilePlus2,
  FolderPlus,
  RefreshCw,
  FileText,
  Folder,
  Search,
  X,
  ChevronRight,
  Ellipsis,
  History,
  Save
} from '@lucide/vue'
import * as fs from '../services/disk.js'
import { textFile, validName } from '../services/documentCodec.js'

const emit = defineEmits(['commands','visit'])
const props = defineProps({ catalog: Object, disk: Object, current: Object, recentOnly:Boolean, historyItems:Array, ask: Function, notify: Function, theme: String })
const disk = props.disk
const root = disk.folder
const expanded = ref(new Set())
const listings = shallowReactive(new Map())
const pending = shallowReactive(new Map())
const rows = computed(() => {
  const result = []
  function visit(dir, depth) {
    for (const entry of listings.get(dir.path) || []) {
      result.push({ entry, dir, depth })
      if (entry.folder && expanded.value.has(entry.path)) visit(entry, depth + 1)
    }
  }
  if (root.value) visit(root.value, 0)
  return result
})
const menu = shallowRef(null)
const search = ref(null)
const query = ref('')
const results = shallowRef([])
const catalog = props.catalog
const searching = ref(false),
  sensitive = ref(false),
  regex = ref(false),
  error = ref('')
const history = ref([])
try {
  history.value = JSON.parse(localStorage.getItem('search-history') || '[]')
} catch {}
const groups = computed(() => {
  const group = new Map()
  for (const hit of results.value) {
    const key = hit.entry.path
    if (!group.has(key)) group.set(key, { entry: hit.entry, hits: [] })
    group.get(key).hits.push(hit)
  }
  return [...group.values()]
})
const quick = ref(null)
function browse(e) {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.altKey || e.ctrlKey) return
  const visible = Array.from(e.currentTarget.querySelectorAll('.tree-link,.search-hit')).filter(el => el.offsetHeight)
  const i = visible.indexOf(e.target)
  if (i < 0) return
  e.stopPropagation()
  e.preventDefault()
  visible[i + (e.key === 'ArrowUp' ? -1 : 1)]?.focus()
}
function peek(item, kind) {
  if (kind === 'hits') {
    const hits = groups.value.flatMap(g => g.hits)
    quick.value.show(hits, hits.indexOf(item))
    return
  }
  const files = (kind === 'tree' ? rows.value : disk.recent.value.map(entry => ({ entry })))
    .filter(r => !r.entry.folder)
  quick.value.show(files, files.findIndex(r => r.entry === item.entry))
}
function openPreview(item) {
  if (query.value.trim() && results.value.includes(item)) openResult(item)
  else emit('visit', item)
}
function openResult(item) {
  history.value = [query.value, ...history.value.filter(v => v !== query.value)].slice(0, 12)
  try {
    localStorage.setItem('search-history', JSON.stringify(history.value))
  } catch {}
  emit('visit', item)
}

// Drop the closed branch immediately. Keep nested expansion choices for reopening.
function discard(dir) {
  pending.delete(dir.path)
  for (const child of listings.get(dir.path) || []) {
    if (child.folder) discard(child)
  }
  listings.delete(dir.path)
}

async function load(dir) {
  const path = dir.path
  const request = fs.children(dir)
  pending.set(path, request)
  try {
    const entries = await request
    // A close, root change or newer read supersedes only this request.
    if (pending.get(path) !== request) return
    const previous = listings.get(path)
    if (previous) {
      const folders = new Set(entries.filter(e => e.folder).map(e => e.path))
      for (const child of previous) {
        if (child.folder && !folders.has(child.path)) discard(child)
      }
    }
    listings.set(path, entries)
    for (const entry of entries) {
      if (pending.get(path) !== request) return
      if (entry.folder && expanded.value.has(entry.path)) await load(entry)
    }
  } catch (error) {
    if (pending.get(path) !== request) return
    if (!listings.has(path)) expanded.value.delete(path)
    disk.report(error)
  } finally {
    if (pending.get(path) === request) pending.delete(path)
  }
}

function toggle(entry) {
  if (!entry.folder) return disk.open(entry)
  if (expanded.value.delete(entry.path)) return discard(entry)
  expanded.value.add(entry.path)
  load(entry)
}

watch([root, disk.refresh], ([dir], [previous]) => {
  if (dir !== previous) {
    pending.clear()
    listings.clear()
    expanded.value.clear()
  }
  if (dir) load(dir)
}, { immediate: true })

watch([query, catalog.files, sensitive, regex], ([term], old, cleanup) => {
  if (old[0] !== term || !catalog.files.value.length) results.value = []
  error.value = ''
  searching.value = !!term.trim()
  if (!term.trim()) return
  let cancel
  const timer = setTimeout(
    () => {
      cancel = catalog.search(
        term,
        sensitive.value,
        regex.value,
        (rows, done) => {
          results.value = rows
          searching.value = !done
        },
        message => {
          results.value = []
          error.value = message
          searching.value = false
        }
      )
    },
    old[0] === term ? 15 : 140
  )
  cleanup(() => {
    clearTimeout(timer)
    cancel?.()
  })
})

function showMenu(row, event) {
  const rect = event.currentTarget.getBoundingClientRect()
  menu.value = {
    ...row,
    position: {
      left: Math.min(window.innerWidth - 200, event.clientX || rect.right) + 'px',
      top: Math.max(4, Math.min(window.innerHeight - 340, event.clientY || rect.bottom)) + 'px'
    }
  }
}
const close = () => {
  menu.value = null
}
const escape = e => {
  if (e.key === 'Escape') close()
}
function refreshOnFocus() {
  if (root.value && !query.value) load(root.value)
}
onMounted(() => {
  window.addEventListener('focus', refreshOnFocus)
  window.addEventListener('click', close)
  window.addEventListener('keydown', escape)
})
onUnmounted(() => {
  pending.clear()
  window.removeEventListener('focus', refreshOnFocus)
  window.removeEventListener('click', close)
  window.removeEventListener('keydown', escape)
})

function checkName(name, folder) {
  validName(name)
  if (!folder && !textFile.test(name)) throw new Error('文件名须以 .md、.markdown 或 .txt 等文本扩展名结尾。')
}
async function create(dir, folder, from) {
  const initial = from ? from.name.replace(/(\.[^.]+)$/, ' - 副本$1') : folder ? '新建文件夹' : '新建文档.md'
  const name = await props.ask({
    title: from ? '创建副本' : folder ? '新建文件夹' : '新建文件',
    message: dir.path,
    initial
  })
  if (!name || name === 'cancel') return
  try {
    checkName(name, folder)
    const created = await fs.create(dir, name, folder, from ? await fs.read(from) : undefined)
    expanded.value.add(dir.path)
    query.value = ''
    disk.refresh.value++
    if (!folder) await disk.open(created)
  } catch (error) {
    disk.report(error)
  }
}

async function act(action) {
  const { entry, dir } = menu.value
  close()
  try {
    if (action === 'path') {
      await navigator.clipboard.writeText(entry.path)
      return props.notify('已复制路径', 'success')
    }
    if (action === 'reveal') return await fs.manage('reveal', entry)
    if (action === 'file' || action === 'folder') return create(entry, action === 'folder')
    if (action === 'copy') return create(dir, false, entry)
    const contains = p =>
      p &&
      (p.toLowerCase() === entry.path.toLowerCase() ||
        p.toLowerCase().startsWith(entry.path.toLowerCase() + '\\'))
    if (disk.documents.some(d => contains(d.entry?.path)))
      throw new Error('请先关闭相关文档，避免操作后保存到旧位置。')
    if (action === 'trash') {
      if (
        (await props.ask({
          title: '移入系统回收站？',
          message: entry.path,
          ok: '移入回收站',
          danger: true
        })) !== 'ok'
      )
        return
      await fs.manage('trash', entry)
    } else {
      const dest = action === 'move' ? await fs.pick('folder') : dir
      const name =
        action === 'move'
          ? entry.name
          : await props.ask({ title: '重命名', message: dir.path, initial: entry.name })
      if (!dest || !name || name === 'cancel') return
      checkName(name, entry.folder)
      await fs.manage('move', entry, dest, name)
    }
    disk.forget(contains)
    disk.refresh.value++
  } catch (error) {
    disk.report(error)
  }
}
defineExpose({
  focusSearch() {
    search.value?.focus()
    search.value?.select()
  }
})
</script>

<style scoped>
.explorer-search .option {font:600 12px monospace;padding:3px}
.option[aria-pressed=true] {background:var(--match);color:var(--text-primary);border-radius:4px}

.explorer { display:flex; flex:1; min-height:0; flex-direction:column; color:var(--text-secondary); font-size:13px }
.explorer-search { display:flex; align-items:center; margin:4px 13px 12px; padding:7px 10px; background:var(--menu-bg); border:1px solid var(--border-color); border-radius:8px; gap:7px }
.explorer-search:focus-within { border-color:var(--brand) }
.explorer-search.command-search {height:36px;color:var(--text-muted);border-radius:8px}
.command-search kbd {margin-left:auto;padding:1px 5px;font:11px/1.45 var(--font-family-ui);border:1px solid var(--border-color-strong);border-radius:4px}
input { min-width:0; flex:1; background:transparent; color:var(--text-primary); outline:none }
.section-label { display:flex; align-items:center; gap:4px; margin:0 13px 5px; min-height:30px; font-size:12px; font-weight:600 }
.section-label strong,.tree-link span,.disk-menu strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block }
.section-label strong { flex:1; color:var(--text-primary) }
button { display:flex; align-items:center; gap:7px; border-radius:7px; text-align:left; transition:background .15s }
button :deep(svg) { width:16px; height:16px; flex-shrink:0 }
.section-label button,.tree-more { width:27px; height:27px; justify-content:center }
button:hover,.tree-row:hover { color:var(--text-primary); background:var(--hover-bg) }
.tree-scroll { flex:1; overflow:auto; scrollbar-gutter:stable; padding:0 9px }
.tree-row { display:flex; align-items:center; border-radius:7px; margin-bottom:2px;transition:background-color .12s }
.tree-row.selected { color:var(--reading-accent); background:var(--reading-tint); font-weight:600 }
.tree-link { flex:1; min-width:0; padding:8px 6px; width:100% }
.tree-row .tree-link:hover { background:none }
.tree-more { opacity:0 }
.tree-row:hover .tree-more,.tree-more:focus { opacity:1 }
.folder { color:var(--brand) }
.rotated { transform:rotate(90deg) }
.recent-block { border-top:1px solid var(--border-color); margin-top:18px; padding:12px 3px }
.recent-block .section-label { margin:0 5px; gap:7px }
.read-percent {font-size:12px;font-variant-numeric:tabular-nums;margin-left:auto;color:var(--text-muted)}
.recent-only .recent-block {margin:0;padding:6px 3px}
.recent-only .tree-scroll {flex:0 1 auto;max-height:20vh}
.recent-only .tree-link {padding-block:5px}
.recent-only .explorer-foot {padding-block:5px}
.folder-empty { text-align:center; margin:5px 4px 0; padding:22px 6px;display:grid; justify-items:center; gap:12px; line-height:1.75 }
.folder-art {width:56px;color:var(--reading-accent)}
.folder-action { color:var(--brand); font-weight:600; padding:5px 12px; background:var(--brand-soft) }
.choose-folder {display:flex;align-items:center;justify-content:center;gap:8px;margin:8px 4px 0;width:calc(100% - 8px);min-height:34px}
.choose-folder + .recent-block {margin-top:12px}
.tree-hint { font-size:12px; margin:4px 0; padding:6px }
.explorer-foot { padding:10px 12px; border-top:1px solid var(--border-color) }
.explorer-foot button { padding:7px; width:100% }
i { margin-left:auto; width:30px; border-radius:10px; height:18px; background:var(--switch-track); padding:3px }
i:before { content:''; display:block; width:12px; height:12px; background:var(--on-brand); border-radius:50%; transition:transform .15s }
i.on { background:var(--brand) }
i.on:before { transform:translateX(12px) }
.disk-menu { position:fixed; z-index:9000; width:192px; padding:7px; color:var(--text-primary); background:var(--menu-bg); border:1px solid var(--border-color); border-radius:12px; box-shadow:var(--overlay-shadow); font-size:13px }
.disk-menu strong { padding:8px; color:var(--text-secondary) }
.disk-menu button { width:100%; padding:8px }
.destructive { color:var(--danger) }
@media (pointer:coarse) { .tree-more { opacity:1 } .tree-link { min-height:44px } }
</style>
