import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
const root = new URL('../src/renderer/src/Components/AgentPanel/', import.meta.url)
function load(file, dependencies = {}) {
  const source = fs.readFileSync(file, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  }).outputText
  const module = { exports: {} }
  vm.runInNewContext(output, {
    module,
    exports: module.exports,
    require: (name) => {
      if (Object.hasOwn(dependencies, name)) return dependencies[name]
      throw Error(`Unexpected dependency ${name}`)
    },
    Promise,
    Date,
    process: { platform: 'win32' }
  })
  return module.exports
}
const requests = load(new URL('panel-requests.ts', root))
const model = load(new URL('panel-model.ts', root))
test('concurrent status reads share one request; subsequent reads refresh', async () => {
  let calls = 0,
    release
  const read = requests.singleFlight(() => {
    calls++
    return new Promise((resolve) => {
      release = resolve
    })
  })
  const a = read(),
    b = read()
  await Promise.resolve()
  assert.equal(calls, 1)
  assert.equal(a, b)
  release('first')
  assert.equal(await a, 'first')
  const c = read()
  await Promise.resolve()
  assert.equal(calls, 2)
  release('next')
  await c
})
test('cached UI hardware reads never repeat successful collection and retry failure', async () => {
  let count = 0
  const read = requests.cachedRead(async () => {
    count++
    if (count === 1) throw Error('temporary')
    return 'cached'
  })
  await assert.rejects(read)
  assert.equal(await read(), 'cached')
  assert.equal(await read(), 'cached')
  assert.equal(count, 2)
})
test('synchronous action gate blocks duplicate submit and competing sync/recovery', () => {
  const gate = requests.operationGate()
  assert.equal(gate.enter(), true)
  assert.equal(gate.enter(), false)
  gate.leave()
  assert.equal(gate.enter(), true)
})
test('connection distinguishes local service failure and a newer backend failure from successful local SSE', () => {
  assert.equal(model.connectionOf(null).label, 'Đang kiểm tra…')
  assert.equal(
    model.connectionOf({ service: 'stopped', api: { ok: false, error: { message: 'offline' } } })
      .label,
    'Agent đang dừng'
  )
  const overview = {
    eventsConnected: true,
    api: {
      ok: true,
      data: {
        backend: {
          server: 'https://example.invalid',
          lastSuccessAt: '2026-11-18T01:00:00Z',
          lastErrorAt: '2026-11-18T02:00:00Z',
          lastError: 'Failed'
        }
      }
    }
  }
  assert.equal(model.connectionOf(overview).ok, false)
  overview.api.data.backend.lastSuccessAt = '2026-11-18T03:00:00Z'
  assert.equal(model.connectionOf(overview).color, 'green')
})
test('full identifiers and OS details survive presentation helpers', () => {
  const long = 'aa:'.repeat(100)
  assert.equal(
    model.defaultNic({
      networkInterfaces: [
        { internal: true, ip4: '127.0.0.1' },
        { default: true, ip4: '192.0.2.1', mac: long }
      ]
    }).mac,
    long
  )
  assert.match(
    model.windowsLabel({
      osInfo: { distro: 'Windows 11 Pro', release: '23H2', arch: 'x64', build: '22631' }
    }),
    /Windows 11 Pro 23H2 x64.*22631/
  )
})
test('main-process hardware collection is shared across concurrent renderer/report reads', async () => {
  let count = 0,
    finish
  const si = {
    get: () => {
      count++
      return new Promise((resolve) => {
        finish = resolve
      })
    }
  }
  const main = load(new URL('../src/main/sysinfo.ts', import.meta.url), {
    systeminformation: si,
    'node:child_process': {},
    './cpuclock': {},
    './sensors': {}
  })
  const first = main.getStatic(),
    second = main.getStatic()
  assert.equal(count, 1)
  finish({ cpu: { brand: 'Test CPU' } })
  await Promise.all([first, second])
  await main.getStatic()
  assert.equal(count, 1)
})
