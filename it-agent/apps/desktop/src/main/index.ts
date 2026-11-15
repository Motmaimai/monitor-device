import {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  session,
  dialog,
  nativeTheme,
  Notification,
  type IpcMainInvokeEvent,
  type IpcMainEvent
} from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import iconAsset from '../../resources/icon.png?asset'
import { CH, type DynamicStats, type SystemMeta, type AppSettings, type ExportResult } from '@shared/ipc'
import { getStatic, getDynamic, getProcesses, isElevated } from './sysinfo'
import { startCpuClockMonitor, stopCpuClockMonitor } from './cpuclock'
import { startSensorMonitor, stopSensorMonitor } from './sensors'
import { getSettings, setSettings, getBounds, setBounds, getTrayHintShown, setTrayHintShown } from './store'
import { initUpdater, checkForUpdates, quitAndInstall, getUpdateStatus } from './updater'
import { createTray, updateTrayStats, destroyTray, showTrayHint, hasTray } from './tray'
import { buildMenu } from './menu'
import {
  getOverview as getAgentOverview,
  listFactories as listAgentFactories,
  listParts as listAgentParts,
  register as registerWithAgent,
  recoverInfo as recoverAgentInfo,
  requestUsb as requestUsbFromAgent,
  scanUsb as scanUsbFromAgent,
  startAgentEvents,
  stopAgentEvents,
  lockWorkstation,
  type UsbUnauthorizedInfo
} from './agent'
import { userInfo } from 'node:os'
import { relaunchAsAdmin } from './elevate'
import { spawn } from 'child_process';
import path from 'path';

const APP_ID = 'com.electron.syspeek'
const SPLASH_FALLBACK_MS = 15000
const NOTIFY_DEBOUNCE_MS = 60000
// Telemetry cadence while the window is hidden in the tray. Threshold
// notifications (debounced 60 s) and the tray tooltip still work at this rate;
// live charts only matter when the window is visible, so this stays coarse.
const BACKGROUND_REFRESH_MS = 15000
// Passed by the login item so an auto-start goes straight to the tray.
const HIDDEN_ARG = '--hidden'

let mainWindow: BrowserWindow | null = null
let splashWindow: BrowserWindow | null = null
let pollTimer: NodeJS.Timeout | null = null
let polling = false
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
const lastNotify: Record<string, number> = {}
// Held until dismissed: a notification that gets garbage collected on Windows
// silently drops its click handler.
const activeNotifications = new Set<Notification>()


let agentProcess: ReturnType<typeof spawn> | null = null;

/**
 * Development only: start the agent from the source tree. Installed builds rely on the Windows
 * service ITAgentBackgroundService (registered by the installer); starting a second copy here
 * would run it as the logged-in user, with a different config file and device identity.
 */
function startDevAgent() {
  if (app.isPackaged || process.platform !== 'win32') return;

  const nodeExe = path.join(__dirname, '../../../agent-service/node-runtime/node.exe');
  const scriptPath = path.join(__dirname, '../../../agent-service/dist/index.js');
  if (!existsSync(nodeExe) || !existsSync(scriptPath)) return;

  agentProcess = spawn(nodeExe, [scriptPath], {
    detached: true,
    stdio: 'ignore', // Ẩn cửa sổ dòng lệnh đen thui
    windowsHide: true
  });

  agentProcess.unref();
  console.log('[dev] Agent started from the source tree');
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
    const notification = new Notification({ title: 'Thiết bị USB chưa được cấp quyền', body, icon: iconAsset })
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
  const startMode = getSettings().startMode

  if (startMode === 'fullscreen') {
    mainWindow.setFullScreen(true)
  } else if (startMode === 'maximized') {
    mainWindow.maximize()
  } else if (getBounds().maximized) {
    // 'remember' restores whatever state the window was last closed in.
    mainWindow.maximize()
  }

  hasRevealed = true
  mainWindow.show()
  mainWindow.focus()
  // Back in the foreground: sample now and resume the fast cadence.
  restartPolling()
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
  mainWindow.show()
  mainWindow.focus()
  restartPolling()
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

function createMainWindow(): void {
  const bounds = getBounds()

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    title: `ITTracking Tool ${app.getVersion()}`,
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

  mainWindow.on('maximize', () => persistBounds())
  mainWindow.on('unmaximize', () => persistBounds())

  mainWindow.on('minimize', () => {
    if (getSettings().minimizeToTray && hasTray()) hideToTray()
  })

  mainWindow.on('close', (event) => {
    // Without a tray icon a hidden window could never be reopened, so it closes.
    if (!isQuitting && getSettings().closeToTray && hasTray()) {
      event.preventDefault()
      hideToTray()
      return
    }
    persistBounds()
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

function persistBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  // While full screen the reported bounds are the whole display, which would
  // overwrite the remembered windowed geometry, so skip saving in that state.
  if (mainWindow.isFullScreen()) return
  const maximized = mainWindow.isMaximized()
  const b = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds()
  setBounds({ width: b.width, height: b.height, x: b.x, y: b.y, maximized })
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
/* Polling + notifications                                                     */
/* -------------------------------------------------------------------------- */

function isWindowVisible(): boolean {
  return (
    !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()
  )
}

async function pollOnce(): Promise<void> {
  try {
    const stats = await getDynamic()
    // Only push to the renderer when the window can actually show it; a hidden
    // window would re-render its charts off-screen for nothing. Tray tooltip and
    // threshold notifications run regardless, so monitoring continues in the tray.
    if (isWindowVisible()) mainWindow!.webContents.send(CH.statsUpdate, stats)
    updateTrayStats(stats)
    // maybeNotify(stats)
  } catch {
    /* transient sensor read errors are ignored */
  }
}

// A recursive setTimeout rather than setInterval: the next tick is scheduled
// only after the current poll resolves, so polls can never overlap, and the
// cadence is recomputed each cycle — fast while the window is visible, slow
// while the app sits in the tray.
function startPolling(): void {
  stopPolling()
  polling = true
  const loop = async (): Promise<void> => {
    if (!polling) return
    await pollOnce()
    if (!polling) return
    const base = Math.max(1000, getSettings().refreshMs)
    const delay = isWindowVisible() ? base : BACKGROUND_REFRESH_MS
    pollTimer = setTimeout(() => void loop(), delay)
  }
  void loop()
}

function stopPolling(): void {
  polling = false
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = null
}

// Re-sample immediately and resume the fast cadence (used when the window is
// revealed, so a freshly opened window is not stuck showing a stale 15 s frame).
function restartPolling(): void {
  startPolling()
}

function maybeNotify(stats: DynamicStats): void {
  const settings = getSettings()
  if (!settings.notificationsEnabled || !Notification.isSupported()) return

  const now = Date.now()
  const fire = (key: string, title: string, body: string): void => {
    if (now - (lastNotify[key] ?? 0) < NOTIFY_DEBOUNCE_MS) return
    lastNotify[key] = now
    const notification = new Notification({ title, body, icon: iconAsset, silent: false })
    activeNotifications.add(notification)
    notification.on('click', () => {
      activeNotifications.delete(notification)
      showMainWindow()
    })
    notification.on('close', () => activeNotifications.delete(notification))
    notification.show()
  }

  const { thresholds } = settings
  if (stats.cpuTemp != null && stats.cpuTemp >= thresholds.cpuTemp) {
    fire('temp', 'High CPU temperature', `CPU is running at ${stats.cpuTemp}°C`)
  }
  if (stats.cpuLoad >= thresholds.cpuLoad) {
    fire('cpu', 'High CPU load', `CPU load is at ${stats.cpuLoad}%`)
  }
  const memPct = stats.mem.total ? (stats.mem.used / stats.mem.total) * 100 : 0
  if (memPct >= thresholds.memUsage) {
    fire('mem', 'High memory usage', `Memory usage is at ${Math.round(memPct)}%`)
  }
  for (const vol of stats.fsSize) {
    if (vol.use >= thresholds.diskUsage) {
      fire(`disk:${vol.mount}`, 'Disk almost full', `${vol.mount} is ${Math.round(vol.use)}% full`)
    }
  }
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
  if ('refreshMs' in patch) restartPolling()
  if ('launchAtStartup' in patch) applyLoginItem(next.launchAtStartup)
  if ('theme' in patch) nativeTheme.themeSource = next.theme
  // Apply the launch mode immediately so the choice is visible right away.
  if ('startMode' in patch && mainWindow && !mainWindow.isDestroyed()) {
    if (next.startMode === 'fullscreen') mainWindow.setFullScreen(true)
    else if (next.startMode === 'maximized') {
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false)
      mainWindow.maximize()
    } else if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false)
  }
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

  ipcMain.handle(CH.sysStatic, guardHandle(() => getStatic()))
  ipcMain.handle(CH.sysDynamic, guardHandle(() => getDynamic()))
  ipcMain.handle(CH.sysProcesses, guardHandle(() => getProcesses()))
  ipcMain.handle(CH.meta, guardHandle(() => buildMeta()))
  ipcMain.handle(CH.settingsGet, guardHandle(() => getSettings()))
  ipcMain.handle(CH.reportExport, guardHandle(() => exportReport()))
  ipcMain.handle(CH.relaunchAdmin, guardHandle(() => relaunchAsAdmin()))
  ipcMain.handle(CH.updateCheck, guardHandle(() => checkForUpdates()))
  ipcMain.handle(CH.updateGet, guardHandle(() => getUpdateStatus()))
  ipcMain.handle(CH.agentStatus, guardHandle(() => getAgentOverview()))
  ipcMain.handle(CH.agentFactories, guardHandle(() => listAgentFactories()))
  ipcMain.handle(CH.agentParts, guardHandle(() => listAgentParts()))
  ipcMain.handle(CH.agentRecover, guardHandle(() => recoverAgentInfo()))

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

    startDevAgent();
    startAgentEvents({
      onNotification: (title, message) => showAgentNotification(title, message),
      onLockScreen: () => lockWorkstation(),
      onConnectionChange: () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(CH.agentChanged)
      },
      onUsbUnauthorized: (info) => handleUsbUnauthorized(info)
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

    startCpuClockMonitor()
    startSensorMonitor()
    startPolling()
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
  stopPolling()
  if (usbScanTimer) clearInterval(usbScanTimer)
  usbScanTimer = null
  stopCpuClockMonitor()
  stopSensorMonitor()
  stopAgentEvents()
  destroyTray()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
