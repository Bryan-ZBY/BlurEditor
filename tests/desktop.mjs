import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { strict as assert } from 'node:assert'
import { createServer } from 'node:net'

const work = await mkdtemp(join(tmpdir(), 'mdviewer-check-'))
const root = join(work, '文档')
await mkdir(root)
const file = join(root, '设计 说明.md')
const link = join(root, '参考.md')
await writeFile(file, '\uFEFF# 文档测试\r\n\r\n[打开参考](./参考.md)\r\n\r\n![图片](./示例.svg)')
await writeFile(join(root,'示例.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle r="12" cx="16" cy="16"/></svg>')
await writeFile(link,'# 参考资料\n\n特殊关键字')
const port = await new Promise(resolve => {
  const server=createServer()
  server.listen(0,'127.0.0.1',()=>{const {port}=server.address(); server.close(()=>resolve(port))})
})
const exe = resolve(process.argv[2] || 'src-tauri/target/release/mdviewer.exe')
const env = { ...process.env, WEBVIEW2_USER_DATA_FOLDER:join(work,'test-profile'),
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=' + port + ' --remote-debugging-address=127.0.0.1' }
const app = spawn(exe, [root, file], {env, windowsHide:true})
let browser, page
try {
  for (let retry = 0; retry < 80; retry++) {
    if (app.exitCode !== null) throw new Error('Test instance exited. Close any running MDViewer first.')
    await delay(250)
    if (await fetch('http://127.0.0.1:' + port + '/json/version').catch(()=>null)) break
  }
  browser = await chromium.connectOverCDP('http://127.0.0.1:' + port)
  const ctx = browser.contexts()[0]
  page = ctx.pages()[0] || await ctx.waitForEvent('page')
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>console.log(e.message))
  await page.getByRole('heading', {name:'文档测试'}).waitFor()
  await page.waitForFunction(()=>document.querySelector('.preview-content img')?.naturalWidth === 32)
  await page.getByText('打开参考', {exact:true}).click()
  await page.getByRole('heading',{name:'参考资料'}).waitFor()
  await page.locator('.tab-item').filter({hasText:'设计 说明'}).click()
  await page.keyboard.press('Alt+v')
  const edit = page.locator('textarea:visible')
  await edit.fill('# 磁盘保存\n内容')
  await page.keyboard.press('Control+s')
  await page.getByText('已写入磁盘',{exact:true}).waitFor()
  assert.equal(await readFile(file,'utf8'),'\uFEFF# 磁盘保存\r\n内容')
  console.log('PASS desktop launch, relative resources, tabs, save, UTF-8 BOM + CRLF')
  await edit.fill('存在修改')
  await writeFile(file,'# 外部修改')
  await page.locator('.conflict-strip').waitFor()
  await page.keyboard.press('Control+s')
  await page.locator('dialog button').filter({hasText:'取消'}).click()
  assert.equal(await readFile(file,'utf8'),'# 外部修改')
  await page.keyboard.press('Control+s')
  await page.locator('dialog button').filter({hasText:'重新加载'}).click()
  await page.waitForFunction(()=>document.querySelector('textarea').value==='# 外部修改')
  await page.getByRole('switch').click()
  await edit.fill('# 自动保存')
  await page.waitForFunction(()=>document.querySelector('.document-status').innerText.includes('已写入磁盘'))
  assert.equal(await readFile(file,'utf8'),'# 自动保存')
  console.log('PASS desktop external change detection, conflict cancel/reload and autosave')
  await page.locator('.explorer-search input').fill('特殊关键字')
  await page.locator('.search-hit').click()
  await page.locator('.explorer-search input').fill('')
  await page.locator('[title="新建文件"]').click()
  await page.locator('dialog input').fill('新建文件.md')
  await page.locator('dialog input').press('Enter')
  await page.locator('.tab-item.active').filter({hasText:'新建文件.md'}).waitFor()
  assert.equal(await readFile(join(root,'新建文件.md'),'utf8'),'')
  await page.locator('.tab-item.active .tab-close').click()
  await page.locator('[aria-label="管理 新建文件.md"]').click()
  await page.locator('.disk-menu').getByText('重命名').click()
  await page.locator('dialog input').fill('已改名.md')
  await page.locator('dialog input').press('Enter')
  await page.locator('[aria-label="管理 已改名.md"]').waitFor()
  assert.equal(await readFile(join(root,'已改名.md'),'utf8'),'')
  await page.locator('[title="新建文件夹"]').click()
  await page.locator('dialog input').fill('子目录')
  await page.locator('dialog input').press('Enter')
  await page.locator('[aria-label="管理 子目录"]').waitFor()
  await page.locator('[aria-label="管理 已改名.md"]').click()
  await page.locator('.disk-menu').getByText('创建副本').click()
  await page.locator('dialog input').press('Enter')
  await page.locator('.tab-item.active').filter({hasText:'副本'}).waitFor()
  assert.equal(await readFile(join(root,'已改名 - 副本.md'),'utf8'),'')
  await page.locator('.tab-item.active .tab-close').click()
  await page.locator('[aria-label="管理 已改名 - 副本.md"]').click()
  await page.locator('.disk-menu').getByText('移入回收站').click()
  await page.locator('dialog').getByRole('button',{name:'取消'}).click()
  assert.equal(await readFile(join(root,'已改名 - 副本.md'),'utf8'),'')
  console.log('PASS create folder, duplicate, cancel trash')
  await page.screenshot({path:'test-results/desktop.png', scale:'css'})
  console.log('PASS desktop full-text search, create and rename on disk')
  spawn(exe,[join(root,'已改名.md')],{env,windowsHide:true})
  await page.locator('.tab-item.active').filter({hasText:'已改名.md'}).waitFor()
  await page.getByRole('switch').click()
  await edit.fill('关闭测试')
  await page.keyboard.press('Control+w')
  await page.locator('dialog').getByText('不保存', { exact: true }).click()
  assert.equal(await readFile(join(root,'已改名.md'),'utf8'),'')
  console.log('PASS second-instance open, unsaved close')
  await page.keyboard.press('Control+n')
  await edit.fill('意外退出的内容')
  await delay(850)
  await page.reload()
  await page.locator('.tab-item.active').filter({hasText: '恢复-'}).waitFor()
  await page.getByText('意外退出的内容', {exact:true}).waitFor()
  console.log('PASS desktop recovery after reload')
  const requestClose = () => execFileSync('powershell.exe', [
    '-NoProfile', '-Command', '(Get-Process -Id ' + app.pid + ').CloseMainWindow()'
  ],{windowsHide:true})
  requestClose()
  await page.locator('dialog').getByRole('button',{name:'取消'}).click()
  assert.equal(app.exitCode,null)
  requestClose()
  await page.locator('dialog').getByRole('button',{name:'不保存'}).click()
  for (let retry = 0; retry < 30 && app.exitCode === null; retry++) await delay(200)
  assert.equal(app.exitCode,0)
  console.log('PASS native window close, cancel, discard and exit')
} catch(e) {
  if (page && !page.isClosed()) {
    console.log((await page.locator('body').innerText()).slice(-800))
    await page.screenshot({path:'test-results/desktop-fail.png'})
  }
  throw e
} finally {
  await browser?.close()
  if (app.exitCode === null) app.kill()
}
