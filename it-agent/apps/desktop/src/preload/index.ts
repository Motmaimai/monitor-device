import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  CH,
  type SysApi,
  type UpdaterApi,
  type AgentApi,
  type AppSettings,
  type AgentRegistration,
  type RemoteApi,
  type RemoteInputEvent
} from '@shared/ipc'

// The preload is the only place allowed to touch ipcRenderer. Everything the
// renderer can do is one explicit method here; there is no passthrough.
function subscribe<T>(channel: string, callback: (data: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, data: T): void => callback(data)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const sysapi: SysApi = {
  getStatic: () => ipcRenderer.invoke(CH.sysStatic),
  getDynamic: () => ipcRenderer.invoke(CH.sysDynamic),
  getProcesses: () => ipcRenderer.invoke(CH.sysProcesses),
  getMeta: () => ipcRenderer.invoke(CH.meta),
  getSettings: () => ipcRenderer.invoke(CH.settingsGet),
  setSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke(CH.settingsSet, patch),
  openExternal: (url: string) => ipcRenderer.invoke(CH.openExternal, url),
  exportReport: () => ipcRenderer.invoke(CH.reportExport),
  relaunchAsAdmin: () => ipcRenderer.invoke(CH.relaunchAdmin),
  copyText: (text: string) => ipcRenderer.invoke(CH.clipboardWrite, text),
  notifyLoaded: () => ipcRenderer.send(CH.splashDone),
  onStats: (callback) => subscribe(CH.statsUpdate, callback),
  onSettingsChange: (callback) => subscribe(CH.settingsChanged, callback),
  onOpenSettings: (callback) => subscribe(CH.openSettings, () => callback())
}

const updater: UpdaterApi = {
  check: () => ipcRenderer.invoke(CH.updateCheck),
  getStatus: () => ipcRenderer.invoke(CH.updateGet),
  installNow: () => ipcRenderer.send(CH.updateInstall),
  onStatus: (callback) => subscribe(CH.updateStatus, callback)
}

const agent: AgentApi = {
  setUsbManagement: (enabled: boolean, password: string) =>
    ipcRenderer.invoke(CH.agentSecurity, enabled, password),
  getOverview: () => ipcRenderer.invoke(CH.agentStatus),
  listFactories: () => ipcRenderer.invoke(CH.agentFactories),
  listParts: () => ipcRenderer.invoke(CH.agentParts),
  register: (data: AgentRegistration) => ipcRenderer.invoke(CH.agentRegister, data),
  recover: () => ipcRenderer.invoke(CH.agentRecover),
  requestUsb: (usbId: string) => ipcRenderer.invoke(CH.usbRequest, usbId),
  onUsbPrompt: (callback) => subscribe(CH.usbPrompt, callback),
  onChanged: (callback) => subscribe(CH.agentChanged, () => callback())
}

// Only the remote-host window uses this; it forwards input events and lifecycle to main.
const remote: RemoteApi = {
  inject: (event: RemoteInputEvent) => ipcRenderer.send(CH.remoteInject, event),
  ended: (sessionId: string) => ipcRenderer.send(CH.remoteEnded, sessionId)
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('sysapi', sysapi)
  contextBridge.exposeInMainWorld('updater', updater)
  contextBridge.exposeInMainWorld('agent', agent)
  contextBridge.exposeInMainWorld('remote', remote)
} else {
  // Fallback for the unlikely case contextIsolation is disabled.
  ;(globalThis as unknown as { sysapi: SysApi }).sysapi = sysapi
  ;(globalThis as unknown as { updater: UpdaterApi }).updater = updater
  ;(globalThis as unknown as { agent: AgentApi }).agent = agent
  ;(globalThis as unknown as { remote: RemoteApi }).remote = remote
}
