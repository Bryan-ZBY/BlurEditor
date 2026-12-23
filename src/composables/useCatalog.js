import { computed, ref, shallowRef, watch, onUnmounted } from 'vue'
import * as fs from '../services/disk.js'
import { decodeDocument } from '../services/documentCodec.js'
import { summarize, resolvePath, findMatches, findTextMatches, queryOptions, fuzzy } from '../services/search.js'
import { resolveHeading, parseDocument, documentModel } from '../services/structure.js'

const pause = () => new Promise(r => setTimeout(r, 0))
const maxChars = 32 * 1024 * 1024
export function useCatalog(disk) {
  const files = shallowRef([]),
    scanning = ref(false),
    skipped = ref(0)
  const cache = new Map()
  let generation = 0,
    root = null,
    total = 0
  async function read(entry) {
    const doc = await disk.find(entry)
    if (doc) return doc.content
    const saved = cache.get(entry.path)
    if (saved?.content != null && (fs.desktop || saved.data.entry === entry || await fs.sameEntry(saved.data.entry, entry)))
      return saved.content
    return decodeDocument(await fs.read(entry)).content
  }
  async function refresh() {
    const ticket = ++generation
    const dir = disk.folder.value
    if (dir !== root) {
      root = dir
      cache.clear()
      total = 0
      files.value = []
    }
    if (!dir) {
      scanning.value = false
      skipped.value = 0
      return
    }
    scanning.value = true
    skipped.value = 0
    const seen = new Set(),
      next = []
    const queue = [dir]
    let publish = performance.now()
    // Read only changed files, give input and cancellation a turn between batches.
    while (queue.length && ticket === generation) {
      const parent = queue.shift()
      let children
      try {
        children = await fs.children(parent, true)
      } catch {
        skipped.value++
        continue
      }
      for (const entry of children) {
        if (ticket !== generation) return
        if (entry.folder) {
          queue.push(entry)
          continue
        }
        try {
          const path = entry.path
          const stamp = entry.stamp || (await fs.stamp(entry))
          let record = cache.get(path)
          if (record?.stamp !== stamp) {
            const { content } = decodeDocument(await fs.read(entry))
            if (ticket !== generation) return
            const data = summarize(content, entry)
            total -= record?.content?.length || 0
            const keep = total + content.length <= maxChars
            record = { stamp, data, content: keep ? content : null }
            if (keep) total += content.length
            cache.set(path, record)
          }
          seen.add(path)
          next.push(record.data)
        } catch {
          if (ticket === generation) skipped.value++
        }
        if (performance.now() - publish > 100) {
          if (ticket !== generation) return
          files.value = next.slice()
          await pause()
          publish = performance.now()
        }
      }
    }
    if (ticket !== generation) return
    for (const [key, value] of cache)
      if (!seen.has(key)) {
        total -= value.content?.length || 0
        cache.delete(key)
      }
    files.value = next
    scanning.value = false
  }
  watch([disk.folder, disk.refresh], refresh, { immediate: true })
  let focusTimer
  function focus() {
    clearTimeout(focusTimer)
    focusTimer = setTimeout(() => {
      if (!scanning.value) refresh()
    }, 400)
  }
  window.addEventListener('focus', focus)
  onUnmounted(() => {
    generation++
    clearTimeout(focusTimer)
    window.removeEventListener('focus', focus)
  })

  // Unsaved edits shadow the corresponding on-disk index, never the reverse.
  const edits = shallowRef(new Map())
  watch(
    () =>
      disk.folder.value
        ? disk.documents.filter(d => d.saved !== d.content).map(d => [d.entry, d.content, d])
        : [],
    (items, old, cleanup) => {
      const timer = setTimeout(() => {
        const next = new Map()
        for (const [entry, text, doc] of items)
          if (entry) {
            const old = edits.value.get(entry.path)
            next.set(entry.path, old?.text === text ? old : { text, data: summarize(text, entry, documentModel(doc, text)) })
          }
        edits.value = next
      }, 180)
      cleanup(() => clearTimeout(timer))
    }
  )
  const records = computed(() => files.value.map(f => edits.value.get(f.entry.path)?.data || f))
  const entries = computed(() => files.value.map(f => f.entry))
  const references = computed(() => {
    const refs = new Map()
    const byName = new Map()
    for (const e of entries.value) {
      const key = e.name.toLowerCase()
      if (!byName.has(key)) byName.set(key, [])
      byName.get(key).push(e)
    }
    for (const item of records.value)
      for (const link of item.links) {
        try {
          const base = decodeURIComponent(link.href.split(/[?#]/)[0])
            .replaceAll('\\', '/')
            .split('/')
            .pop()
            .toLowerCase()
          const matches = resolvePath(
            item.entry.path,
            link.href,
            link.wiki,
            byName.get(base) || byName.get(base + '.md') || []
          )
          if (matches.length !== 1 || matches[0].path === item.entry.path) continue
          const path = matches[0].path
          if (!refs.has(path)) refs.set(path, [])
          refs.get(path).push({ ...link, entry: item.entry })
        } catch {}
      }
    return refs
  })
  async function locate(doc, href, wiki) {
    if (!doc?.entry) throw new Error('请先保存文档。')
    const anchor = decodeURIComponent(href.split('#').slice(1).join('#'))
    let entry
    if (href.startsWith('#')) entry = doc.entry
    else if (wiki) {
      const matches = resolvePath(doc.entry.path, href, true, entries.value)
      if (matches.length > 1) return { choices: matches, anchor }
      entry = matches[0]
      if (!entry) {
        const path = href.split('#')[0]
        entry = await fs.relative(
          doc.entry,
          /\.(md|txt|markdown|mdown|mdx)$/i.test(path) ? path : path + '.md'
        )
      }
    } else entry = await fs.relative(doc.entry, href)
    if (!/\.(md|txt|markdown|mdown|mdx)$/i.test(entry.name)) throw new Error('仅支持文档链接。')
    return { entry, anchor }
  }
  async function resolve(doc, href, wiki) {
    const result = await locate(doc, href, wiki)
    if (result.choices) return result
    const {entry, anchor} = result
    const content = await read(entry)
    const heading = anchor && resolveHeading(parseDocument(content).headings, anchor)
    if (anchor && !heading) throw new Error('未找到章节「' + anchor + '」')
    const line = heading?.line
    return {
      entry,
      line,
      heading: heading?.text,
      preview: content
        .split('\n', (line || 0) + 30)
        .slice(line || 0, heading?.end)
        .join('\n')
        .slice(0, 1600)
    }
  }

  function search(term, sensitive, regex, show, onError, limit = 5000, bodyOnly = false) {
    let aborted = false,
      worker,
      timer
    const { kind, term: q } = queryOptions(term, regex)
    const source = records.value
    const hits = []
    const add = (f, extra = {}) => hits.length < limit && hits.push({ entry: f.entry, ...extra })
    const matchNames = (items, key) => fuzzy(items, q, key, limit)
    if (kind === 'file:' || (kind === 'all' && !bodyOnly)) {
      for (const f of matchNames(source, f => f.key)) if (!sensitive || f.name.includes(q)) add(f)
    } else if (kind === 'path:' || kind === 'ext:') {
      for (const f of source)
        if (
          kind === 'path:'
            ? f.entry.path.toLowerCase().includes(q.toLowerCase())
            : f.name.toLowerCase().endsWith('.' + q.toLowerCase())
        )
          add(f)
    } else if (kind === '#') {
      const rows = source.flatMap(f => f.headings.map(h => ({ f, h })))
      for (const { f, h } of matchNames(rows, row => row.h.key)) add(f, { line: h.line, query: h.text })
    }
    const finish = () => {
      worker?.terminate()
      clearTimeout(timer)
    }
    const fail = e => {
      finish()
      if (!aborted) onError(e.message)
    }
    async function body() {
      if (!['all', 'exact', 'regex', 'has:', 'is:'].includes(kind)) return show(hits, true)
      if (regex) {
        // Untrusted regular expressions are interruptible even in a file:// build.
        const script = 'onmessage=e=>postMessage((' + findTextMatches.toString() + ')(...e.data))'
        const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
        worker = new Worker(url)
        URL.revokeObjectURL(url)
      }
      let last = performance.now()
      for (const f of source) {
        if (aborted || hits.length >= limit) break
        let text
        try {
          text = kind === 'is:' || kind === 'has:' ? '' :
            edits.value.get(f.entry.path)?.text ?? cache.get(f.entry.path)?.content ?? (await read(f.entry))
        } catch {
          continue
        }
        if (aborted) return
        const args = [text, kind, q, sensitive, limit - hits.length]
        const rows = worker
          ? await new Promise((resolve, reject) => {
              worker.onerror = e => {
                e.preventDefault()
                reject(new Error('正则表达式无效'))
              }
              timer = setTimeout(() => reject(new Error('正则搜索超时，请简化表达式')), 2000)
              worker.onmessage = e => {
                clearTimeout(timer)
                resolve(e.data)
              }
              worker.postMessage(args)
            })
          : findMatches(...args, f.features)
        for (const row of rows) add(f, row)
        if (performance.now() - last > 14) {
          if (!aborted) show(hits.slice(), false)
          await pause()
          last = performance.now()
        }
      }
      finish()
      if (!aborted) show(hits, true)
    }
    body().catch(fail)
    return () => {
      aborted = true
      finish()
    }
  }
  return { files: records, refresh, scanning, skipped, search, resolve, locate, references, read }
}
