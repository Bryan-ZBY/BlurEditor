import { zipSync, strToU8 } from 'fflate'

export function collectNotes(data) {
  if (!Array.isArray(data?.files)) throw new Error('无法识别旧版备份。')
  const index = new Map(data.files.map((f) => [f.id, f]))
  const names = new Set()
  const files = Object.create(null)
  function safe(value) {
    return String(value || '未命名')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/[ .]+$/, '_')
      .replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, '_$&')
  }
  for (const file of data.files) {
    if (file.type === 'folder') continue
    const seen = new Set([file.id])
    const path = []
    let archived = file.isArchived
    for (let f = index.get(file.parentId); f && !seen.has(f.id); f = index.get(f.parentId)) {
      seen.add(f.id)
      archived ||= f.isArchived
      path.unshift(safe(f.name))
    }
    if (archived) path.unshift('旧版回收站')
    const base = [...path, safe(file.name).replace(/\.md$/i, '')].join('/')
    let name = base + '.md'
    for (let i = 2; names.has(name.toLowerCase()); i++) name = base + ' (' + i + ').md'
    names.add(name.toLowerCase())
    files[name] = strToU8(String(file.content ?? ''))
  }
  if (!names.size) throw new Error('没有可迁移的笔记。')
  return files
}

export async function migrateNotes(ask) {
  const raw = localStorage.getItem('file_system_v1')
  const choice = await ask({
    title: '迁移旧版笔记',
    message: '按原目录打包为 Markdown，不改写源数据。若此页面无法访问旧笔记，请选择旧版 JSON 备份。',
    ok: raw ? '本机笔记' : '选择备份',
    other: raw ? '选择备份' : undefined
  })
  if (choice === 'cancel') return
  let input = raw
  if (!raw || choice === 'other') {
    const picker = document.createElement('input')
    picker.type = 'file'
    picker.accept = '.json'
    const file = await new Promise((resolve) => {
      picker.onchange = () => resolve(picker.files[0])
      picker.oncancel = () => resolve(null)
      picker.click()
    })
    if (!file) return
    input = await file.text()
  }
  const archive = zipSync(collectNotes(JSON.parse(input)))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([archive], { type: 'application/zip' }))
  a.download = 'MDViewer-旧版笔记.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
