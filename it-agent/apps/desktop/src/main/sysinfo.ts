import si from 'systeminformation'
import { exec } from 'node:child_process'
import type { StaticInfo, DynamicStats, ProcessSnapshot, ProcessInfo, FsVolume } from '@shared/ipc'
import { liveCpuGHz } from './cpuclock'
import { getSensors } from './sensors'

// The full static inventory is expensive and never changes during a session, so
// it is gathered once and cached. Everything here runs in the Node main process,
// which is what lets us keep the renderer sandboxed.
let cachedStatic: StaticInfo | null = null
let staticRequest: Promise<StaticInfo> | null = null

export async function getStatic(force = false): Promise<StaticInfo> {
  if (cachedStatic && !force) return cachedStatic
  if (staticRequest) return staticRequest
  staticRequest = (async () => {
    const data = (await si.get({
      cpu: '*',
      cpuCache: '*',
      mem: '*',
      memLayout: '*',
      graphics: 'controllers, displays',
      battery: '*',
      osInfo: '*',
      uuid: '*',
      versions: '*',
      diskLayout: '*',
      networkInterfaces: '*',
      networkGatewayDefault: '*',
      networkInterfaceDefault: '*',
      system: '*',
      bios: '*',
      baseboard: '*',
      chassis: '*',
      audio: '*',
      bluetoothDevices: '*',
      printer: '*',
      usb: '*',
      wifiNetworks: '*'
    })) as unknown as StaticInfo
    cachedStatic = data
    return data
  })()
  try {
    return await staticRequest
  } finally {
    staticRequest = null
  }
}

// CPU brand and base clock do not change during a session, but getDynamic ran
// si.cpu() on every poll to read them. Fetch once and reuse.
let cpuBase: { brand: string; speed: number } | null = null

async function getCpuBase(): Promise<{ brand: string; speed: number }> {
  if (cpuBase) return cpuBase
  const c = await si.cpu()
  cpuBase = { brand: c.brand || 'Unknown CPU', speed: c.speed || 0 }
  return cpuBase
}

// Volume capacity changes slowly, so fsSize is cached briefly instead of being
// enumerated (a WMI call on Windows) on every poll.
const FS_TTL_MS = 30_000
let fsCache: { at: number; value: FsVolume[] } | null = null

async function getFsSize(): Promise<FsVolume[]> {
  const now = Date.now()
  if (fsCache && now - fsCache.at < FS_TTL_MS) return fsCache.value
  const fs = await si.fsSize()
  const value: FsVolume[] = (fs || [])
    .filter((v) => v.size > 0)
    .map((v) => ({
      fs: v.fs,
      type: v.type,
      size: v.size,
      used: v.used,
      available: v.available,
      use: v.use,
      mount: v.mount
    }))
  fsCache = { at: now, value }
  return value
}

export async function getDynamic(): Promise<DynamicStats> {
  const sensors = getSensors()
  const base = await getCpuBase()

  const [load, mem, disks, net, fsSize, time] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.disksIO(),
    si.networkStats(),
    getFsSize(),
    Promise.resolve(si.time())
  ])

  // Live clock: the typeperf-derived value is the primary source on Windows;
  // only pay for si.cpuCurrentSpeed() when it is unavailable.
  let cpuSpeed = liveCpuGHz(base.speed)
  if (cpuSpeed == null) {
    const speed = await si.cpuCurrentSpeed()
    cpuSpeed = speed.avg || speed.min || 0
  }

  // Temperature: the sensors stream (LHM/ACPI) supplies this on most Windows
  // machines; only fall back to the slow si.cpuTemperature() when it has none.
  let cpuTemp = sensors.cpuTemp
  if (cpuTemp == null) {
    try {
      const temp = await si.cpuTemperature()
      cpuTemp = typeof temp.main === 'number' && temp.main > 0 ? temp.main : null
    } catch {
      cpuTemp = null
    }
  }

  const netArray = Array.isArray(net) ? net : net ? [net] : []
  const netAgg = netArray.reduce(
    (acc, n) => ({
      rx: acc.rx + (n.rx_sec || 0),
      tx: acc.tx + (n.tx_sec || 0),
      rxTotal: acc.rxTotal + (n.rx_bytes || 0),
      txTotal: acc.txTotal + (n.tx_bytes || 0),
      iface: n.iface || acc.iface
    }),
    { rx: 0, tx: 0, rxTotal: 0, txTotal: 0, iface: '' }
  )

  const m = mem as unknown as Record<string, number>

  return {
    cpuLoad: Number((load.currentLoad || 0).toFixed(1)),
    cpuSpeed,
    cpuTemp,
    cpuModel: base.brand,
    cpuCores: (load.cpus || []).map((c) => Number((c.load || 0).toFixed(1))),
    mem: {
      total: m.total || 0,
      used: m.used || 0,
      free: m.free || 0,
      active: m.active || 0,
      available: m.available || 0,
      buffcache: m.buffcache || 0,
      slab: m.slab || 0,
      swaptotal: m.swaptotal || 0,
      swapused: m.swapused || 0,
      swapfree: m.swapfree || 0
    },
    disks: {
      read: disks?.rIO_sec ?? 0,
      write: disks?.wIO_sec ?? 0,
      rIO: disks?.rIO ?? 0,
      wIO: disks?.wIO ?? 0,
      tIO: disks?.tIO ?? 0
    },
    net: netAgg,
    fsSize,
    uptime: time?.uptime || 0,
    sensors,
    timestamp: Date.now()
  }
}

export async function getProcesses(limit = 200): Promise<ProcessSnapshot> {
  const procs = await si.processes()
  const list: ProcessInfo[] = (procs.list || [])
    .sort((a, b) => (b.cpu || 0) - (a.cpu || 0))
    .slice(0, limit)
    .map((p) => ({
      pid: p.pid,
      name: p.name || '',
      cpu: p.cpu || 0,
      mem: p.mem || 0,
      memRss: p.memRss || 0,
      memVsz: p.memVsz || 0,
      user: p.user || '',
      command: p.command || '',
      state: p.state || '',
      priority: p.priority || 0,
      started: p.started || ''
    }))
  return { all: Number.isFinite(procs.all) ? procs.all : list.length, list }
}

/** Best effort admin/root detection used to surface elevated-only fields in the UI. */
export function isElevated(): Promise<boolean> {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      exec('net session', { windowsHide: true }, (err) => resolve(!err))
    } else {
      resolve(typeof process.getuid === 'function' && process.getuid() === 0)
    }
  })
}
