import { expect, test } from '@playwright/test'

const treeButton = (page, name) => page.locator('.tree-row').getByRole('button', {name, exact:true})

test.beforeEach(async ({page}) => {
  await page.goto('/')
  await page.locator('.preview-content h1').first().waitFor()
  await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('常用文档', {create:true})
    const docs = await root.getDirectoryHandle('手册', {create:true})
    const nested = await docs.getDirectoryHandle('附录', {create:true})
    const other = await root.getDirectoryHandle('笔记', {create:true})
    await nested.getFileHandle('参数.md', {create:true})
    await other.getFileHandle('记录.md', {create:true})
    for (let i=1; i<=18; i++) await docs.getFileHandle('说明'+i+'.md', {create:true})
    window.showDirectoryPicker = async () => root
  })
  await page.getByLabel('打开文件夹', {exact:true}).click()
  // Let the independent search index finish before counting tree reads.
  const search = page.locator('.explorer-search input')
  await search.fill('参数')
  await expect(page.locator('.tree-hint')).toHaveText(/^1 个文件 · 1 条$/)
  await search.fill('')
  await expect(page.locator('.tree-row')).toHaveCount(2)
  await page.evaluate(() => {
    const values = FileSystemDirectoryHandle.prototype.values
    const gate = new Promise(resolve => { window.releaseRead = resolve })
    window.reads = []
    FileSystemDirectoryHandle.prototype.values = async function* () {
      window.reads.push(this.name)
      if (this.name === '手册') await gate
      yield* values.call(this)
    }
  })
})

test('opening and closing a slow folder keeps its button stationary and skips unrelated reads', async ({page}) => {
  const docs = treeButton(page, '手册')
  const before = await docs.boundingBox()
  await docs.click()
  await expect(docs).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('.tree-hint')).toHaveCount(0)
  expect(await docs.boundingBox()).toEqual(before)
  await page.evaluate(() => window.releaseRead())
  await expect(page.locator('.tree-row')).toHaveCount(21)
  expect(await docs.boundingBox()).toEqual(before)
  await docs.press('Space')
  await expect(page.locator('.tree-row')).toHaveCount(2)
  await expect(docs).toBeFocused()
  expect(await docs.boundingBox()).toEqual(before)
  expect(await page.evaluate(() => window.reads)).toEqual(['手册'])
})

test('a closed branch ignores a late read and reopens with its nested expansion intact', async ({page}) => {
  const docs = treeButton(page, '手册')
  await docs.click()
  await expect(docs).toHaveAttribute('aria-busy', 'true')
  await docs.click()
  await treeButton(page, '笔记').click()
  await expect(treeButton(page, '记录.md')).toBeVisible()
  await page.evaluate(() => window.releaseRead())
  await expect(docs).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.tree-row')).toHaveCount(3)
  await docs.click()
  await treeButton(page, '附录').click()
  const file = treeButton(page, '参数.md')
  await expect(file).toBeVisible()
  await docs.click()
  await expect(file).toHaveCount(0)
  await docs.click()
  await expect(file).toBeVisible()
  await expect(treeButton(page, '记录.md')).toBeVisible()
  expect(await page.evaluate(() => window.reads)).toEqual(['手册','笔记','手册','附录','手册','附录'])
})
