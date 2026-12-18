import { unzipSync, strFromU8 } from 'fflate'
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'

const chart = '~~~mermaid\nflowchart TD\nA-->B\n~~~'
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII='
async function folder(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.preview-content h1').first().waitFor()
  await page.evaluate(
    async ({ chart, png }) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('资料', { create: true })
      const put = async (name, content) => {
        const f = await dir.getFileHandle(name, { create: true })
        const w = await f.createWritable()
        await w.write(content)
        await w.close()
        return f
      }
      window.dir = dir
      window.doc = await put(
        '接口设计.md',
        '# 接口设计\n\n[[指南#开始|去指南]]\n\n![截图](./a.png)\n\n' + chart + '\n\n搜索词 搜索词\n\n搜索词'
      )
      await put(
        'a.png',
        Uint8Array.from(atob(png), c => c.charCodeAt(0))
      )
      await put(
        '指南.md',
        '# 指南\n\n' + '前言\n\n'.repeat(30) + '## 开始\n\n对应章节\n\n' + '详情\n\n'.repeat(40)
      )
      window.showDirectoryPicker = async () => dir
    },
    { chart, png }
  )
  await page.getByLabel('打开文件夹', { exact: true }).click()
  await expect(page.locator('.tree-row')).toHaveCount(2)
}
test('disk only, pinyin, repeated results, regex, links and reading position', async ({ page }) => {
  await folder(page)
  await expect(page.locator('.library-switch')).toHaveCount(0)
  const search = page.locator('.explorer-search input')
  await search.fill('搜索词')
  await expect(page.locator('.search-hit')).toHaveCount(3)
  await search.fill('^搜索词')
  await page.getByTitle('正则表达式', { exact: true }).click()
  await expect(page.locator('.search-hit')).toHaveCount(2)
  await search.fill('')
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('jksj')
  await page.locator('.command-item').filter({ hasText: '接口设计.md' }).first().click()
  const link = page.locator('.preview-content a').first()
  await link.hover()
  await expect(page.locator('.link-hover')).toContainText('对应章节')
  await link.click()
  await expect(page.locator('.tab-item.active')).toContainText('指南.md')
  await expect(page.locator('.backlinks')).toContainText('引用此文档')
  await expect.poll(() => page.locator('.preview-content').evaluate(el => el.scrollTop)).toBeGreaterThan(300)
  await page.waitForTimeout(300)
  const top = await page.locator('.preview-content').evaluate(el => el.scrollTop)
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.locator('.tab-item.active')).toContainText('接口设计')
  await page.keyboard.press('Alt+ArrowRight')
  await expect.poll(() => page.locator('.preview-content').evaluate(el => el.scrollTop)).toBeCloseTo(top, -1)
})

test('unchanged charts reuse the SVG, code actions and duplicate outline targets', async ({ page }) => {
  await page.goto('/')
  await page.locator('.preview-content').waitFor()
  await page.keyboard.press('Control+n')
  const text =
    '开头\n====\n\n## 章节\n\n' +
    chart +
    '\n\n~~~js\nconst n=42\n~~~\n\n' +
    '文段\n\n'.repeat(32) +
    '## 章节\n\n' +
    '结尾\n\n'.repeat(40)
  const input = page.locator('textarea:visible')
  await input.fill(text)
  await page.keyboard.press('Alt+s')
  const svg = page.locator('.mermaid-chart svg')
  await svg.waitFor()
  const before = await svg.getAttribute('id')
  await input.fill(text + '再次编辑')
  await expect(page.locator('.preview-content')).toContainText('再次编辑')
  expect(await svg.getAttribute('id')).toBe(before)
  const block = page.locator('[data-lang=js]')
  await block.getByText('行号').click()
  await block.getByText('换行').click()
  await expect(block).toHaveClass(/numbered nowrap/)
  await block.locator('.code-language').click()
  await expect(block.locator('pre')).toBeHidden()
  await page.keyboard.press('Alt+h')
  await expect(page.locator('.outline-item')).toHaveCount(3)
  await page.locator('.outline-item').last().click()
  await expect(page.locator('[id="章节-1"]')).toBeInViewport()
  await page.keyboard.press('Control+Equal')
  await expect(input).toHaveCSS('font-size', '17px')
})

test('offline export with local image, diagram, source editing and PNG', async ({ page, context }, info) => {
  await folder(page)
  await page.locator('.tree-link').filter({ hasText: '接口设计' }).first().click()
  const img = page.locator('.preview-content img')
  await expect(img).toHaveJSProperty('naturalWidth', 1)
  await img.click()
  await expect(page.locator('.mermaid-viewer-host img')).toBeVisible()
  await page.keyboard.press('Escape')
  const bar = page.locator('.chart-tools')
  await bar.getByText('源码', { exact: true }).click()
  await page.getByLabel('图表源码').fill('flowchart LR\nA-->Changed')
  await page.getByText('应用到原文').click()
  await expect(page.locator('.mermaid-chart')).toContainText('Changed')
  const pngFile = page.waitForEvent('download', { timeout: 5000 })
  await bar.getByText('PNG', { exact: true }).click()
  expect((await readFile(await (await pngFile).path())).subarray(1, 4).toString()).toBe('PNG')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name:'导出', exact:true }).click()
  await page.getByText('导出离线 HTML').click()
  const path = info.outputPath('offline.html')
  await (await download).saveAs(path)
  const html = await readFile(path, 'utf8')
  expect(html).not.toContain('cdn.jsdelivr.net')
  await page.evaluate(() => window.dir.removeEntry('a.png'))
  await context.setOffline(true)
  const reader = await context.newPage()
  await reader.goto(pathToFileURL(path).href)
  await expect(reader.locator('main img')).toHaveJSProperty('naturalWidth', 1)
  await expect(reader.locator('main .mermaid-chart svg')).toBeVisible()
  await reader.locator('main img').click()
  await expect(reader.locator('dialog')).toBeVisible()
})

test('cancelling close resumes pending autosave and tab history is independent', async ({ page }) => {
  await folder(page)
  await page.locator('.tree-link').filter({ hasText: '接口设计' }).first().click()
  await page.getByRole('switch').click()
  await page.keyboard.press('Alt+v')
  const input = page.locator('textarea:visible')
  await input.fill('自动保存')
  await page.locator('.tab-item.active .tab-close').click()
  await page.locator('dialog').getByText('取消', { exact: true }).click()
  await expect.poll(() => page.evaluate(async () => (await doc.getFile()).text())).toBe('自动保存')
  await input.fill('第二次')
  await page.keyboard.press('Control+n')
  await page.locator('.tab-item').filter({ hasText: '接口设计' }).click()
  await input.focus()
  await page.keyboard.press('Control+z')
  await expect(input).toHaveValue('自动保存')
})

test('drop an external image without overwriting a namesake and resize the editor', async ({ page }) => {
  await folder(page)
  await page.locator('.tree-link').filter({ hasText: '接口设计' }).first().click()
  await expect(page.locator('.tab-item.active')).toContainText('接口设计')
  await page.keyboard.press('Alt+v')
  const input = page.locator('textarea:visible')
  await input.fill('插图')
  await input.dispatchEvent('wheel', { deltaY: -80, ctrlKey: true })
  await expect(input).toHaveCSS('font-size', '17px')
  for (let i = 0; i < 2; i++) {
    await input.evaluate(async el => {
      const transfer = new DataTransfer()
      const file = await (await window.dir.getFileHandle('a.png')).getFile()
      transfer.items.add(new File([file], '图 片.png', { type: 'image/png' }))
      el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    })
    await expect.poll(async () => ((await input.inputValue()).match(/images\//g) || []).length).toBe(i + 1)
  }
  expect(await input.inputValue()).toContain('./images/' + encodeURIComponent('图 片.png'))
  const count = await page.evaluate(async () => {
    const dir = await window.dir.getDirectoryHandle('images')
    let files = 0
    for await (const file of dir.values()) if ((await file.getFile()).size > 0) files++
    return files
  })
  expect(count).toBe(2)
})

test('web links open separately without replacing the document or clipboard', async ({ page, context }) => {
  const url = 'https://example.test/docs?a=1&b=2#intro'
  await context.route('https://example.test/**', route => route.fulfill({ contentType:'text/html', body:'OK' }))
  await page.goto('/')
  await page.locator('.preview-content h1').first().waitFor()
  await page.evaluate(() => {
    window.copies = []
    navigator.clipboard.writeText = async text => window.copies.push(text)
  })
  await page.keyboard.press('Control+n')
  await page.locator('textarea:visible').fill('# 手册\n\n[参考网页](' + url + ')\n\n[回到手册](#手册)')
  await page.keyboard.press('Alt+v')
  const link = page.getByRole('link', { name:'参考网页' })
  const opened = context.waitForEvent('page')
  await link.click()
  const tab = await opened
  await expect(tab).toHaveURL(url)
  expect(await tab.evaluate(() => !window.opener && !document.referrer)).toBe(true)
  await tab.close()
  await page.getByRole('link', { name:'回到手册' }).click()
  await expect(page.locator('.preview-content h1')).toHaveText('手册')
  expect(await page.evaluate(() => window.copies)).toEqual([])
  await page.evaluate(() => { window.open = () => { throw new Error('unavailable') } })
  await link.click()
  await expect(page.getByText('无法打开浏览器，网页链接已复制。')).toBeVisible()
  expect(await page.evaluate(() => window.copies)).toEqual([url])
})

test('migrate local notes to a readable ZIP without changing storage', async ({ page }) => {
  await page.goto('/')
  await page.locator('.preview-content').waitFor()
  const original = JSON.stringify({
    files: [
      { id: '1', type: 'folder', name: '文档' },
      { id: '2', parentId: '1', name: '摘录', content: '之前的内容' }
    ]
  })
  await page.evaluate(value => localStorage.setItem('file_system_v1', value), original)
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('迁移')
  await page.locator('.command-item').filter({ hasText: '迁移旧版' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '本机笔记' }).click()
  const files = unzipSync(await readFile(await (await download).path()))
  expect(strFromU8(files['文档/摘录.md'])).toBe('之前的内容')
  expect(await page.evaluate(() => localStorage.getItem('file_system_v1'))).toBe(original)
})

test('global search covers a single unsaved tab and selects the requested occurrence', async ({ page }) => {
  await page.goto('/')
  await page.locator('.preview-content').waitFor()
  await page.keyboard.press('Control+n')
  const input = page.locator('textarea:visible')
  await input.fill('# 章节\n\n标记 标记')
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('#章节')
  await expect(page.locator('.command-title').filter({ hasText: '章节' })).toHaveCount(1)
  await page.locator('.command-search input').fill('"标记"')
  const hits = page.locator('.command-item')
  await expect(hits).toHaveCount(2)
  await hits.last().click()
  await expect.poll(() => input.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([9, 11])
})

test('diagram viewer provides a navigator when zoomed in and restores the original SVG', async ({ page }) => {
  await page.goto('/')
  const chart = page.locator('.mermaid-chart svg').first()
  await chart.waitFor()
  const id = await chart.getAttribute('id')
  await page.getByTitle('全屏查看图表', { exact: true }).click()
  const viewer = page.locator('.mermaid-viewer')
  await viewer.dispatchEvent('wheel', { deltaY: -1600, clientX: 400, clientY: 250 })
  const map = page.getByRole('button', { name: '缩略图定位' })
  await map.click()
  await viewer.getByRole('button', { name:'适配窗口' }).click()
  await expect(map).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(chart).toHaveAttribute('id', id)
})

test('insert Mermaid from templates and download all diagrams as SVG', async ({ page }) => {
  await page.goto('/')
  await page.locator('.preview-content').waitFor()
  await page.keyboard.press('Control+n')
  const input = page.locator('textarea:visible')
  await input.fill(chart)
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('>插入 Mermaid')
  await page.getByText('插入 Mermaid 图表', { exact: true }).click()
  await page.getByLabel('插入模板').selectOption({ label: '时序图' })
  await page.getByText('应用到原文').click()
  await expect(input).toHaveValue(/A-->B[\s\S]+sequenceDiagram/)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name:'导出', exact:true }).click()
  await page.getByText('批量导出图表 SVG').click()
  const files = unzipSync(await readFile(await (await download).path()))
  expect(Object.keys(files)).toHaveLength(2)
  for (const svg of Object.values(files)) expect(strFromU8(svg)).toContain('<svg')
})
