import type { Systeminformation } from 'systeminformation'

/**
 * Single source of truth for every IPC channel name. Main registers handlers
 * against these, the preload bridge references the same constants, and nothing
 * else in the app is allowed to invent a channel string. Keeping them here is
 * what makes the "one function per channel" preload contract auditable.
 */
export const CH = {
  sysStatic: 'sys:static',
  sysDynamic: 'sys:dynamic',
  sysProcesses: 'sys:processes',
  statsUpdate: 'stats:update',
  meta: 'sys:meta',
  openExternal: 'shell:open-external',
  splashDone: 'splash:done',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsChanged: 'settings:changed',
  openSettings: 'ui:open-settings',
  reportExport: 'report:export',
  relaunchAdmin: 'app:relaunch-admin',
  clipboardWrite: 'clipboard:write',
  updateStatus: 'update:status',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateGet: 'update:get',
  agentStatus: 'agent:status',
  agentFactories: 'agent:factories',
  agentParts: 'agent:parts',
  agentRegister: 'agent:register',
  agentRecover: 'agent:recover',
  agentSecurity: 'agent:security',
  agentChanged: 'agent:changed',
  usbPrompt: 'usb:prompt',
  usbRequest: 'usb:request',
  remoteInject: 'remote:inject',
  remoteEnded: 'remote:ended'
} as const

/** Payload the service relays when an operator starts a remote-desktop session. */
export interface RemoteStartInfo {
  sessionId: string
  mode: 'view' | 'control'
  nonce: string
  backendUrl: string
  deviceId: string
}

/** Input event sent from the host renderer to the main process for injection (Full-Control). */
export interface RemoteInputEvent {
  kind: 'mouse' | 'key'
  action: string
  x?: number
  y?: number
  button?: number
  key?: string
}

/** Bridge exposed to the remote-host renderer window only. */
export interface RemoteApi {
  inject: (event: RemoteInputEvent) => void
  ended: (sessionId: string) => void
}

/** Static, gathered-once hardware inventory (mirrors the old one-shot si.get). */
export interface StaticInfo {
  cpu?: Systeminformation.CpuData
  cpuCache?: Systeminformation.CpuCacheData
  mem?: Systeminformation.MemData
  memLayout?: Systeminformation.MemLayoutData[]
  graphics?: Systeminformation.GraphicsData
  battery?: Systeminformation.BatteryData
  osInfo?: Systeminformation.OsData
  uuid?: Systeminformation.UuidData
  versions?: Systeminformation.VersionData
  diskLayout?: Systeminformation.DiskLayoutData[]
  networkInterfaces?: Systeminformation.NetworkInterfacesData[]
  networkGatewayDefault?: string
  networkInterfaceDefault?: string
  system?: Systeminformation.SystemData
  bios?: Systeminformation.BiosData
  baseboard?: Systeminformation.BaseboardData
  chassis?: Systeminformation.ChassisData
  audio?: Systeminformation.AudioData[]
  bluetoothDevices?: Systeminformation.BluetoothDeviceData[]
  printer?: Systeminformation.PrinterData[]
  usb?: Systeminformation.UsbData[]
  wifiNetworks?: Systeminformation.WifiNetworkData[]
}

export interface MemStats {
  total: number
  used: number
  free: number
  active: number
  available: number
  buffcache: number
  slab: number
  swaptotal: number
  swapused: number
  swapfree: number
}

export interface DiskIoStats {
  read: number
  write: number
  rIO: number
  wIO: number
  tIO: number
}

export interface NetStats {
  rx: number
  tx: number
  rxTotal: number
  txTotal: number
  iface: string
}

export interface FsVolume {
  fs: string
  type: string
  size: number
  used: number
  available: number
  use: number
  mount: string
}

export interface SensorReading {
  label: string
  value: number
}

export interface FanReading {
  label: string
  rpm: number
}

/** Enriched hardware sensors from the hybrid sensor bridge (see main/sensors.ts). */
export interface SensorSnapshot {
  source: 'librehardwaremonitor' | 'acpi' | 'none'
  cpuTemp: number | null
  gpuTemp: number | null
  cpuPower: number | null
  gpuLoad: number | null
  temps: SensorReading[]
  fans: FanReading[]
}

/**
 * Live telemetry, computed and aggregated in the main process and pushed to the
 * renderer on a single consolidated interval. Moving this aggregation out of the
 * renderer is the core "improve logic" change.
 */
export interface DynamicStats {
  cpuLoad: number
  cpuSpeed: number
  cpuTemp: number | null
  cpuModel: string
  cpuCores: number[]
  mem: MemStats
  disks: DiskIoStats
  net: NetStats
  fsSize: FsVolume[]
  uptime: number
  sensors: SensorSnapshot
  timestamp: number
}

export interface ProcessInfo {
  pid: number
  name: string
  cpu: number
  mem: number
  memRss: number
  memVsz: number
  user: string
  command: string
  state: string
  priority: number
  started: string
}

export interface ProcessSnapshot {
  all: number
  list: ProcessInfo[]
}

export interface SystemMeta {
  platform: NodeJS.Platform
  arch: string
  appName: string
  appVersion: string
  electronVersion: string
  nodeVersion: string
  chromeVersion: string
  v8Version: string
  isElevated: boolean
  isPackaged: boolean
}

export interface ThresholdSettings {
  cpuTemp: number
  cpuLoad: number
  memUsage: number
  diskUsage: number
}

/** How the main window opens on launch. */
export type StartMode = 'maximized' | 'fullscreen' | 'remember'

export interface AppSettings {
  theme: 'dark' | 'light'
  accentColor: string
  startMode: StartMode
  refreshMs: number
  showSystemDrives: boolean
  minimizeToTray: boolean
  closeToTray: boolean
  launchAtStartup: boolean
  notificationsEnabled: boolean
  thresholds: ThresholdSettings
  hasOnboarded: boolean
}

export type UpdateState =
  'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'

export interface UpdateStatus {
  state: UpdateState
  version: string | null
  releaseNotes: string | null
  percent: number
  bytesPerSecond: number
  transferred: number
  total: number
  error: string | null
  /**
   * True where the app can detect an update but not install one, currently
   * macOS. The renderer offers a link to the release instead of a progress bar
   * and a restart button. Decided in the main process so the platform rule
   * lives in one place rather than being re-derived in the UI.
   */
  manualDownload: boolean
  /** Where to send someone when `manualDownload` is true. */
  releaseUrl: string
}

export interface ExportResult {
  ok: boolean
  path?: string
  canceled?: boolean
  error?: string
}

export interface ExternalOpenResult {
  ok: boolean
  reason?: string
}

/**
 * The exact, whitelisted surface exposed to the renderer through contextBridge.
 * There is deliberately one method per capability; the renderer never receives a
 * generic `invoke` or raw `ipcRenderer`.
 */
export interface SysApi {
  getStatic(): Promise<StaticInfo>
  getDynamic(): Promise<DynamicStats>
  getProcesses(): Promise<ProcessSnapshot>
  getMeta(): Promise<SystemMeta>
  getSettings(): Promise<AppSettings>
  setSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  openExternal(url: string): Promise<ExternalOpenResult>
  exportReport(): Promise<ExportResult>
  relaunchAsAdmin(): Promise<boolean>
  /** Writes plain text to the system clipboard (main process; size-limited). */
  copyText(text: string): Promise<boolean>
  notifyLoaded(): void
  onStats(callback: (stats: DynamicStats) => void): () => void
  onSettingsChange(callback: (settings: AppSettings) => void): () => void
  onOpenSettings(callback: () => void): () => void
}

export interface UpdaterApi {
  check(): Promise<void>
  getStatus(): Promise<UpdateStatus>
  installNow(): void
  onStatus(callback: (status: UpdateStatus) => void): () => void
}

/* -------------------------------------------------------------------------- */
/* Background agent (agent-service)                                            */
/* -------------------------------------------------------------------------- */

/**
 * Windows service state as reported by the Service Control Manager. `unsupported` on non-Windows
 * development machines, `unknown` when sc.exe could not be queried.
 */
export type AgentServiceState =
  | 'running'
  | 'stopped'
  | 'start_pending'
  | 'stop_pending'
  | 'paused'
  | 'not_installed'
  | 'unsupported'
  | 'unknown'

/** Failure categories for calls to the agent; `message` is safe to show to the user. */
export type AgentErrorCode =
  | 'UNREACHABLE'
  | 'TIMEOUT'
  | 'ACCESS_DENIED'
  | 'VALIDATION_FAILED'
  | 'SERVER_ERROR'
  | 'NOT_SUPPORTED'
  | 'AGENT_ERROR'
  | 'BUSY'

export type AgentResult<T> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: { code: AgentErrorCode; message: string } }

/** Body of the agent's GET /status (protocol 2). */
export interface AgentStatusInfo {
  protocolVersion: number
  agentVersion: string
  pid: number
  startedAt: string
  configReadable: boolean
  device: { registered: boolean; id: string | null }
  registration: { username: string | null; factory: string | null; part: string | null }
  backend: {
    server: string | null
    lastHeartbeatAt: string | null
    lastSuccessAt: string | null
    lastError: string | null
    lastErrorAt: string | null
  }
  policies: Record<string, boolean>
  desktopSessions: number
}

/** What the desktop knows about the agent: service manager state and the API answer, separately. */
export interface AgentOverview {
  service: AgentServiceState
  api: AgentResult<AgentStatusInfo>
  /** True while the desktop holds the event stream (notifications / lock requests). */
  eventsConnected: boolean
  checkedAt: string
}

export interface AgentOption {
  _id: string
  name: string
}

export interface AgentRegistration {
  username: string
  factory?: string
  part?: string
}

/**
 * Result of recovering a prior registration by this machine's MAC address.
 * `found` is false when the server has no device for this MAC yet (e.g. a first install);
 * `saved` says whether the recovered values were written to the agent's config file.
 */
export interface AgentRecoveredInfo {
  found: boolean
  saved?: boolean
  mac: string
  username?: string
  factory?: string | null
  part?: string | null
}

/** An unauthorized USB device the agent asked the desktop to prompt about. */
export interface UsbPromptInfo {
  usbId: string
  name: string
  manufacturer?: string
  serial?: string
  computer?: string
}

export interface AgentApi {
  setUsbManagement(enabled: boolean, password: string): Promise<AgentResult<{ allowed: boolean }>>
  getOverview(): Promise<AgentOverview>
  listFactories(): Promise<AgentResult<AgentOption[]>>
  listParts(): Promise<AgentResult<AgentOption[]>>
  register(data: AgentRegistration): Promise<AgentResult<{ device: string }>>
  recover(): Promise<AgentResult<AgentRecoveredInfo>>
  requestUsb(usbId: string): Promise<AgentResult<{ status?: string }>>
  onUsbPrompt(callback: (info: UsbPromptInfo) => void): () => void
  onChanged(callback: () => void): () => void
}
