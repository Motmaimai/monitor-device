import {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  session,
  dialog,
  screen,
  clipboard,
  nativeTheme,
  Notification,
  type IpcMainInvokeEvent,
  type IpcMainEvent
} from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import iconAsset from '../../resources/icon.png?asset'
import { CH, type SystemMeta, type AppSettings, type ExportResult } from '@shared/ipc'
// getDynamic / getProcesses stay available as ON-DEMAND IPC handlers; there is no
// background polling that calls them. The live CPU-clock and sensor monitors
// (continuous typeperf / PowerShell) are intentionally no longer started.
import { getStatic, getDynamic, getProcesses, isElevated } from './sysinfo'
import { getSettings, setSettings, getTrayHintShown, setTrayHintShown } from './store'
import { initUpdater, checkForUpdates, quitAndInstall, getUpdateStatus } from './updater'
import { createTray, destroyTray, showTrayHint, hasTray } from './tray'
import { buildMenu } from './menu'
import {
  getOverview as getAgentOverview,
  listFactories as listAgentFactories,
  listParts as listAgentParts,
  register as registerWithAgent,
  recoverInfo as recoverAgentInfo,
  requestUsb as requestUsbFromAgent,
  setUsbManagement,
  scanUsb as scanUsbFromAgent,
  startAgentEvents,
  stopAgentEvents,
  lockWorkstation,
  type UsbUnauthorizedInfo
} from './agent'
import { initRemoteHost, startRemoteHost, stopRemoteHost } from './remote'
import { userInfo } from 'node:os'
import { relaunchAsAdmin } from './elevate'
import { spawn } from 'child_process'
import path from 'path'

const APP_ID = 'com.electron.syspeek'
const SPLASH_FALLBACK_MS = 15000
// Compact monitoring window, parked at the bottom-right of the work area.
const WIN_W = 400
const WIN_H = 660
const WIN_MARGIN = 12
// Upper bound for text the renderer may put on the clipboard ("Copy info").
const CLIPBOARD_MAX = 64 * 1024
// Passed by the login item so an auto-start goes straight to the tray.
const HIDDEN_ARG = '--hidden'

let mainWindow: BrowserWindow | null = null
let splashWindow: BrowserWindow | null = null
let usbScanTimer: NodeJS.Timeout | null = null
let usbScanBusy = false
let isQuitting = false
// False until the window has been shown once with its launch mode applied, so
// the first open from the tray after a hidden start still maximizes it.
let hasRevealed = false
// The app starts hidden in the system tray by default (whether launched by the login item,
// which passes --hidden, or manually). The window appears only when the user opens it from
// the tray (click / double-click / "Open") or relaunches the app. Pass --show to start with
// the window visible (useful for development). HIDDEN_ARG is kept for the login item.
const launchHidden = !process.argv.includes('--show')

let agentProcess: ReturnType<typeof spawn> | null = null

/**
 * Development only: start the agent from the source tree. Installed builds rely on the Windows
 * service ITAgentBackgroundService (registered by the installer); starting a second copy here
 * would run it as the logged-in user, with a different config file and device identity.
 */
function startDevAgent() {
  if (app.isPackaged || process.platform !== 'win32') return

  const nodeExe = path.join(__dirname, '../../../agent-service/node-runtime/node.exe')
  const scriptPath = path.join(__dirname, '../../../agent-service/dist/index.js')
  if (!existsSync(nodeExe) || !existsSync(scriptPath)) return

  agentProcess = spawn(nodeExe, [scriptPath], {
    detached: true,
    stdio: 'ignore', // Ẩn cửa sổ dòng lệnh đen thui
    windowsHide: true
  })

  agentProcess.unref()
  console.log('[dev] Agent started from the source tree')
}

// Agent notifications are held until dismissed, like the threshold alerts.
const agentNotifications = new Set<Notification>()

function showAgentNotification(title: string, body: string): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({ title, body, icon: iconAsset })
  agentNotifications.add(notification)
  notification.on('click', () => {
    agentNotifications.delete(notification)
    showMainWindow()
  })
  notification.on('close', () => agentNotifications.delete(notification))
  notification.show()
}

// usbIds already prompted this run, so a reconnect / desktop restart / repeated
// agent event does not spam the user about the same device.
const promptedUsb = new Set<string>()

/**
 * The agent reports an unauthorized USB device (it has already blocked it). Notify
 * the user once and, when they open the app, show the prompt with the two choices.
 * The desktop never changes enforcement — it only submits a request.
 */
function handleUsbUnauthorized(info: UsbUnauthorizedInfo): void {
  if (promptedUsb.has(info.usbId)) return
  promptedUsb.add(info.usbId)

  const sendPrompt = (): void => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(CH.usbPrompt, info)
  }

  // Make the prompt actually visible: bring the window to the front (creating it if the
  // app was sitting in the tray), otherwise the modal would render into a hidden window
  // and the user would never see it. Deduped per usbId, so this is at most once per device.
  showMainWindow()
  // Immediately (window already open) and again after the renderer has had time to mount
  // and subscribe (window just created from the tray).
  sendPrompt()
  setTimeout(sendPrompt, 600)

  if (Notification.isSupported()) {
    const body = `${info.name}${info.manufacturer ? ` · ${info.manufacturer}` : ''}\nThiết bị bị chặn. Mở ứng dụng để gửi yêu cầu sử dụng.`
    const notification = new Notification({
      title: 'Thiết bị USB chưa được cấp quyền',
      body,
      icon: iconAsset
    })
    agentNotifications.add(notification)
    notification.on('click', () => {
      agentNotifications.delete(notification)
      showMainWindow()
      setTimeout(sendPrompt, 400)
    })
    notification.on('close', () => agentNotifications.delete(notification))
    notification.show()
  }
}

// Reliable fallback for the prompt: pull the agent's current unauthorized USB set on a
// timer, so a device is prompted even when the SSE push does not reach this desktop.
// handleUsbUnauthorized dedupes per usbId, so this never double-prompts the SSE path.
const USB_SCAN_MS = 8000
function startUsbScanLoop(): void {
  if (usbScanTimer) return
  usbScanTimer = setInterval(async () => {
    if (usbScanBusy) return
    usbScanBusy = true
    try {
      const res = await scanUsbFromAgent()
      if (res.ok) {
        for (const device of res.data.devices) handleUsbUnauthorized(device)
      }
    } catch {
      /* agent not reachable yet; retry next tick */
    } finally {
      usbScanBusy = false
    }
  }, USB_SCAN_MS)
}

/* -------------------------------------------------------------------------- */
/* Paths                                                                       */
/* -------------------------------------------------------------------------- */

function resolvePreload(): string {
  const base = join(__dirname, '../preload/')
  for (const file of ['index.mjs', 'index.js', 'index.cjs']) {
    const candidate = join(base, file)
    if (existsSync(candidate)) return candidate
  }
  return join(base, 'index.mjs')
}

function rendererFile(name: string): string {
  return join(__dirname, `../renderer/${name}`)
}

// Loads a renderer HTML (dev server or packaged file) with query params. Used for the
// hidden remote-host window, which reads its session parameters from the query string.
function loadRenderer(win: BrowserWindow, name: string, query: Record<string, string>): void {
  if (isDev()) {
    const qs = new URLSearchParams(query).toString()
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/${name}?${qs}`)
  } else {
    win.loadFile(rendererFile(name), { query })
  }
}

function isDev(): boolean {
  return !app.isPackaged && !!process.env['ELECTRON_RENDERER_URL']
}

/* -------------------------------------------------------------------------- */
/* Windows                                                                     */
/* -------------------------------------------------------------------------- */

function createSplash(): void {
  splashWindow = new BrowserWindow({
    width: 460,
    height: 540,
    resizable: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  })

  if (isDev()) {
    splashWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/splash.html`)
  } else {
    splashWindow.loadFile(rendererFile('splash.html'))
  }
  splashWindow.once('ready-to-show', () => splashWindow?.show())
}

function closeSplash(): void {
  if (!splashWindow || splashWindow.isDestroyed()) return
  const splash = splashWindow
  splashWindow = null
  splash.destroy()
  revealMainWindow()
}

function revealMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  // Portrait window: no maximize / fullscreen. Parked bottom-right each time it opens.
  hasRevealed = true
  mainWindow.setBounds(portraitBounds())
  mainWindow.show()
  mainWindow.focus()
}

/** Brings the main window back from the tray, recreating it if it was closed. */
function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow()
    revealMainWindow()
    return
  }
  if (!hasRevealed) {
    revealMainWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  if (!mainWindow.isVisible()) mainWindow.setBounds(portraitBounds())
  mainWindow.show()
  mainWindow.focus()
}

function hideToTray(): void {
  mainWindow?.hide()
  if (getTrayHintShown()) return
  setTrayHintShown()
  showTrayHint(
    'ITTracking Tool is still running',
    'It keeps monitoring in the tray. Use Quit ITTracking Tool in the tray menu to exit.',
    iconAsset
  )
}

/** Compact portrait geometry parked at the bottom-right of the primary display's work area. */
function portraitBounds(): { width: number; height: number; x: number; y: number } {
  const { workArea } = screen.getPrimaryDisplay()
  const width = Math.min(WIN_W, workArea.width - 2 * WIN_MARGIN)
  const height = Math.min(WIN_H, workArea.height - 2 * WIN_MARGIN)
  return {
    width,
    height,
    x: workArea.x + workArea.width - width - WIN_MARGIN,
    y: workArea.y + workArea.height - height - WIN_MARGIN
  }
}

function createMainWindow(): void {
  const bounds = portraitBounds()

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: Math.min(320, bounds.width),
    minHeight: Math.min(420, bounds.height),
    // Small portrait tool window: movable and minimizable, but never maximized or
    // fullscreen (so it cannot take over the screen).
    maximizable: false,
    fullscreenable: false,
    show: false,
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    title: `IT Tracking Tool ${app.getVersion()}`,
    icon: iconAsset,
    webPreferences: {
      preload: resolvePreload(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  })

  if (isDev()) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] as string)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(rendererFile('index.html'))
  }

  // If the renderer never signals it finished loading data, reveal anyway. Only
  // while the splash is still up: once it is gone the window has either been
  // shown already or was started hidden, and must not pop back out of the tray.
  setTimeout(() => {
    if (splashWindow) closeSplash()
  }, SPLASH_FALLBACK_MS)

  mainWindow.on('minimize', () => {
    if (getSettings().minimizeToTray && hasTray()) hideToTray()
  })

  mainWindow.on('close', (event) => {
    // Without a tray icon a hidden window could never be reopened, so it closes.
    if (!isQuitting && getSettings().closeToTray && hasTray()) {
      event.preventDefault()
      hideToTray()
    }
  })

  // Windows log off / shut down: let the window close instead of hiding it,
  // otherwise the session end waits on an app that refuses to exit.
  mainWindow.on('session-end', () => {
    isQuitting = true
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function toggleWindow(): void {
  if (mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized()) mainWindow.hide()
  else showMainWindow()
}

/* -------------------------------------------------------------------------- */
/* Security                                                                    */
/* -------------------------------------------------------------------------- */

function contentSecurityPolicy(): string {
  const common =
    "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none';"

  if (isDev()) {
    return `${common} script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self' ws: http: https:;`
  }

  // The renderer reaches the agent only through the main process (window.agent).
  return `${common} script-src 'self'; connect-src 'self';`
}

function installCsp(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [contentSecurityPolicy()]
      }
    })
  })
}

function hardenNavigation(): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      try {
        if (/^https?:$/.test(new URL(url).protocol)) shell.openExternal(url)
      } catch {
        /* ignore malformed urls */
      }
      return { action: 'deny' }
    })

    contents.on('will-navigate', (event, navigationUrl) => {
      const allowed = isDev() ? process.env['ELECTRON_RENDERER_URL'] : 'file://'
      if (allowed && !navigationUrl.startsWith(allowed)) event.preventDefault()
    })
  })
}

/** Only accept IPC that originates from our own main window renderer. */
function fromMainWindow(event: IpcMainInvokeEvent | IpcMainEvent): boolean {
  return !!mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents
}

/* -------------------------------------------------------------------------- */
/* Settings side effects                                                       */
/* -------------------------------------------------------------------------- */

function applyLoginItem(openAtLogin: boolean): void {
  if (process.platform === 'linux') return
  app.setLoginItemSettings({ openAtLogin, args: [HIDDEN_ARG] })
}

function applySettings(patch: Partial<AppSettings>): AppSettings {
  const next = setSettings(patch)
  if ('launchAtStartup' in patch) applyLoginItem(next.launchAtStartup)
  if ('theme' in patch) nativeTheme.themeSource = next.theme
  // startMode (maximize / fullscreen) no longer applies to the compact portrait window.
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(CH.settingsChanged, next)
  return next
}

/* -------------------------------------------------------------------------- */
/* Reports                                                                     */
/* -------------------------------------------------------------------------- */

async function buildMeta(): Promise<SystemMeta> {
  return {
    platform: process.platform,
    arch: process.arch,
    appName: 'ITTracking Tool',
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    chromeVersion: process.versions.chrome,
    v8Version: process.versions.v8,
    isElevated: await isElevated(),
    isPackaged: app.isPackaged
  }
}

async function exportReport(): Promise<ExportResult> {
  if (!mainWindow) return { ok: false, error: 'no-window' }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export ITTracking Tool Report',
    defaultPath: `ittracking-tool-report-${stamp}.json`,
    filters: [{ name: 'JSON Report', extensions: ['json'] }]
  })
  if (result.canceled || !result.filePath) return { ok: false, canceled: true }

  try {
    const [staticInfo, dynamic, procs, meta] = await Promise.all([
      getStatic(),
      getDynamic(),
      getProcesses(50),
      buildMeta()
    ])
    const report = {
      generatedAt: new Date().toISOString(),
      app: meta,
      static: staticInfo,
      live: dynamic,
      topProcesses: procs.list
    }
    await writeFile(result.filePath, JSON.stringify(report, null, 2), 'utf-8')
    return { ok: true, path: result.filePath }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/* -------------------------------------------------------------------------- */
/* IPC                                                                         */
/* -------------------------------------------------------------------------- */

function registerIpc(): void {
  const guardHandle = <T>(fn: () => Promise<T> | T) => {
    return (event: IpcMainInvokeEvent): Promise<T> | T => {
      if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
      return fn()
    }
  }

  ipcMain.handle(
    CH.sysStatic,
    guardHandle(() => getStatic())
  )
  ipcMain.handle(
    CH.sysDynamic,
    guardHandle(() => getDynamic())
  )
  ipcMain.handle(
    CH.sysProcesses,
    guardHandle(() => getProcesses())
  )
  ipcMain.handle(
    CH.meta,
    guardHandle(() => buildMeta())
  )
  ipcMain.handle(
    CH.settingsGet,
    guardHandle(() => getSettings())
  )
  ipcMain.handle(
    CH.reportExport,
    guardHandle(() => exportReport())
  )
  ipcMain.handle(
    CH.relaunchAdmin,
    guardHandle(() => relaunchAsAdmin())
  )
  ipcMain.handle(
    CH.updateCheck,
    guardHandle(() => checkForUpdates())
  )
  ipcMain.handle(
    CH.updateGet,
    guardHandle(() => getUpdateStatus())
  )
  ipcMain.handle(CH.clipboardWrite, (event, text: unknown) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    if (typeof text !== 'string' || text.length > CLIPBOARD_MAX)
      throw new Error('Invalid clipboard text')
    clipboard.writeText(text)
    return true
  })
  ipcMain.handle(
    CH.agentStatus,
    guardHandle(() => getAgentOverview())
  )
  ipcMain.handle(
    CH.agentFactories,
    guardHandle(() => listAgentFactories())
  )
  ipcMain.handle(
    CH.agentParts,
    guardHandle(() => listAgentParts())
  )
  ipcMain.handle(
    CH.agentRecover,
    guardHandle(() => recoverAgentInfo())
  )
  ipcMain.handle(CH.agentSecurity, (event, enabled: unknown, password: unknown) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    if (
      typeof enabled !== 'boolean' ||
      typeof password !== 'string' ||
      !password ||
      password.length > 256
    )
      return {
        ok: false,
        error: { code: 'VALIDATION_FAILED', message: 'Invalid password or mode' }
      }
    return setUsbManagement(enabled, password)
  })

  ipcMain.handle(CH.usbRequest, (event, usbId: unknown) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    if (typeof usbId !== 'string' || !usbId) throw new Error('usbId is required')
    // The Windows username is taken here from the desktop's own session, not from
    // the renderer, and recorded on the backend only as an (untrusted) hint.
    let requestedBy = ''
    try {
      requestedBy = userInfo().username
    } catch {
      /* ignore */
    }
    return requestUsbFromAgent(usbId, requestedBy)
  })

  ipcMain.handle(CH.agentRegister, (event, data: unknown) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    return registerWithAgent(data)
  })

  ipcMain.handle(CH.settingsSet, (event, patch: Partial<AppSettings>) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    return applySettings(patch ?? {})
  })

  ipcMain.handle(CH.openExternal, async (event, url: string) => {
    if (!fromMainWindow(event)) throw new Error('Unauthorized IPC sender')
    try {
      const parsed = new URL(String(url))
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, reason: 'blocked-protocol' }
      }
      await shell.openExternal(parsed.href)
      return { ok: true }
    } catch {
      return { ok: false, reason: 'invalid-url' }
    }
  })

  ipcMain.on(CH.splashDone, (event) => {
    if (fromMainWindow(event)) closeSplash()
  })

  ipcMain.on(CH.updateInstall, (event) => {
    if (fromMainWindow(event)) quitAndInstall()
  })
}

/* -------------------------------------------------------------------------- */
/* Lifecycle                                                                   */
/* -------------------------------------------------------------------------- */

hardenNavigation()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Launching the app again (Start menu, desktop shortcut) while it sits in the
  // tray opens the existing window rather than a second copy.
  app.on('second-instance', () => showMainWindow())

  app.whenReady().then(async () => {
    app.setAppUserModelId(APP_ID)
    installCsp()

    const settings = getSettings()
    nativeTheme.themeSource = settings.theme
    applyLoginItem(settings.launchAtStartup)

    if (!launchHidden) createSplash()
    createMainWindow()
    registerIpc()

    startDevAgent()
    initRemoteHost({ resolvePreload, loadRenderer })
    startAgentEvents({
      onNotification: (title, message) => showAgentNotification(title, message),
      onLockScreen: () => lockWorkstation(),
      onConnectionChange: () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(CH.agentChanged)
      },
      onUsbUnauthorized: (info) => handleUsbUnauthorized(info),
      onRemoteStart: (info) => startRemoteHost(info),
      onRemoteStop: (sessionId) => stopRemoteHost(sessionId)
    })
    startUsbScanLoop()

    try {
      createTray({
        onShowWindow: () => showMainWindow(),
        onToggleWindow: () => toggleWindow(),
        onCheckUpdates: () => checkForUpdates(),
        onQuit: () => {
          isQuitting = true
          app.quit()
        }
      })
    } catch (err) {
      // No tray (e.g. a Linux desktop without a status area): closing the
      // window then quits as usual, see the close handler.
      console.error('Tray unavailable:', err)
      if (launchHidden) showMainWindow()
    }

    if (mainWindow) {
      buildMenu(mainWindow, {
        onCheckUpdates: () => checkForUpdates(),
        onRelaunchAdmin: () => relaunchAsAdmin(),
        onOpenSettings: () => mainWindow?.webContents.send(CH.openSettings),
        onExport: () => exportReport()
      })
      initUpdater(mainWindow)
    }

    // No system-info polling and no continuous CPU-clock / sensor monitors: data is
    // loaded on demand by the renderer. Only the agent event stream, the USB security
    // scan and a one-shot update check run at startup.
    if (app.isPackaged) checkForUpdates()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow()
        revealMainWindow()
      } else {
        showMainWindow()
      }
    })
  })
}

app.on('before-quit', () => {
  isQuitting = true
  if (usbScanTimer) clearInterval(usbScanTimer)
  usbScanTimer = null
  stopAgentEvents()
  destroyTray()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
