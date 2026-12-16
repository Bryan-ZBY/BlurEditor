<template>
  <section class="explorer">
    <div class="explorer-search">
      <Search :size="16" />
      <input ref="search" v-model="query" placeholder="搜索文件名和正文" aria-label="搜索目录文件名和正文" @keydown.esc="query = ''" />
      <button v-if="query" title="清空搜索" @click="query = ''"><X /></button>
    </div>
    <div class="section-label">
      <strong :title="root?.path">{{ root?.name || '本地目录' }}</strong>
      <button v-if="root" title="新建文件" @click="create(root, false)"><FilePlus2 /></button>
      <button v-if="root" title="新建文件夹" @click="create(root, true)"><FolderPlus /></button>
      <button v-if="root" title="刷新目录" @click="refresh"><RefreshCw /></button>
    </div>
    <div class="tree-scroll custom-scrollbar">
      <div v-if="!root" class="folder-empty">
        <FolderOpen :size="32" stroke-width="1.5" />
        <p>打开文件夹，浏览文档<br/>并搜索目录中的正文</p>
        <button class="folder-action" @click="disk.choose('folder')">选择本地文件夹</button>
      </div>
      <template v-else-if="query.trim()">
        <div class="tree-hint" role="status">{{ searching ? '正在搜索…' : '找到 ' + results.length + ' 条' + (limited ? '，仅显示前 200 条' : '') + (skipped ? ' · 跳过 ' + skipped + ' 项' : '') }}</div>
        <button v-for="item in results" :key="item.entry.path" class="search-hit" :title="item.entry.path" @click="disk.open(item.entry, item)">
          <strong>{{ item.entry.name }}</strong>
          <span>{{ item.preview }}</span>
        </button>
      </template>
      <template v-else>
        <div v-if="loading || !rows.length" class="tree-hint">{{ loading ? '正在加载…' : '此目录没有 Markdown 或文本文件' }}</div>
        <div v-for="row in rows" :key="row.entry.path" class="tree-row"
          :style="{ paddingLeft: 6 + row.depth * 14 + 'px' }" :class="{ selected: current?.entry?.path === row.entry.path }"
          @contextmenu.prevent="showMenu(row, $event)">
          <button class="tree-link" :title="row.entry.path" @click="toggle(row.entry)">
            <ChevronRight v-if="row.entry.folder" :class="{ rotated: expanded.has(row.entry.path) }" />
            <component :is="row.entry.folder ? Folder : FileText" :class="{ folder: row.entry.folder }"/>
            <span>{{ row.entry.name }}</span>
          </button>
          <button class="tree-more" :aria-label="'管理 ' + row.entry.name" @click.stop="showMenu(row, $event)"><Ellipsis /></button>
        </div>
      </template>
      <div v-if="disk.recent.value.length" class="recent-block">
        <div class="section-label"><History :size="14" />最近打开</div>
        <button v-for="entry in disk.recent.value" :key="entry.path" class="tree-link" :title="entry.path" @click="disk.open(entry)">
          <component :is="entry.folder ? Folder : FileText"/><span>{{ entry.name }}</span>
        </button>
      </div>
    </div>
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
import { ref, shallowRef, watch, onMounted, onUnmounted } from 'vue'
import { FolderOpen, FilePlus2, FolderPlus, RefreshCw, FileText, Folder, Search, X, ChevronRight, Ellipsis, History, Save } from '@lucide/vue'
import * as fs from '../services/disk.js'
import { decodeDocument, textFile, validName } from '../services/documentCodec.js'

const props = defineProps({ disk: Object, current: Object, ask: Function, notify: Function })
const disk = props.disk
const root = disk.folder
const expanded = ref(new Set())
const rows = shallowRef([])
const loading = ref(false)
const menu = shallowRef(null)
const search = ref(null)
const query = ref('')
const results = shallowRef([])
const searching = ref(false)
const skipped = ref(0)
const limited = ref(false)
let revision = 0

async function refresh() {
  const token = ++revision
  const next = []
  async function visit(dir, depth) {
    for (const entry of await fs.children(dir)) {
      if (token !== revision) return
      next.push({ entry, dir, depth })
      if (entry.folder && expanded.value.has(entry.path)) {
        try { await visit(entry, depth + 1) } catch (error) { disk.report(error) }
      }
    }
  }
  loading.value = true
  try {
    if (root.value) await visit(root.value, 0)
    if (token === revision) rows.value = next
  } catch (error) { disk.report(error) }
  finally { if (token === revision) loading.value = false }
}

function toggle(entry) {
  if (!entry.folder) return disk.open(entry)
  const set = expanded.value
  if (set.has(entry.path)) set.delete(entry.path)
  else set.add(entry.path)
  refresh()
}

watch(root, () => { expanded.value.clear(); query.value = '' })
watch([root, disk.refresh], refresh, { immediate: true })

watch([query, root, disk.refresh], ([term, dir], _, onCleanup) => {
  const needle = term.trim().toLowerCase()
  results.value = []
  skipped.value = 0
  limited.value = false
  if (!needle || !dir) return
  searching.value = true
  let cancelled = false
  const hits = []
  async function scan(folder) {
    for (const entry of await fs.children(folder)) {
      if (cancelled || hits.length >= 200) return
      try {
        if (entry.folder) { await scan(entry); continue }
        const doc = await disk.find(entry)
        const content = doc?.content ?? decodeDocument(await fs.read(entry)).content
        const lines = content.split('\n')
        const line = lines.findIndex(s => s.toLowerCase().includes(needle))
        if (line >= 0 || entry.name.toLowerCase().includes(needle)) {
          const index = line < 0 ? 0 : lines[line].toLowerCase().indexOf(needle)
          const preview = line < 0 ? entry.path : '第 ' + (line + 1) + ' 行 · ' + lines[line].slice(Math.max(index - 12, 0), index + 50)
          hits.push({ entry, line: line < 0 ? undefined : line, query: term.trim(), preview })
          if (!cancelled) results.value = hits.slice()
        }
      } catch { if (!cancelled) skipped.value++ }
    }
  }
  const timer = setTimeout(async () => {
    try { await scan(dir) } catch (error) { if (!cancelled) disk.report(error) }
    if (!cancelled) { limited.value = hits.length >= 200; searching.value = false }
  }, 280)
  onCleanup(() => { cancelled = true; clearTimeout(timer) })
})

function showMenu(row, event) {
  const rect = event.currentTarget.getBoundingClientRect()
  menu.value = { ...row, position: {
    left: Math.min(window.innerWidth - 200, event.clientX || rect.right) + 'px',
    top: Math.max(4, Math.min(window.innerHeight - 340, event.clientY || rect.bottom)) + 'px'
  } }
}
const close = () => { menu.value = null }
const escape = e => { if (e.key === 'Escape') close() }
function refreshOnFocus() { if (root.value && !query.value) refresh() }
onMounted(() => { window.addEventListener('focus', refreshOnFocus); window.addEventListener('click', close); window.addEventListener('keydown', escape) })
onUnmounted(() => { window.removeEventListener('focus', refreshOnFocus); window.removeEventListener('click', close); window.removeEventListener('keydown', escape) })

function checkName(name, folder) {
  validName(name)
  if (!folder && !textFile.test(name)) throw new Error('文件名须以 .md、.markdown 或 .txt 等文本扩展名结尾。')
}
async function create(dir, folder, from) {
  const initial = from ? from.name.replace(/(\.[^.]+)$/, ' - 副本$1') : folder ? '新建文件夹' : '新建文档.md'
  const name = await props.ask({ title: from ? '创建副本' : folder ? '新建文件夹' : '新建文件', message: dir.path, initial })
  if (!name || name === 'cancel') return
  try {
    checkName(name, folder)
    const created = await fs.create(dir, name, folder, from ? await fs.read(from) : undefined)
    expanded.value.add(dir.path)
    query.value = ''
    await refresh()
    if (!folder) await disk.open(created)
  } catch (error) { disk.report(error) }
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
    const contains = p => p && (p.toLowerCase() === entry.path.toLowerCase() || p.toLowerCase().startsWith(entry.path.toLowerCase() + '\\'))
    if (disk.documents.some(d => contains(d.entry?.path))) throw new Error('请先关闭相关文档，避免操作后保存到旧位置。')
    if (action === 'trash') {
      if (await props.ask({ title: '移入系统回收站？', message: entry.path, ok: '移入回收站', danger: true }) !== 'ok') return
      await fs.manage('trash', entry)
    } else {
      const dest = action === 'move' ? await fs.pick('folder') : dir
      const name = action === 'move' ? entry.name : await props.ask({ title: '重命名', message: dir.path, initial: entry.name })
      if (!dest || !name || name === 'cancel') return
      checkName(name, entry.folder)
      await fs.manage('move', entry, dest, name)
    }
    disk.forget(contains)
    await refresh()
  } catch (error) { disk.report(error) }
}
defineExpose({ focusSearch() { search.value?.focus(); search.value?.select() } })
</script>

<style scoped>
.explorer { display:flex; flex:1; min-height:0; flex-direction:column; color:var(--text-secondary); font-size:13px }
.explorer-search { display:flex; align-items:center; margin:4px 13px 12px; padding:7px 10px; background:var(--menu-bg); border:1px solid var(--border-color); border-radius:8px; gap:7px }
.explorer-search:focus-within { border-color:var(--brand) }
input { min-width:0; flex:1; background:transparent; color:var(--text-primary); outline:none }
.section-label { display:flex; align-items:center; gap:4px; margin:0 13px 5px; min-height:30px; font-size:12px; font-weight:600 }
.section-label strong,.tree-link span,.search-hit span,.disk-menu strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block }
.section-label strong { flex:1; color:var(--text-primary) }
button { display:flex; align-items:center; gap:7px; border-radius:7px; text-align:left; transition:background .15s }
button :deep(svg) { width:16px; height:16px; flex-shrink:0 }
.section-label button,.tree-more { width:27px; height:27px; justify-content:center }
button:hover,.tree-row:hover { color:var(--text-primary); background:var(--hover-bg) }
.tree-scroll { flex:1; overflow:auto; padding:0 9px }
.tree-row { display:flex; align-items:center; border-radius:7px; margin-bottom:2px }
.tree-row.selected { color:var(--brand); background:var(--brand-soft); font-weight:600 }
.tree-link { flex:1; min-width:0; padding:8px 6px; width:100% }
.tree-row .tree-link:hover { background:none }
.tree-more { opacity:0 }
.tree-row:hover .tree-more,.tree-more:focus { opacity:1 }
.folder { color:var(--brand) }
.rotated { transform:rotate(90deg) }
.recent-block { border-top:1px solid var(--border-color); margin-top:18px; padding:12px 3px }
.recent-block .section-label { margin:0 5px; gap:7px }
.folder-empty { text-align:center; margin:8px 4px 0; padding:20px 10px; border-radius:12px; border:1px dashed var(--border-color-strong); display:grid; justify-items:center; gap:12px; line-height:1.7 }
.folder-empty svg { color:var(--brand) }
.folder-action { color:var(--brand); font-weight:600; padding:5px 12px; background:var(--brand-soft) }
.search-hit { display:block; width:100%; padding:8px 6px }
.search-hit strong { display:block; overflow-wrap:anywhere; color:var(--text-primary) }
.search-hit span,.tree-hint { font-size:12px; margin:4px 0 }
.tree-hint { padding:6px }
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
