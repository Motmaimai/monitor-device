// Isolated preload for UI verification only. Never communicates with the real agent.
const { contextBridge, ipcRenderer } = require('electron')
const invoke = (method, ...args) => ipcRenderer.invoke('fixture:invoke', method, args)
const subscribe = (channel, callback) => {
  const listener = (_event, value) => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}
contextBridge.exposeInMainWorld('sysapi', {
  getStatic: () => invoke('hardware'),
  getMeta: () => invoke('meta'),
  getSettings: () => invoke('settings'),
  copyText: (text) => invoke('copy', text),
  notifyLoaded: () => ipcRenderer.send('fixture:loaded'),
  onSettingsChange: (callback) => subscribe('fixture:settings', callback),
  onOpenSettings: (callback) => subscribe('fixture:open-settings', callback)
})
contextBridge.exposeInMainWorld('agent', {
  setUsbManagement: (enabled, password) => invoke('usb-mode', { enabled, password }),
  getOverview: () => invoke('overview'),
  listFactories: () => invoke('factories'),
  listParts: () => invoke('parts'),
  register: (data) => invoke('register', data),
  recover: () => invoke('recover'),
  onChanged: (callback) => subscribe('fixture:changed', callback),
  onUsbPrompt: (callback) => subscribe('fixture:usb', callback)
})
contextBridge.exposeInMainWorld('updater', {
  getStatus: () => invoke('update'),
  check: () => invoke('update'),
  onStatus: (callback) => subscribe('fixture:update', callback)
})
contextBridge.exposeInMainWorld('__panelFixture', {
  listeners: () =>
    Object.fromEntries(
      ['changed', 'settings', 'usb', 'update'].map((key) => [
        key,
        ipcRenderer.listenerCount('fixture:' + key)
      ])
    )
})
