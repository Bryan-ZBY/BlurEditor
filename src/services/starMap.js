// Paths, not basenames, identify documents. Use the catalog's resolved links so
// a star and the reader's backlinks always refer to the same files.
import { Color, SRGBColorSpace } from 'three'

const starColors = ['#a99aff','#52e2d1','#ffb66e','#73baff','#fb93bc','#d2ec86','#ba90f5','#71d8ff']

export function makeStarMap(files, references, root) {
  const nodes = new Map(), edges = [], groups = new Map()
  for (const file of files) {
    const { path, name } = file.entry
    const relative = path.slice(root.length).replaceAll('\\','/').replace(/^\/+/,'')
    const folder = relative.slice(0, Math.max(0, relative.lastIndexOf('/')))
    if (!groups.has(folder)) groups.set(folder, { folder, count: 0 })
    const group = groups.get(folder)
    group.count++
    nodes.set(path, {
      path, file, group, name: name.replace(/\.(md|markdown|mdown|mdx|txt)$/i,''),
      incoming: new Map(), outgoing: new Map(), neighbors: new Set()
    })
  }
  const folders = [...groups.values()].sort((a,b) => a.folder.localeCompare(b.folder))
  folders.forEach((group,i) => {
    group.color = starColors[i] || '#' + new Color().setHSL(i*.618034 % 1, .8, .73, SRGBColorSpace).getHexString()
  })

  for (const [path, refs] of references) {
    const target = nodes.get(path)
    if (!target) continue
    for (const ref of refs) {
      const source = nodes.get(ref.entry.path)
      if (!source || source === target) continue
      // Keep each direction and the first source line, draw only one arc per pair.
      const existing = source.outgoing.get(path)
      if (existing) { existing.count++; continue }
      const link = { source, target, line:ref.line, count:1 }
      source.outgoing.set(path, link)
      target.incoming.set(source.path, link)
      if (!source.neighbors.has(path)) edges.push(link)
      source.neighbors.add(path)
      target.neighbors.add(source.path)
    }
  }
  const list = [...nodes.values()].sort((a,b) =>
    b.neighbors.size - a.neighbors.size || a.path.localeCompare(b.path))
  return { list, nodes, edges, folders }
}

export function searchStars(list, term) {
  const q = term.trim().toLowerCase()
  if (!q) return list
  const matches = [], others = []
  for (const node of list) {
    if (node.file.key.toLowerCase().includes(q)) matches.push(node)
    else if (node.group.folder.toLowerCase().includes(q) ||
      node.file.headings.some(h => h.key.toLowerCase().includes(q))) others.push(node)
  }
  return matches.concat(others)
}

// A sunflower distribution gives small and large folders the same minimum
// spacing without a force simulation. Assign angular sectors to directories,
// keeping the highest-degree documents near the centre of each sector.
export function starLayout(list) {
  const slots = list.map((_, i) => {
    const angle = i * 2.399963229728653
    const r = Math.sqrt(i / list.length)
    return {
      x: r * Math.cos(angle), y: r * Math.sin(angle),
      z: Math.sin(i * 31.78) * .33, angle: angle % (2 * Math.PI), i
    }
  })
  const positions = new Map()
  if (!slots.length) return positions
  positions.set(list[0].path, slots[0])
  const byFolder = new Map()
  for (const node of list.slice(1)) {
    if (!byFolder.has(node.group)) byFolder.set(node.group, [])
    byFolder.get(node.group).push(node)
  }
  slots.sort((a,b) => a.angle - b.angle)
  let offset = 1
  for (const group of byFolder.values()) {
    const sector = slots.slice(offset, offset + group.length).sort((a,b) => a.i - b.i)
    group.forEach((node,i) => positions.set(node.path, sector[i]))
    offset += group.length
  }
  return positions
}
