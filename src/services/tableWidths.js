// Keep the reading layout on the rendered table. The Markdown and its tokens
// are also used for exports, excerpts and text editing.
const layouts = new WeakMap()
export const minColumn = 60

export function addDividers(table) {
  for (const cell of table.tHead.rows[0].cells) {
    const handle = document.createElement('span')
    handle.className = 'table-divider'
    handle.dataset.tip = '拖动调整列宽，双击输入宽度'
    handle.setAttribute('role', 'separator')
    handle.setAttribute('aria-orientation', 'vertical')
    handle.setAttribute('aria-label', '调整第 ' + (cell.cellIndex + 1) + ' 列宽度')
    cell.append(handle)
  }
}

export function savedWidths(table) {
  return layouts.get(table)
}

export function measureWidths(table) {
  return savedWidths(table) || Array.from(table.tHead.rows[0].cells, cell => cell.getBoundingClientRect().width)
}

export function totalWidth(widths, border) {
  return widths.reduce((sum, width) => sum + width, border)
}

export function resizeWidths(widths, border, index, value) {
  if (index >= 0) return widths.map((width, i) => i === index ? Math.max(minColumn, value) : width)

  // Reserve the minimum for columns that hit it, then distribute the remaining
  // space in proportion to the original widths. Always start from the drag origin.
  let space = Math.max(value - border, widths.length * minColumn)
  let weight = totalWidth(widths, 0)
  const next = Array(widths.length)
  for (const i of widths.map((_, i) => i).sort((a,b) => widths[a] - widths[b])) {
    next[i] = Math.max(minColumn, space * widths[i] / weight)
    space -= next[i]
    weight -= widths[i]
  }
  return next
}

export function applyWidths(table, widths) {
  const cols = table.querySelector('colgroup').children
  if (widths && widths.length !== cols.length) return
  const width = widths ? totalWidth(widths, table.clientLeft * 2) + 'px' : ''
  if (widths) layouts.set(table, widths)
  else layouts.delete(table)
  table.classList.toggle('table-sized', !!widths)
  table.style.width = width
  table.closest('.preview-table')?.style.setProperty('--table-width', width)
  for (let i = 0; i < cols.length; i++) cols[i].style.width = widths ? widths[i] + 'px' : ''
}
