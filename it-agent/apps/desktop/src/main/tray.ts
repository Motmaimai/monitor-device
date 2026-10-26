import { Tray, Menu, Notification, nativeImage } from 'electron'
import trayIconAsset from '../../resources/tray-icon.png?asset'
import type { DynamicStats } from '@shared/ipc'

let tray: Tray | null = null

export interface TrayCallbacks {
  onShowWindow: () => void
  onToggleWindow: () => void
  onCheckUpdates: () => void
  onQuit: () => void
}

export function createTray(cb: TrayCallbacks): Tray {
  const image = nativeImage.createFromPath(trayIconAsset).resize({ width: 18, height: 18 })
  if (process.platform === 'darwin') image.setTemplateImage(true)

  tray = new Tray(image)
  tray.setToolTip('ITTracking Tool')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open ITTracking Tool', click: () => cb.onShowWindow() },
      { type: 'separator' },
      { label: 'Check for Updates', click: () => cb.onCheckUpdates() },
      { type: 'separator' },
      { label: 'Quit ITTracking Tool', click: () => cb.onQuit() }
    ])
  )
  tray.on('click', () => cb.onToggleWindow())
  // Double-click always brings the window to the front (never hides it).
  tray.on('double-click', () => cb.onShowWindow())
  return tray
}

export function updateTrayStats(stats: DynamicStats): void {
  if (!tray) return
  const memPct = stats.mem.total ? Math.round((stats.mem.used / stats.mem.total) * 100) : 0
  const temp = stats.cpuTemp != null ? ` | ${stats.cpuTemp}°C` : ''
  tray.setToolTip(`ITTracking Tool\nCPU ${stats.cpuLoad}%${temp} | RAM ${memPct}%`)
}

/** One-off hint after the window is first hidden, so closing doesn't look like quitting. */
export function showTrayHint(title: string, content: string, icon: string): void {
  if (!tray) return
  // Balloons are Windows only; other platforms fall back to a notification.
  if (process.platform === 'win32') tray.displayBalloon({ title, content, icon })
  else if (Notification.isSupported()) new Notification({ title, body: content, icon }).show()
}

export function destroyTray(): void {
  tray?.destroy()
  tray = null
}

export function hasTray(): boolean {
  return tray !== null
}
