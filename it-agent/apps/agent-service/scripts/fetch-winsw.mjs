// Downloads the WinSW service host into service/ITAgentBackgroundService.exe and checks it against
// a pinned SHA-256 (the same file is published on GitHub and in the NuGet "WinSW" package; both
// were compared when the hash was pinned). Run by `npm run package` before building the installer.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const VERSION = '2.11.0'
const URL = `https://github.com/winsw/winsw/releases/download/v${VERSION}/WinSW.NET461.exe`
const SHA256 = '31dca0d9bd3c5ab7e119172bdb927b90c9da935d0f4963335eaf60e7d8f7aabf'

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'service', 'ITAgentBackgroundService.exe')
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

if (existsSync(target) && sha256(readFileSync(target)) === SHA256) {
  console.log(`WinSW ${VERSION} already present: ${target}`)
  process.exit(0)
}

console.log(`Downloading WinSW ${VERSION} …`)
const res = await fetch(URL, { redirect: 'follow' })
if (!res.ok) {
  console.error(`Download failed: HTTP ${res.status}`)
  process.exit(1)
}
const buf = Buffer.from(await res.arrayBuffer())
const actual = sha256(buf)
if (actual !== SHA256) {
  console.error(`Checksum mismatch for ${URL}\n  expected ${SHA256}\n  actual   ${actual}`)
  process.exit(1)
}
writeFileSync(target + '.tmp', buf)
renameSync(target + '.tmp', target)
console.log(`WinSW ${VERSION} verified and saved to ${target}`)
