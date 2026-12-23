import { invoke, isTauri } from '@tauri-apps/api/core'
import { Buffer } from 'buffer'
import { equalBytes, textFile, validName } from './documentCodec.js'

export const desktop = isTauri()
export const canPick = desktop || typeof window.showOpenFilePicker === 'function'
const types = [
  {
    description: 'Markdown 和纯文本',
    accept: { 'text/plain': ['.md', '.markdown', '.txt', '.mdown', '.mdx'] }
  }
]
const base64 = data => Buffer.from(data).toString('base64')
const collator = new Intl.Collator('zh-CN', { numeric: true })
const maxBytes = 32 * 1024 * 1024
const join = (dir, name) => dir.path + (desktop ? '\\' : '/') + validName(name)

export function nativeEntry({ path, folder = false, stamp }) {
  return { path, stamp, name: path.split('\\').pop(), folder }
}

export function webEntry(handle, parent = null) {
  const folder = handle.kind === 'directory'
  return {
    name: handle.name,
    handle,
    folder,
    parent: parent?.handle,
    root: parent?.root || (folder ? handle : null),
    path: parent ? join(parent, handle.name) : handle.name
  }
}

export async function authorize(entry, write = false) {
  if (!entry?.handle?.requestPermission) return
  const mode = write ? 'readwrite' : 'read'
  if ((await entry.handle.requestPermission({ mode })) !== 'granted')
    throw new Error('未获得文件权限，请重新打开。')
}

export async function pick(mode, name = '') {
  if (desktop) {
    const path = await invoke('choose', { mode, name })
    return path && nativeEntry({ path, folder: mode === 'folder' })
  }
  if (!canPick) throw new Error('当前浏览器不支持直接读写，请使用桌面版或 Chrome / Edge。')
  if (mode === 'folder') return webEntry(await window.showDirectoryPicker())
  if (mode === 'save') return webEntry(await window.showSaveFilePicker({ suggestedName: name, types }))
  const [handle] = await window.showOpenFilePicker({ types })
  return webEntry(handle)
}

export async function sameEntry(a, b) {
  if (!a || !b) return false
  return desktop ? a.path.toLowerCase() === b.path.toLowerCase() : a.handle.isSameEntry(b.handle)
}

export function entryLabel(entry, siblings) {
  if (!siblings.some(other => other !== entry && other.name === entry.name)) return entry.name
  const parent = entry.path.split(/[\\/]/).at(-2)
  return entry.name + ' · ' + (parent || entry.ordinal || siblings.indexOf(entry) + 1)
}

export async function children(dir, catalog = false) {
  let entries = []
  if (desktop) {
    entries = (await invoke(catalog ? 'catalog_dir' : 'list_dir', { path: dir.path })).map(nativeEntry)
  } else {
    for await (const handle of dir.handle.values()) {
      if (handle.kind === 'directory' || textFile.test(handle.name)) entries.push(webEntry(handle, dir))
    }
  }
  return entries
    .filter(item => !['.git', 'node_modules', '.svn'].includes(item.name))
    .sort((a, b) => Number(b.folder) - Number(a.folder) || collator.compare(a.name, b.name))
}

export async function stamp(entry) {
  if (desktop) return invoke('stamp', { path: entry.path })
  const file = await entry.handle.getFile()
  return file.lastModified + '-' + file.size
}

export async function read(entry) {
  if (desktop) return new Uint8Array(Buffer.from(await invoke('read_bytes', { path: entry.path }), 'base64'))
  const file = await entry.handle.getFile()
  if (file.size > maxBytes) throw new Error('文件超过 32 MB')
  return new Uint8Array(await file.arrayBuffer())
}

export async function localLinkEntry(doc, target) {
  if (!target) throw new Error('无效的本地文件链接。')
  if (target.absolute) {
    if (!desktop) throw new Error('浏览器无法读取绝对路径。请用桌面版打开，或从已授权的文件夹使用相对链接。')
    return resolveLocal({ path:target.path.slice(0,3).replace('/', '\\') }, target.path.slice(3))
  }
  if (!doc) throw new Error('请先保存文档，再使用相对路径定位文件。')
  return resolveLocal(doc, target.path)
}

export async function readSource(entry, preview = false) {
  if (!desktop) {
    if (!preview) return { entry, bytes: await read(entry) }
    const file = await entry.handle.getFile()
    if (file.size > 4 * 1024 * 1024) throw new Error('文件较大，请点击链接查看源码。')
    return { entry, bytes:new Uint8Array(await file.arrayBuffer()) }
  }
  const result = await invoke('read_source', { path: entry.path, preview })
  if (!result) return null
  // A drive-letter link may use a short Windows name while the relative link
  // resolves against a canonical long name. Use the path from the same read.
  const [path, data] = result
  return { entry:nativeEntry({ path }), bytes:new Uint8Array(Buffer.from(data, 'base64')) }
}

export function openSourceEditor(entry, editor, line) {
  return invoke('open_source_editor', { path: entry.path, editor, line })
}

export async function write(entry, data, before) {
  if (data.length > maxBytes) throw new Error('文件超过 32 MB')
  if (desktop) {
    return invoke('write_bytes', {
      path: entry.path,
      data: base64(data),
      before: before ? base64(before) : null
    })
  }
  const writer = await entry.handle.createWritable({ mode: 'exclusive' })
  try {
    await writer.write(data)
    if (before && !equalBytes(await read(entry), before)) throw new Error('CONFLICT')
    await writer.close()
  } catch (e) {
    await writer.abort().catch(() => {})
    throw e
  }
}

export async function create(dir, name, folder = false, data = new Uint8Array()) {
  const path = join(dir, name)
  if (desktop) {
    const entry = nativeEntry({ path, folder })
    if (folder) await invoke('new_folder', { path })
    else await write(entry, data, null)
    return entry
  }
  await authorize(dir, true)
  try {
    await dir.handle[folder ? 'getDirectoryHandle' : 'getFileHandle'](name)
    throw new Error('目标已存在')
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e
  }
  const handle = folder
    ? await dir.handle.getDirectoryHandle(name, { create: true })
    : await dir.handle.getFileHandle(name, { create: true })
  const entry = webEntry(handle, dir)
  if (!folder && data.length) await write(entry, data, new Uint8Array())
  return entry
}

export function manage(action, entry, dir, name) {
  if (!desktop) throw new Error('请在桌面版中管理磁盘文件。')
  return invoke('manage', { action, path: entry.path, dest: dir ? join(dir, name) : null })
}

export function revealLink(entry) {
  return invoke('reveal_link', { path: entry.path })
}

export function openWebUrl(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('仅支持 HTTP 和 HTTPS 网页链接')
  if (desktop) return invoke('open_web_url', { url })
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function relative(entry, url) {
  const value = decodeURIComponent(url.split(/[?#]/)[0]).replaceAll('\\', '/')
  return resolveLocal(entry, value)
}

async function resolveLocal(entry, value) {
  if (!value || value.startsWith('/') || value.includes(':')) throw new Error('仅支持相对路径')
  if (!desktop && !entry.root) throw new Error('请先打开所在文件夹以授权相对路径访问。')
  const parts = desktop ? entry.path.split('\\').slice(0, -1) : entry.path.split('/').slice(1, -1)
  for (const part of value.split('/')) {
    if (part === '..') {
      if (parts.length <= (desktop ? 1 : 0)) throw new Error('链接超出已打开的目录。')
      parts.pop()
    } else if (part && part !== '.') parts.push(validName(part))
  }
  if (desktop) return nativeEntry({ path: parts.join('\\') })
  let dir = webEntry(entry.root)
  for (const part of parts.slice(0, -1)) dir = webEntry(await dir.handle.getDirectoryHandle(part), dir)
  return webEntry(await dir.handle.getFileHandle(parts.at(-1)), dir)
}

export async function pasteImage(entry, blob) {
  const name = 'paste-' + crypto.randomUUID() + '.png'
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (desktop) await invoke('paste_image', { path: entry.path, name, data: base64(bytes) })
  else {
    if (!entry.parent) throw new Error('请从已授权的文件夹打开文档后再粘贴截图。')
    await authorize({ handle: entry.parent }, true)
    const folder = await entry.parent.getDirectoryHandle('images', { create: true })
    await create(webEntry(folder), name, false, bytes)
  }
  return './images/' + name
}

export async function insertImage(entry, image) {
  if (!image) throw new Error('无法读取图片，单次拖放上限为 32 MiB。')
  const name = desktop ? nativeEntry(image).name : image.file.name
  if (!/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(name)) throw new Error('图片格式无效')
  const escape = parts =>
    './' + parts.map(p => encodeURIComponent(p).replaceAll('(', '%28').replaceAll(')', '%29')).join('/')
  if (desktop) {
    const base = entry.path.slice(0, entry.path.lastIndexOf('\\') + 1)
    if (image.path.toLowerCase().startsWith(base.toLowerCase())) {
      return { name, url: escape(image.path.slice(base.length).split('\\')) }
    }
    const file = 'paste-' + crypto.randomUUID() + '.' + name.split('.').pop().toLowerCase()
    await invoke('paste_image', { path: entry.path, name: file, data: image.data })
    return { name, url: escape(['images', file]) }
  }
  if (!entry.parent) throw new Error('请先通过「打开文件夹」授权文档目录。')
  if (image.handle && entry.parent.resolve) {
    const parts = await entry.parent.resolve(image.handle)
    if (parts) return { name, url: escape(parts) }
  }
  if (image.file.size > maxBytes) throw new Error('文件超过 32 MB')
  await authorize({ handle: entry.parent }, true)
  const folder = await entry.parent.getDirectoryHandle('images', { create: true })
  const bytes = new Uint8Array(await image.file.arrayBuffer())
  let file = validName(name)
  try {
    await folder.getFileHandle(file)
    file = file.replace(/(\.[^.]+)$/, '-' + crypto.randomUUID() + '$1')
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e
  }
  await create(webEntry(folder), file, false, bytes)
  return { name, url: escape(['images', file]) }
}

export async function imageBlob(entry, src) {
  const bytes = await read(await relative(entry, src))
  const ext = src.split(/[?#]/)[0].split('.').pop().toLowerCase()
  return new Blob([bytes], { type: 'image/' + ({ jpg: 'jpeg', svg: 'svg+xml' }[ext] || ext) })
}
