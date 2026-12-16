import { copyFile, mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'

const pkg = 'node_modules/stockfish'
const folder = 'bin'
let base = path.join(pkg, folder)
let files = await readdir(base).catch(() => [])
if (!files.length) {
  base = path.join(pkg, 'src')
  files = await readdir(base)
}
const engine = files.find(file => /^stockfish-18.*lite-single.*\.js$/.test(file))
if (!engine) throw new Error('Stockfish 18 Lite Single WASM build missing')
await mkdir('public/engine', { recursive: true })
for (const file of files.filter(file => file.startsWith(engine.slice(0, -3)))) {
  await copyFile(path.join(base, file), path.join('public/engine', file))
}
await copyFile(path.join(pkg, 'license.txt'), 'public/engine/GPL-3.0.txt').catch(async () => {
  await copyFile(path.join(pkg, 'Copying.txt'), 'public/engine/GPL-3.0.txt')
})
await import('node:fs/promises').then(({writeFile}) => writeFile('public/engine/manifest.json', JSON.stringify({worker: engine})))
