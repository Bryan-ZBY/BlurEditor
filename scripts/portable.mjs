import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { copyFile, mkdir, readdir } from 'node:fs/promises'

// rustup can be installed with --no-modify-path.
process.env.PATH += delimiter + join(homedir(), '.cargo', 'bin')
const installer = process.argv.includes('--installer')
const args = installer ? ['--bundles', 'nsis'] : ['--no-bundle']
const result = spawnSync(process.execPath,
  ['node_modules/@tauri-apps/cli/tauri.js', 'build', ...args], { stdio: 'inherit' })
if (result.status !== 0) process.exit(result.status || 1)

const target = 'src-tauri/target/release'
await mkdir('release', { recursive: true })
// A running portable build is locked on Windows. Allow side-by-side output.
const portable = process.argv.includes('--versioned')
  ? `MDViewer-${process.env.npm_package_version}.exe`
  : 'MDViewer.exe'
await copyFile(target + '/mdviewer.exe', join('release', portable))
await copyFile('.desktop-ui/index.html', 'release/MDViewer.html')
if (installer) {
  const dir = target + '/bundle/nsis'
  const candidates = (await readdir(dir)).filter(name => name.endsWith('-setup.exe'))
  const asset = candidates.find(name => name.includes('_' + process.env.npm_package_version + '_'))
  if (!asset) throw new Error('Could not identify NSIS installer')
  await copyFile(join(dir, asset), 'release/MDViewer-Setup.exe')
}
console.log(`MDViewer artifacts ready in release/ (portable: ${portable})`)
