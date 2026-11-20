import { createRequire } from 'node:module'
import syncFs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'
import os from 'node:os'
import assert from 'node:assert/strict'
const file = fileURLToPath(import.meta.url),
  directory = path.dirname(file)
if (!process.versions.electron) {
  const electron = (await import('electron')).default
  const reports = await fs.mkdtemp(path.join(os.tmpdir(), 'ittracking-report-'))
  const report = path.join(reports, 'result.txt')
  await fs.mkdir(path.join(reports, 'profile'))
  const env = {
    ...process.env,
    IT_PANEL_REPORT: report,
    IT_PANEL_PROFILE: path.join(reports, 'profile')
  }
  delete env.ELECTRON_RUN_AS_NODE
  const result = spawnSync(electron, [file], {
    env,
    windowsHide: true,
    encoding: 'utf8',
    timeout: 90000,
    maxBuffer: 1024 * 1024
  })
  process.stdout.write(result.stdout || '')
  process.stderr.write(result.stderr || '')
  if (result.error) console.error(result.error.message)
  try {
    console.log(await fs.readFile(report, 'utf8'))
  } catch {
    console.error('Electron returned without a fixture report. Status: ' + result.status)
  }
  process.exitCode = result.status ?? 1
} else {
  void (async () => {
    const report = (text) => syncFs.writeFileSync(process.env.IT_PANEL_REPORT, text)
    const fatal = (error) => {
      report(error?.stack || String(error))
      process.exit(1)
    }
    process.on('uncaughtException', fatal)
    process.on('unhandledRejection', fatal)
    const { app, BrowserWindow, ipcMain } = createRequire(import.meta.url)('electron')
    if (!app) throw Error('Electron native app API unavailable')
    app.disableHardwareAcceleration()
    app.setPath('userData', process.env.IT_PANEL_PROFILE)
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'ittracking-ui-'))

    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const state = {
      calls: {},
      failRegister: true,
      failOptions: false,
      emptyOptions: false,
      loaded: 0,
      copied: '',
      registration: {
        username: 'Người sử dụng đang được phân công',
        factory: 'a'.repeat(24),
        part: 'b'.repeat(24)
      }
    }
    const server = 'https://example.invalid/' + 'long-server-address/'.repeat(12)
    const hostname = 'WORKSTATION-' + 'LONG-NAME-'.repeat(12)
    const status = () => ({
      service: 'running',
      eventsConnected: true,
      checkedAt: new Date().toISOString(),
      api: {
        ok: true,
        data: {
          agentVersion: '1.3.1',
          policies: { usbManagementEnabled: state.usbManagementEnabled === true },
          registration: state.registration,
          device: { id: 'c'.repeat(24), registered: true },
          backend: {
            server,
            lastHeartbeatAt: new Date().toISOString(),
            lastSuccessAt: new Date().toISOString(),
            lastErrorAt: null,
            lastError: null
          }
        }
      }
    })
    ipcMain.on('fixture:loaded', () => state.loaded++)
    ipcMain.handle('fixture:invoke', async (_event, method, args) => {
      state.calls[method] = (state.calls[method] || 0) + 1
      switch (method) {
        case 'usb-mode':
          if (args[0].password !== 'fixture-password')
            return { ok: false, error: { code: 'ACCESS_DENIED', message: 'Mật khẩu không đúng' } }
          state.usbManagementEnabled = args[0].enabled
          return { ok: true, data: { allowed: true } }
        case 'hardware':
          return {
            osInfo: {
              hostname,
              distro: 'Microsoft Windows 11 Pro',
              release: '24H2',
              arch: 'x64',
              build: '26100'
            },
            cpu: { brand: 'Intel Core i7-13700 Professional Workstation CPU' },
            system: { uuid: 'uuid-'.repeat(30) },
            networkInterfaces: [{ default: true, ip4: '192.0.2.42', mac: 'AA:BB:CC:DD:EE:FF' }]
          }
        case 'meta':
          return { appVersion: '1.3.1' }
        case 'settings':
          return { theme: 'dark' }
        case 'overview':
          return status()
        case 'factories':
          return state.failOptions
            ? {
                ok: false,
                error: { code: 'UNREACHABLE', message: 'Kiểm thử: danh sách chưa sẵn sàng' }
              }
            : {
                ok: true,
                data: state.emptyOptions
                  ? []
                  : [
                      {
                        _id: 'a'.repeat(24),
                        name: 'Nhà máy sản xuất linh kiện điện tử — tên dài để kiểm thử'
                      }
                    ]
              }
        case 'parts':
          return {
            ok: true,
            data: [{ _id: 'b'.repeat(24), name: 'Bộ phận kỹ thuật và quản lý sản xuất' }]
          }
        case 'register':
          await delay(150)
          if (state.failRegister)
            return { ok: false, error: { code: 'UNREACHABLE', message: 'Kiểm thử: lưu thất bại' } }
          state.registration = args[0]
          return { ok: true, data: { device: 'c'.repeat(24) } }
        case 'recover':
          return {
            ok: true,
            data: {
              found: true,
              saved: false,
              username: 'Recovered user',
              factory: 'a'.repeat(24),
              part: 'b'.repeat(24),
              mac: 'AA:BB:CC:DD:EE:FF'
            }
          }
        case 'update':
          return { state: 'idle' }
        case 'copy':
          state.copied = args[0]
          return true
        default:
          throw Error('Unexpected fixture method: ' + method)
      }
    })
    let win
    const evaluate = (code) => win.webContents.executeJavaScript(code, true)
    const wait = async (predicate, label) => {
      const deadline = Date.now() + 10000
      while (!(await predicate())) {
        if (Date.now() > deadline) throw Error('Timed out: ' + label)
        await delay(40)
      }
    }
    const input = (value) =>
      evaluate(
        `(() => { const el=document.querySelector('input#username'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`
      )
    const click = (text) =>
      evaluate(
        `(() => { const button=[...document.querySelectorAll('button')].find(el => el.textContent.trim() === ${JSON.stringify(text)}); if(!button) throw Error('Button not found'); button.click(); })()`
      )
    const ready = () =>
      wait(
        () =>
          evaluate(
            `Boolean(document.querySelector('.ap-root')?.getAttribute('aria-busy') === 'false' && document.querySelector('.ap-form button[type="submit"]') && !document.querySelector('.ap-form button[type="submit"]').disabled)`
          ),
        'renderer ready'
      )
    try {
      await app.whenReady()
      win = new BrowserWindow({
        show: false,
        width: 400,
        height: 660,
        webPreferences: {
          preload: path.join(directory, 'agent-panel-fixture.cjs'),
          contextIsolation: true,
          sandbox: true,
          offscreen: true,
          nodeIntegration: false,
          backgroundThrottling: false
        }
      })
      win.webContents.session.webRequest.onBeforeRequest((request, done) =>
        done({ cancel: /^https?:/.test(request.url) })
      )
      await win.loadFile(path.join(directory, '../out/renderer/index.html'))
      await ready()
      await delay(250)
      assert.equal(state.calls.hardware, 1)
      assert.equal(state.calls.factories, 1)
      assert.equal(state.calls.parts, 1)
      assert.equal(
        await evaluate(`document.querySelector('.ap-identity strong').getAttribute('title')`),
        hostname
      )
      for (const zoom of [1, 1.25, 1.5]) {
        win.webContents.setZoomFactor(zoom)
        await delay(100)
        assert.equal(
          await evaluate(
            `document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.ap-card')].every(el => el.scrollWidth <= el.clientWidth + 1)`
          ),
          true,
          'No horizontal clipping at zoom ' + zoom
        )
        await evaluate(
          `document.querySelector('button[type="submit"]').scrollIntoView({block:'center'})`
        )
        assert.equal(
          await evaluate(
            `(() => {const r=document.querySelector('button[type="submit"]').getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight+1})()`
          ),
          true,
          'Save remains reachable at zoom ' + zoom
        )
        await win.webContents.capturePage()
        await delay(100)
        await fs.writeFile(
          path.join(temporary, 'panel-' + zoom + '.png'),
          (await win.webContents.capturePage()).toPNG()
        )
      }
      win.webContents.setZoomFactor(1)
      await evaluate(`document.querySelector('[role="switch"]').click()`)
      await delay(200)
      const passwordInput = (value) =>
        evaluate(
          `(() => { const el=document.querySelector('input[aria-label="Mật khẩu quản lý USB"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`
        )
      await passwordInput('invalid')
      await wait(() => evaluate(`![...document.querySelectorAll('button')].find(el => el.textContent.trim()==='Xác thực').disabled`), 'password input committed')
      await click('Xác thực')
      await delay(300)
      assert.notEqual(state.usbManagementEnabled, true)
      assert.ok(await evaluate(`document.body.textContent.includes('Mật khẩu không đúng')`))
      await fs.writeFile(path.join(temporary, 'usb-password-dialog.png'), (await win.webContents.capturePage()).toPNG())
      await passwordInput('fixture-password')
      await wait(() => evaluate(`![...document.querySelectorAll('button')].find(el => el.textContent.trim()==='Xác thực').disabled`), 'correct password committed')
      await click('Xác thực')
      await wait(() => state.usbManagementEnabled === true, 'USB mode authorized')
      assert.equal(state.usbManagementEnabled, true)
      await delay(300)
      await evaluate(`document.querySelector('[aria-label="Quản lý USB"]').scrollIntoView({block:'center'})`)
      await fs.writeFile(path.join(temporary, 'usb-management-switch.png'), (await win.webContents.capturePage()).toPNG())
      await input('')
      await evaluate(`document.querySelector('form').requestSubmit()`)
      await delay(150)
      assert.equal(state.calls.register || 0, 0)
      await input('Draft survives failed save')
      await evaluate(
        `document.querySelector('form').requestSubmit(); document.querySelector('form').requestSubmit()`
      )
      await wait(() => state.calls.register === 1, 'save accepted')
      assert.equal(
        await evaluate(
          `[...document.querySelectorAll('form button,.ap-actions button')].every(el=>el.disabled)`
        ),
        true
      )
      await wait(
        () => evaluate(`document.body.textContent.includes('Kiểm thử: lưu thất bại')`),
        'save error feedback'
      )
      assert.equal(
        await evaluate(`document.querySelector('input#username').value`),
        'Draft survives failed save'
      )
      assert.equal(state.calls.register, 1)
      state.failRegister = false
      await evaluate(`document.querySelector('form').requestSubmit()`)
      await wait(
        () => evaluate(`document.body.textContent.includes('Đã lưu và đẩy')`),
        'save success'
      )
      state.failOptions = true
      await input('Draft survives sync')
      await click('Đồng bộ')
      await wait(
        () => evaluate(`document.body.textContent.includes('Kiểm thử: danh sách')`),
        'sync error'
      )
      assert.equal(
        await evaluate(`document.querySelector('input#username').value`),
        'Draft survives sync'
      )
      state.failOptions = false
      state.emptyOptions = true
      await click('Đồng bộ')
      await wait(
        () => evaluate(`document.body.textContent.includes('Đã đồng bộ danh sách')`),
        'successful option refresh'
      )
      assert.equal(
        await evaluate(
          `document.querySelector('#factory').closest('.ant-select').textContent.includes('Chọn nhà máy')`
        ),
        true,
        'Clear a removed option only after successful sync'
      )
      assert.equal(
        await evaluate(`document.querySelector('input#username').value`),
        'Draft survives sync'
      )
      state.emptyOptions = false
      await click('Khôi phục')
      await wait(
        () => evaluate(`document.querySelector('input#username').value === 'Recovered user'`),
        'recovered draft'
      )
      await ready()
      assert.equal(
        await evaluate(`document.body.textContent.includes('chưa ghi được cấu hình')`),
        true
      )
      await evaluate(
        `document.querySelector('details').open=true; document.querySelector('[aria-label="Sao chép máy chủ"]').click()`
      )
      await wait(() => state.copied === server, 'copy full identifier')
      const before = state.calls.overview
      await evaluate(
        `Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))`
      )
      for (let i = 0; i < 10; i++) win.webContents.send('fixture:changed')
      await delay(150)
      assert.equal(state.calls.overview, before, 'No hidden-window status reads')
      await evaluate(
        `Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))`
      )
      await wait(() => state.calls.overview === before + 1, 'one refresh on reveal')
      assert.equal(state.calls.hardware, 1, 'No repeated inventory reads')
      assert.deepEqual(await evaluate('window.__panelFixture.listeners()'), {
        changed: 1,
        settings: 1,
        usb: 1,
        update: 1
      })
      await win.loadFile(path.join(directory, '../out/renderer/index.html'))
      await ready()
      assert.deepEqual(
        await evaluate('window.__panelFixture.listeners()'),
        { changed: 1, settings: 1, usb: 1, update: 1 },
        'No duplicated listeners after reopen/reload'
      )
      console.log(
        'PASS: layout 100/125/150%, long text, validation, duplicate submit, save/sync errors, recover, clipboard, hidden/reveal and renderer reload.'
      )
      console.log('Fixture screenshots: ' + temporary)
      report(
        'PASS: layout 100/125/150%, long text, validation, duplicate submit, save/sync error states, recovery, clipboard, visibility and reload. Screenshots: ' +
          temporary
      )
      win.destroy()
      app.exit(0)
    } catch (error) {
      report(error.stack || error.message)
      console.error(error.stack || error.message)
      if (win && !win.isDestroyed()) win.destroy()
      app.exit(1)
    }
  })().catch((error) => {
    syncFs.writeFileSync(process.env.IT_PANEL_REPORT, error.stack || String(error))
    process.exit(1)
  })
}
