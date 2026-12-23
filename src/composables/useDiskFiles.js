import { shallowReactive, shallowRef, ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import * as fs from '../services/disk.js'
import { decodeDocument, encodeDocument, equalBytes, lineLayout, textFile } from '../services/documentCodec.js'
import welcome from '../welcome.md?raw'
import { session, webFileIdentity } from '../services/session.js'

export function useDiskFiles({ notify, ask, activate, resetHistory, beforeClose, onImages }) {
  const documents = shallowReactive([])
  const folder = shallowRef(null)
  const recent = shallowRef([])
  const autosave = ref(localStorage.getItem('disk-autosave') === 'true')
  const refresh = ref(0)
  const dirty = computed(() => documents.filter(d => d.content !== d.saved))
  const pending = new Map()
  const disposers = []
  let ready = false
  let cacheWarning = false
  let busy = false
  let serial = 0
  function guide() {
    const doc = documents.find(d => d.guide) || makeDoc('使用指南', { guide:true, content:welcome, saved:welcome })
    activate(doc.id)
  }

  function cacheError() {
    if (cacheWarning) return
    cacheWarning = true
    notify('本地缓存不可用，无法保留最近记录或恢复草稿，请及时手动保存。', 'warning')
  }

  function report(error) {
    if (error?.name === 'AbortError') return
    const message = error?.message || String(error)
    notify(message === 'CONFLICT' ? '写入期间磁盘文件已变更，请检查后再保存。'
      : message === 'MISSING' ? '文件已移动或删除，请重新打开或另存为。'
      : error?.name === 'NotAllowedError' ? '没有访问权限，请重新授权或另存为。' : message, 'error')
  }

  async function identify(entry) {
    if (fs.desktop || entry.folder || entry.fileKey) return entry
    const identity = await webFileIdentity(entry.handle).catch(() => {
      cacheError()
      return { fileKey: crypto.randomUUID() }
    })
    return { ...entry, ...identity }
  }

  async function remember(entry) {
    const duplicates = new Set()
    for (const old of recent.value) {
      if (old.folder !== entry.folder) continue
      if (!fs.desktop && old.name !== entry.name) continue
      if (await fs.sameEntry(entry, old).catch(() => false)) duplicates.add(old)
    }
    const list = recent.value.filter(old => !duplicates.has(old))
    recent.value = [entry, ...list].slice(0, 12)
    session('recent', recent.value).catch(cacheError)
  }

  function forget(matches) {
    recent.value = recent.value.filter(e => !matches(e.path))
    session('recent', recent.value).catch(cacheError)
  }

  function persistDrafts() {
    if (!ready) return
    const drafts = dirty.value.map(d => ({
      content: d.content, name: d.name, encoding: d.encoding, eol: d.eol, breaks: lineLayout(d.content, d)?.codes
    }))
    session('drafts', drafts).catch(cacheError)
  }

  function makeDoc(name, initial = {}) {
    const doc = shallowReactive({
      id: 'disk-' + crypto.randomUUID(), type: 'file', name,
      content: '', saved: '', encoding: 'UTF-8', eol: '\n', updatedAt: Date.now(),
      entry: null, bytes: null, stamp: null, external: '', saving: false, ...initial
    })
    documents.push(doc)
    return doc
  }

  function newFile(draft, copy = false) {
    const name = draft ? (copy ? '副本-' : '恢复-') + draft.name.replace(/^恢复-/, '') : '未命名-' + (++serial) + '.md'
    const doc = makeDoc(name, draft ? {
      content: draft.content, encoding: draft.encoding, eol: draft.eol, saved: draft.content ? '' : null,
      layout: draft.breaks ? { source: draft.content, codes: draft.breaks } : draft.layout
    } : {})
    activate(doc.id)
    return doc
  }

  async function find(entry) {
    for (const d of documents) if (await fs.sameEntry(d.entry, entry)) return d
  }

  function replaceContent(doc, bytes, stamp) {
    const decoded = decodeDocument(bytes)
    Object.assign(doc, decoded, { bytes, saved: decoded.content, stamp, external: '', saveFailed:false, updatedAt: Date.now() })
    resetHistory(doc.id)
  }

  async function open(entry, { line, query, column, visit = false, background = false } = {}) {
    try {
      if (!entry) return
      await fs.authorize(entry)
      if (entry.folder) {
        await fs.children(entry)
        folder.value = entry
        refresh.value++
        await remember(entry)
        if (fs.desktop) session('folder', entry).catch(cacheError)
        return
      }
      if (!textFile.test(entry.name)) throw new Error('请选择 Markdown 或纯文本文件。')
      let doc = await find(entry)
      if (!doc) {
        const stamp = await fs.stamp(entry)
        const bytes = await fs.read(entry)
        const decoded = decodeDocument(bytes)
        entry = await identify(entry)
        doc = await find(entry) || makeDoc(entry.name, { ...decoded, saved: decoded.content, entry, bytes, stamp })
      }
      if (entry.root && !doc.entry.root) doc.entry = { ...doc.entry, ...entry }
      await remember(doc.entry)
      if (!background) activate(doc.id, line, query, { column, visit })
      return doc
    } catch (error) { report(error) }
  }

  async function choose(mode) {
    try { await open(await fs.pick(mode)) } catch (error) { report(error) }
  }

  async function save(doc, { as = false, auto = false } = {}) {
    if (!doc || doc.guide) return false
    if (busy || doc.saving) {
      if (!auto) notify('上次保存尚未结束，请稍后再试。', 'warning')
      return false
    }
    busy = true
    doc.saving = true
    doc.saveFailed=false
    const snapshot = doc.content
    try {
      const target = as || !doc.entry ? await fs.pick('save', doc.name) : doc.entry
      if (!target) return false
      if (!textFile.test(target.name)) throw new Error('请使用 Markdown 或纯文本扩展名。')
      if (!auto) await fs.authorize(target, true)
      const owner = await find(target)
      if (owner && owner !== doc) throw new Error('目标文件已在其他标签页中打开。')
      const same = owner === doc
      let before
      try { before = await fs.read(target) } catch (error) {
        if (same || error !== 'MISSING') throw error
        before = null
      }
      if (same && !equalBytes(before, doc.bytes)) {
        doc.external = '磁盘已更新'
        if (auto) return false
        let comparison
        try { comparison = { oldText: decodeDocument(before).content, text: snapshot, oldLabel: '磁盘版本' } }
        catch { /* An invalid file must still trigger the overwrite warning. */ }
        const choice = await ask({
          title: '磁盘文件已被其他程序修改', message: target.path + ' 已变化。重新加载会放弃当前编辑，覆盖会替换外部修改。也可以取消后另存为。',
          comparison,
          ok: '覆盖保存', other: '重新加载', danger: true
        })
        if (choice === 'other') replaceContent(doc, before, null)
        if (choice !== 'ok') return false
      }
      const layout = lineLayout(snapshot, doc)
      const data = snapshot === doc.saved && doc.bytes
        ? doc.bytes : encodeDocument(snapshot, { encoding: doc.encoding, eol: doc.eol, layout })
      if (!same || !equalBytes(before, data)) await fs.write(target, data, before)
      Object.assign(doc, { entry: same ? doc.entry : await identify(target), name: target.name, bytes: data,
        saved: snapshot, layout, stamp: null, external: '', updatedAt: Date.now() })
      await remember(doc.entry)
      if (!same || folder.value) refresh.value++
      if (!auto) notify('已写入磁盘 · ' + target.name, 'success')
      return true
    } catch (error) {
      doc.saveFailed=error?.name!=='AbortError'
      if (auto || error === 'CONFLICT' || error === 'MISSING') doc.external = '保存暂停，请检查'
      report(error)
      return false
    } finally {
      doc.saving = false
      busy = false
      persistDrafts()
    }
  }

  function edit(doc, content) {
    if (doc.guide) return
    doc.content = content
    doc.updatedAt = Date.now()
    scheduleSave(doc)
  }

  function scheduleSave(doc) {
    clearTimeout(pending.get(doc))
    pending.delete(doc)
    if (autosave.value && doc.entry && doc.content !== doc.saved && !doc.external) {
      const run = async () => {
        if (busy) { pending.set(doc, setTimeout(run, 600)); return }
        pending.delete(doc)
        if (autosave.value && documents.includes(doc) && doc.content !== doc.saved && !doc.external) {
          await save(doc, { auto: true })
        }
      }
      pending.set(doc, setTimeout(run, 1500))
    }
  }

  async function checkClose(ids) {
    const closing = documents.filter(d => ids.includes(d.id))
    if (busy || closing.some(d => d.saving)) { notify('正在保存，请稍后再关闭。', 'warning'); return false }
    for (const d of closing) {
      clearTimeout(pending.get(d))
      pending.delete(d)
    }
    for (const d of closing) {
      if (d.content === d.saved) continue
      const choice = await ask({ title: '保存对「' + d.name + '」的更改？', message: '选择不保存将丢弃本次修改。', ok: '保存', other: '不保存' })
      if (choice === 'cancel' || (choice === 'ok' && (!await save(d) || d.content !== d.saved))) {
        closing.forEach(scheduleSave)
        return false
      }
    }
    return true
  }

  function remove(ids) {
    for (const doc of documents.filter(d => ids.includes(d.id))) {
      clearTimeout(pending.get(doc))
      pending.delete(doc)
      if (doc.guide) localStorage.setItem("mdviewer-guide-dismissed", "1")
      documents.splice(documents.indexOf(doc), 1)
    }
    persistDrafts()
  }

  let checking = false
  async function checkUpdates() {
    if (checking || document.hidden || busy) return
    checking = true
    try {
      for (const doc of documents.slice()) {
        if (!doc.entry || doc.saving || doc.external) continue
        const entry = doc.entry
        const baseline = doc.bytes
        try {
          const stamp = await fs.stamp(entry)
          if (stamp === doc.stamp) continue
          const bytes = await fs.read(entry)
          if (doc.saving || doc.bytes !== baseline || doc.entry !== entry) continue
          if (!equalBytes(bytes, baseline)) doc.external = '磁盘已更新'
          else doc.stamp = stamp
        } catch { if (doc.entry === entry) doc.external = '文件不可访问' }
      }
    } finally { checking = false }
  }

  async function compareDisk(doc) {
    try {
      const bytes = await fs.read(doc.entry)
      await ask({
        title: '查看差异', message: doc.entry.path, readonly: true, ok: '关闭',
        comparison: { oldText: decodeDocument(bytes).content, text: doc.content, oldLabel: '磁盘版本' }
      })
    } catch (error) { report(error) }
  }

  async function reload(doc) {
    if (!doc.entry || doc.saving) return
    if (doc.content !== doc.saved && await ask({ title: '放弃修改并重新加载？', message: doc.entry.path, ok: '重新加载', danger: true }) !== 'ok') return
    const snapshot = doc.content
    try {
      const bytes = await fs.read(doc.entry)
      if (snapshot === doc.content && !doc.saving) replaceContent(doc, bytes, null)
    } catch (error) { report(error) }
  }

  function unload(e) {
    if (!dirty.value.length && !busy) return
    e.preventDefault()
    e.returnValue = ''
  }

  async function incoming() {
    const entries = await invoke('take_files')
    // A second instance can forward a document while a local edit is still pending.
    const editor = document.querySelector('.paragraph-edit[open]')
    if (editor) await new Promise(resolve => editor.addEventListener('close', resolve, { once: true }))
    for (const entry of entries) await open(fs.nativeEntry(entry))
    return entries.length
  }

  watch(autosave, value => {
    localStorage.setItem('disk-autosave', String(value))
    documents.forEach(scheduleSave)
  })
  watch(() => documents.map(d => d.entry), entries => {
    if (ready && fs.desktop) session('tabs', entries.filter(Boolean)).catch(cacheError)
  })
  let draftTimer
  watch(() => documents.map(d => [d.content, d.saved]), () => {
    clearTimeout(draftTimer)
    draftTimer = setTimeout(persistDrafts, 350)
  })

  onMounted(async () => {
    const load = key => session(key).catch(cacheError)
    const drafts = await load('drafts') || []
    recent.value = await load('recent') || []
    if (fs.desktop) {
      const win = getCurrentWindow()
      disposers.push(await win.onCloseRequested(async e => {
        e.preventDefault()
        if (await beforeClose()) {
          clearTimeout(draftTimer)
          ready = false
          await session('drafts', []).catch(cacheError)
          await win.destroy()
        }
      }))
      disposers.push(await listen('open-files', incoming))
      disposers.push(await listen('image-drop', e => onImages(e.payload)))
      const lastFolder = await load('folder')
      if (lastFolder) await open(lastFolder)
      if (!await incoming()) {
        for (const entry of await load('tabs') || []) await open(entry)
      }
    } else {
      window.addEventListener('beforeunload', unload)
      disposers.push(() => window.removeEventListener('beforeunload', unload))
    }
    for (const draft of drafts) newFile(draft)
    if (drafts.length) notify('已恢复未保存的草稿，请核对后另存为。', 'warning')
    if (!documents.length && !folder.value && !localStorage.getItem('mdviewer-guide-dismissed')) guide()
    ready = true
    if (fs.desktop) session('tabs', documents.map(d => d.entry).filter(Boolean)).catch(cacheError)
    const timer = setInterval(checkUpdates, 3000)
    window.addEventListener('focus', checkUpdates)
    disposers.push(() => { clearInterval(timer); window.removeEventListener('focus', checkUpdates) })
  })

  onUnmounted(() => {
    disposers.forEach(dispose => dispose())
    clearTimeout(draftTimer)
    pending.forEach(clearTimeout)
  })

  return { guide, documents, dirty, folder, recent, refresh, autosave, find, choose, newFile, open, save, edit, compareDisk, reload, remove, forget, checkClose, report }
}
