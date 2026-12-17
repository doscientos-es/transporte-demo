import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative, sep } from 'node:path'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const template = await readFile(new URL('worker.js', import.meta.url), 'utf8')
const digest = createHash('sha256').update(template)
const urls = []
let bytes = 0
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === 'sw.js' || entry.name.endsWith('.map')) continue
  const file = join(entry.parentPath, entry.name)
  const url = '/' + relative(dist, file).split(sep).map(encodeURIComponent).join('/')
  urls.push(url)
  const body = await readFile(file)
  bytes += body.length
  digest.update(url).update(body)
}
if (!urls.includes('/index.html') || !urls.includes('/manifest.webmanifest'))
  throw new Error('Falta el documento inicial o el manifiesto.')
const version = digest.digest('hex').slice(0, 16)
await writeFile(
  join(dist, 'sw.js'),
  template
    .replace('__VERSION__', version)
    .replace('/* FILES */', JSON.stringify(urls.sort()).slice(1, -1)),
)
console.log(
  'Tramo sin conexión · ' +
    urls.length +
    ' archivos · ' +
    (bytes / 1048576).toFixed(2) +
    ' MiB antes de comprimir · ' +
    version,
)
