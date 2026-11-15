import { BrowserWindow, desktopCapturer, dialog, ipcMain, screen } from 'electron'
import { createRequire } from 'node:module'
import { CH, type RemoteStartInfo, type RemoteInputEvent } from '@shared/ipc'

/**
 * Remote-desktop HOST side, running in the desktop app (user session) — the only place that can
 * capture the screen and inject input (a session-0 service cannot). The service relays a
 * `remote-start` event here; we ask the user for consent, open a hidden window that captures the
 * screen and runs the WebRTC host peer, and show a visible "being controlled" banner.
 *
 * Full-Control input injection needs a native module which is NOT bundled by default. When it is
 * absent we degrade to View-Only honestly instead of pretending the mouse/keyboard are controlled.
 */
export interface RemoteHostDeps {
  resolvePreload: () => string
  loadRenderer: (win: BrowserWindow, htmlFile: string, query: Record<string, string>) => void
}

let deps: RemoteHostDeps | null = null
let hostWindow: BrowserWindow | null = null
let bannerWindow: BrowserWindow | null = null
let current: RemoteStartInfo | null = null

// Optional native input backend. Loaded lazily; `null` means "not available" (View-Only only).
let injector: ((e: RemoteInputEvent) => void) | null | undefined
const loadInjector = (): ((e: RemoteInputEvent) => void) | null => {
  if (injector !== undefined) return injector
  try {
    const requireCjs = createRequire(__filename)
    const nut: any = requireCjs('@nut-tree-fork/nut-js')
    const { mouse, keyboard, Button, straightTo, Point } = nut
    injector = (e: RemoteInputEvent): void => {
      try {
        if (e.kind === 'mouse' && typeof e.x === 'number' && typeof e.y === 'number') {
          const { width, height } = screen.getPrimaryDisplay().size
          const pt = new Point(Math.round(e.x * width), Math.round(e.y * height))
          const button = e.button === 2 ? Button.RIGHT : Button.LEFT
          if (e.action === 'mousemove') mouse.move(straightTo(pt))
          else if (e.action === 'mousedown') {
            mouse.move(straightTo(pt))
            mouse.pressButton(button)
          } else if (e.action === 'mouseup') mouse.releaseButton(button)
        } else if (e.kind === 'key' && e.key) {
          if (e.action === 'keydown') keyboard.pressKey(e.key)
          else if (e.action === 'keyup') keyboard.releaseKey(e.key)
        }
      } catch {
        /* ignore a single bad input event */
      }
    }
  } catch {
    injector = null
  }
  return injector
}

export function initRemoteHost(d: RemoteHostDeps): void {
  deps = d
  ipcMain.on(CH.remoteInject, (_e, event: RemoteInputEvent) => {
    if (current?.mode === 'control') loadInjector()?.(event)
  })
  ipcMain.on(CH.remoteEnded, (_e, sessionId: string) => stopRemoteHost(sessionId))
}

function showBanner(control: boolean): void {
  const display = screen.getPrimaryDisplay()
  const width = 420
  const height = 40
  bannerWindow = new BrowserWindow({
    width,
    height,
    x: Math.round(display.workArea.x + (display.workArea.width - width) / 2),
    y: display.workArea.y + 8,
    frame: false,
    transparent: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    focusable: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  bannerWindow.setIgnoreMouseEvents(true)
  const label = control ? 'Máy đang được ĐIỀU KHIỂN từ xa' : 'Màn hình đang được CHIA SẺ từ xa'
  const html = `<body style="margin:0;font:600 13px 'Segoe UI',sans-serif;background:#b91c1c;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh">● ${label}</body>`
  bannerWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
}

export function startRemoteHost(info: RemoteStartInfo): void {
  if (!deps) return
  stopRemoteHost() // only one session at a time
  current = info

  const controlRequested = info.mode === 'control'
  const controlAvailable = controlRequested && Boolean(loadInjector())

  // Consent is mandatory and happens in the user's session; no hidden control.
  const message = controlRequested
    ? 'Một quản trị viên muốn ĐIỀU KHIỂN máy tính này từ xa.'
    : 'Một quản trị viên muốn XEM màn hình máy tính này từ xa.'
  const detail = controlRequested && !controlAvailable
    ? 'Lưu ý: tính năng điều khiển (chuột/phím) chưa khả dụng trên máy này, chỉ có thể xem màn hình.'
    : undefined
  const accepted =
    dialog.showMessageBoxSync({
      type: 'warning',
      buttons: ['Từ chối', 'Đồng ý'],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
      title: 'Yêu cầu điều khiển từ xa',
      message,
      detail
    }) === 1

  hostWindow = new BrowserWindow({
    show: false,
    // A hidden window would otherwise be background-throttled by Chromium, which stalls
    // getDisplayMedia and the WebRTC timers. Keep it rendering while hidden.
    paintWhenInitiallyHidden: true,
    webPreferences: {
      preload: deps.resolvePreload(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // required for desktop screen capture in the renderer
      backgroundThrottling: false
    }
  })
  hostWindow.webContents.session.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => callback(sources.length ? { video: sources[0] } : {}))
      .catch(() => callback({}))
  })
  hostWindow.on('closed', () => {
    hostWindow = null
  })

  deps.loadRenderer(hostWindow, 'remote-host.html', {
    sessionId: info.sessionId,
    nonce: info.nonce,
    backendUrl: info.backendUrl,
    deviceId: info.deviceId,
    mode: controlAvailable ? 'control' : 'view',
    consent: accepted ? '1' : '0'
  })

  if (accepted) showBanner(controlAvailable)
}

export function stopRemoteHost(sessionId?: string): void {
  if (sessionId && current && current.sessionId !== sessionId) return
  current = null
  if (bannerWindow && !bannerWindow.isDestroyed()) bannerWindow.close()
  bannerWindow = null
  if (hostWindow && !hostWindow.isDestroyed()) hostWindow.close()
  hostWindow = null
}
