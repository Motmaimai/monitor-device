import Store from 'electron-store'
import type { AppSettings } from '@shared/ipc'

export const defaultSettings: AppSettings = {
  theme: 'dark',
  accentColor: '#3b82f6',
  startMode: 'maximized',
  refreshMs: 2000,
  showSystemDrives: false,
  minimizeToTray: true,
  closeToTray: true,
  launchAtStartup: false,
  notificationsEnabled: true,
  thresholds: { cpuTemp: 85, cpuLoad: 90, memUsage: 90, diskUsage: 90 },
  hasOnboarded: false
}

export interface WindowBounds {
  width: number
  height: number
  x?: number
  y?: number
  maximized: boolean
}

interface StoreSchema {
  settings: AppSettings
  windowBounds: WindowBounds
  settingsVersion?: number
  trayHintShown: boolean
}

// Bumped whenever a default changes in a way that must also reach existing
// installs. Deliberately absent from the store defaults below: electron-store
// writes missing defaults on open, which would mark old installs as migrated.
const SETTINGS_VERSION = 2

// electron-store reads app.getPath('userData') in its constructor, so it is
// created lazily on first use rather than at module import time.
let store: Store<StoreSchema> | null = null

function db(): Store<StoreSchema> {
  if (!store) {
    store = new Store<StoreSchema>({
      name: 'syspeek-config',
      defaults: {
        settings: defaultSettings,
        windowBounds: { width: 1280, height: 800, maximized: true },
        trayHintShown: false
      }
    })
    migrateSettings(store)
  }
  return store
}

function migrateSettings(s: Store<StoreSchema>): void {
  const version = s.get('settingsVersion', 1)
  if (version >= SETTINGS_VERSION) return
  if (version < 2) {
    // v2: closing the window keeps the app running in the tray. Earlier builds
    // saved the old `false` default into every config, so it is reset once;
    // the switch in Settings still turns it off afterwards.
    s.set('settings', { ...defaultSettings, ...s.get('settings'), closeToTray: true })
  }
  s.set('settingsVersion', SETTINGS_VERSION)
}

export function getSettings(): AppSettings {
  const saved = db().get('settings')
  return {
    ...defaultSettings,
    ...saved,
    thresholds: { ...defaultSettings.thresholds, ...(saved?.thresholds ?? {}) }
  }
}

export function setSettings(patch: Partial<AppSettings>): AppSettings {
  const current = getSettings()
  const next: AppSettings = {
    ...current,
    ...patch,
    thresholds: { ...current.thresholds, ...(patch.thresholds ?? {}) }
  }
  db().set('settings', next)
  return next
}

export function getBounds(): WindowBounds {
  return db().get('windowBounds')
}

export function setBounds(bounds: WindowBounds): void {
  db().set('windowBounds', bounds)
}

export function getTrayHintShown(): boolean {
  return db().get('trayHintShown')
}

export function setTrayHintShown(): void {
  db().set('trayHintShown', true)
}
