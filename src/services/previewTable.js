import { addDividers } from './tableWidths.js'

const number = /^[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:e[+-]?\d+)?(?:\s*(?:%|‰|ms|s|mm|cm|kg|[kmgt]?i?b))?$/i

export function prepareTable(table, token, interactive) {
  const header = table.tHead?.rows[0]
  if (!header) return
  const rows = table.tBodies[0]?.rows
  if (rows?.length) {
    for (const cell of header.cells) {
      const index = cell.cellIndex
      if (token.align[index]) continue
      let count = 0
      for (const row of rows) {
        const value = row.cells[index]?.textContent.trim()
        if (!value || value === '—') continue
        if (!number.test(value)) { count = 0; break }
        count++
      }
      if (!count) continue
      cell.dataset.number = ''
      for (const row of rows) row.cells[index]?.setAttribute('data-number','')
    }
  }
  // Column widths are stored on the colgroup, independently of hover state.
  const group = document.createElement('colgroup')
  for (let i=0; i<header.cells.length; i++) group.append(document.createElement('col'))
  table.prepend(group)
  if (!interactive || !header.cells.length) return

  addDividers(table)
  const shell = document.createElement('div')
  shell.className = 'preview-table'
  if (header.cells.length <= 3) shell.classList.add('compact-table')
  const port = document.createElement('div')
  port.className = 'table-scroll custom-scrollbar'
  const tools = document.createElement('div')
  tools.className = 'table-tools'
  tools.setAttribute('role', 'group')
  tools.setAttribute('aria-label', '表格操作')
  for (const [action, label, name] of [
    ['copy', '复制', '复制表格'], ['filter', '筛选', '筛选表格'],
    ['wide','铺开','临时铺开表格'], ['width', '表宽', '调整表格宽度'], ['pin', '固定首列', '固定首列'], ['expand', '放大', '放大表格']
  ]) {
    const button = document.createElement('button')
    button.type = 'button'
    if (action === 'width') {
      button.className = 'table-width-button'
      button.dataset.tip = '拖动调整总宽，点击设置或重置宽度'
      button.setAttribute('aria-haspopup','dialog')
    } else button.dataset.tableAction = action
    button.dataset.label = label
    button.setAttribute('aria-label', name)
    if (action === 'pin') button.setAttribute('aria-pressed', 'false')
    if (action === 'expand') button.className = 'table-expand'
    tools.append(button)
  }
  table.replaceWith(shell)
  shell.append(tools, port)
  port.append(table)
}

export function highlightColumn(event) {
  if (event.pointerType === 'touch') return
  const cell = event.target.closest('td')
  if (!cell) return
  const table = cell.closest('table')
  const next = event.relatedTarget?.closest?.('td')
  if (next?.cellIndex === cell.cellIndex && next.closest('table') === table) return
  const header = table.tHead?.rows[0]?.cells[cell.cellIndex]
  header?.toggleAttribute('data-column-active', event.type === 'pointerover')
}

export function toTSV(table) {
  return Array.from(table.rows, row => Array.from(row.cells, cell => {
    const value = cell.textContent.replace(/[\t\n\r]+/g,' ').trim()
    // Paste into spreadsheets as text, including cells starting with a formula.
    return /^[=+@-]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? "'"+value : value
  }).join('\t')).join('\n')
}

export function tableEdges(shell, port) {
  const range = port.scrollWidth - port.clientWidth
  shell.classList.toggle('can-left', port.scrollLeft > 1)
  shell.classList.toggle('can-right', port.scrollLeft < range - 1)
}

// A find result can be off screen or covered by the pinned column.
export function revealTableCell(cell, range) {
  const port = cell.closest('.table-scroll')
  if (!port || !port.parentElement.classList.contains('is-wide')) return
  const pinned = port.parentElement.classList.contains('pinned')
  if (pinned && !cell.cellIndex) return
  const inset = pinned ? cell.parentElement.cells[0].offsetWidth : 0
  const bounds = port.getBoundingClientRect()
  const hit = (range || cell).getBoundingClientRect()
  if (hit.left < bounds.left + inset + 12 || hit.right > bounds.right - 12)
    port.scrollLeft += (hit.left + hit.right - bounds.left - bounds.right - inset) / 2
}

// Horizontal overflow creates a separate sticky container. Only wide tables
// need to follow the article's vertical scroll manually.
export function observeTables(root) {
  const wide = new Set()
  const visible = new Set()
  function follow(port, top) {
    const table = port.firstElementChild
    const offset = Math.max(0, Math.min(top - table.getBoundingClientRect().top - table.clientTop,
      table.clientHeight - table.tHead.offsetHeight))
    table.tHead.style.transform = 'translateY(' + offset + 'px)'
  }
  function measure(port) {
    const table = port.firstElementChild
    const shell = port.parentElement
    if (!shell || !table?.tHead) return
    const overflow = table.offsetWidth > port.clientWidth + 1
    shell.classList.toggle('is-wide', overflow)
    if (overflow) {
      wide.add(port)
      follow(port, root.getBoundingClientRect().top)
    } else {
      wide.delete(port)
      table.tHead.style.transform = ''
    }
    tableEdges(shell, port)
  }
  const sizes = new ResizeObserver(entries => {
    const ports = new Set(entries.map(({target}) => target.closest('.table-scroll')))
    for (const port of ports) if (port && root.contains(port)) measure(port)
  })
  const view = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting && root.contains(target)) {
        visible.add(target)
        if (wide.has(target)) follow(target, root.getBoundingClientRect().top)
      } else visible.delete(target)
    }
  }, {root})
  function onScroll({target}) {
    if (target === root) {
      if (!wide.size) return
      const top = root.getBoundingClientRect().top
      for (const port of visible) if (wide.has(port)) follow(port, top)
    } else if (target.classList.contains('table-scroll')) tableEdges(target.parentElement, target)
  }
  root.addEventListener('scroll', onScroll, true)
  function track(shell, add) {
    if (!shell.classList?.contains('preview-table')) return
    const port = shell.querySelector('.table-scroll')
    if (!port?.firstElementChild?.tHead) return
    if (add) {
      sizes.observe(port)
      sizes.observe(port.firstElementChild)
      view.observe(port)
    } else {
      sizes.unobserve(port)
      sizes.unobserve(port.firstElementChild)
      view.unobserve(port)
      visible.delete(port)
      wide.delete(port)
    }
  }
  const mutations = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) track(node, false)
      for (const node of record.addedNodes) track(node, true)
    }
  })
  mutations.observe(root, {childList:true})
  for (const shell of root.querySelectorAll(':scope > .preview-table')) track(shell, true)
  return () => {
    root.removeEventListener('scroll', onScroll, true)
    mutations.disconnect()
    view.disconnect()
    sizes.disconnect()
  }
}
