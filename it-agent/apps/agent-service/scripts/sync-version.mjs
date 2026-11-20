import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The desktop installer packages this service. Stamp its release version at build time;
// never read the installed-app registry or persisted config as the running version.
const manifest = JSON.parse(readFileSync(new URL('../../desktop/package.json', import.meta.url), 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version)) throw new Error('Invalid desktop release version')
const target = fileURLToPath(new URL('../src/version.ts', import.meta.url))
const source = readFileSync(target, 'utf8')
if (!/export const AGENT_VERSION = '[^']+'/.test(source)) throw new Error('Missing AGENT_VERSION declaration')
const next = source.replace(/export const AGENT_VERSION = '[^']+'/, `export const AGENT_VERSION = '${manifest.version}'`)
if (next !== source) writeFileSync(target, next, 'utf8')
console.log(`Agent release version: ${manifest.version}`)
