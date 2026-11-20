import http from 'node:http'
import { execFile } from 'node:child_process'
import type {
  AgentErrorCode,
  AgentOption,
  AgentOverview,
  AgentRecoveredInfo,
  AgentRegistration,
  AgentResult,
  AgentServiceState,
  AgentStatusInfo
} from '@shared/ipc'

/**
 * Client for the background agent (apps/agent-service) running as the Windows service
 * ITAgentBackgroundService. It talks to the agent's loopback HTTP API from the main process:
 * the agent refuses browser requests, so the renderer never calls it directly.
 * Protocol: it-agent/IT_AGENT_COMMUNICATION_CONTRACT.md.
 */
export const AGENT_SERVICE_NAME = 'ITAgentBackgroundService'
export const setUsbManagement = (
  enabled: boolean,
  password: string
): Promise<AgentResult<{ allowed: boolean }>> =>
  call('POST', '/security/authorize', 20000, {
    operation: enabled ? 'usb-enable' : 'usb-disable',
    password
  })
const AGENT_HOST = '127.0.0.1'
const AGENT_PORT = 54321
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024

const fail = <T>(code: AgentErrorCode, message: string): AgentResult<T> => ({
  ok: false,
  error: { code, message }
})

const codeForStatus = (status: number, error?: string): AgentErrorCode => {
  if (status === 403) return 'ACCESS_DENIED'
  if (status === 400 || status === 413) return 'VALIDATION_FAILED'
  if (status === 501) return 'NOT_SUPPORTED'
  if (status === 502) return 'SERVER_ERROR'
  if (error === 'NOT_SUPPORTED') return 'NOT_SUPPORTED'
  return 'AGENT_ERROR'
}

/** One request to the agent. Never throws: transport and API failures become an AgentResult. */
function call<T>(
  method: 'GET' | 'POST',
  path: string,
  timeoutMs: number,
  body?: unknown
): Promise<AgentResult<T>> {
  return new Promise((done) => {
    // A destroyed request also emits 'error'; only the first outcome counts.
    let settled = false
    const resolve = (result: AgentResult<T>): void => {
      if (settled) return
      settled = true
      done(result)
    }
    const payload = body === undefined ? undefined : JSON.stringify(body)
    const req = http.request(
      {
        host: AGENT_HOST,
        port: AGENT_PORT,
        method,
        path,
        timeout: timeoutMs,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : undefined
      },
      (res) => {
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > MAX_RESPONSE_BYTES) {
            req.destroy()
            resolve(fail('AGENT_ERROR', 'Agent response too large'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => {
          let json: { success?: boolean; result?: T; message?: string; error?: string } | null
          try {
            json = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          } catch {
            resolve(
              fail('AGENT_ERROR', `Agent returned an invalid response (HTTP ${res.statusCode})`)
            )
            return
          }
          const status = res.statusCode ?? 0
          if (status >= 200 && status < 300 && json?.success) {
            resolve({ ok: true, data: json.result as T, message: json.message })
          } else {
            resolve(
              fail(
                codeForStatus(status, json?.error),
                json?.message || `Agent error (HTTP ${status})`
              )
            )
          }
        })
      }
    )
    req.on('timeout', () => {
      req.destroy()
      resolve(fail('TIMEOUT', `The agent did not answer within ${Math.round(timeoutMs / 1000)} s`))
    })
    req.on('error', (err: NodeJS.ErrnoException) => {
      resolve(
        fail(
          'UNREACHABLE',
          err.code === 'ECONNREFUSED'
            ? 'The background agent is not answering on this computer'
            : err.message
        )
      )
    })
    if (payload) req.write(payload)
    req.end()
  })
}

/** `sc query` → state. Works for standard users (query rights are granted to Users). */
export function getServiceState(): Promise<AgentServiceState> {
  if (process.platform !== 'win32') return Promise.resolve('unsupported')
  return new Promise((resolve) => {
    execFile(
      'sc.exe',
      ['query', AGENT_SERVICE_NAME],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        // 1060 = ERROR_SERVICE_DOES_NOT_EXIST (sc.exe exits with the Win32 error code)
        // On a non-zero exit Node puts the numeric exit code in err.code (typed as string).
        if (err && (err as unknown as { code?: number | string }).code === 1060)
          return resolve('not_installed')
        const match = /STATE\s*:\s*\d+\s+([A-Z_]+)/.exec(stdout || '')
        if (!match) return resolve('unknown')
        const map: Record<string, AgentServiceState> = {
          RUNNING: 'running',
          STOPPED: 'stopped',
          START_PENDING: 'start_pending',
          STOP_PENDING: 'stop_pending',
          PAUSED: 'paused',
          CONTINUE_PENDING: 'start_pending',
          PAUSE_PENDING: 'stop_pending'
        }
        resolve(map[match[1]] ?? 'unknown')
      }
    )
  })
}

let eventsConnected = false

export async function getOverview(): Promise<AgentOverview> {
  const [service, api] = await Promise.all([
    getServiceState(),
    call<AgentStatusInfo>('GET', '/status', 5000)
  ])
  return { service, api, eventsConnected, checkedAt: new Date().toISOString() }
}

// Lists are proxied by the agent to the server, so allow for a slow server.
export const listFactories = (): Promise<AgentResult<AgentOption[]>> =>
  call('GET', '/factory', 20_000)
export const listParts = (): Promise<AgentResult<AgentOption[]>> => call('GET', '/part', 20_000)

// Recover a prior registration by MAC (agent → server → config). Hits the server, so allow for a slow link.
export const recoverInfo = (): Promise<AgentResult<AgentRecoveredInfo>> =>
  call('GET', '/recover', 20_000)

const OBJECT_ID = /^[a-f0-9]{24}$/i
let registering = false

/**
 * Registration collects the full inventory before uploading it, which can take a minute on
 * slower machines. Only one runs at a time (double-clicks, Enter in the form).
 */
export async function register(input: unknown): Promise<AgentResult<{ device: string }>> {
  const data = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const username = typeof data.username === 'string' ? data.username.trim() : ''
  if (!username || username.length > 100)
    return fail('VALIDATION_FAILED', 'Username is required (max 100 characters)')
  const body: AgentRegistration = { username }
  for (const key of ['factory', 'part'] as const) {
    const value = data[key]
    if (value === undefined || value === null || value === '') continue
    if (typeof value !== 'string' || !OBJECT_ID.test(value))
      return fail('VALIDATION_FAILED', `Invalid ${key}`)
    body[key] = value
  }
  if (registering) return fail('BUSY', 'A registration is already in progress')
  registering = true
  try {
    return await call('POST', '/information', 180_000, body)
  } finally {
    registering = false
  }
}

/* -------------------------------------------------------------------------- */
/* Event stream (service → desktop)                                            */
/* -------------------------------------------------------------------------- */

export interface UsbUnauthorizedInfo {
  usbId: string
  name: string
  manufacturer?: string
  serial?: string
  computer?: string
}

export interface RemoteStartInfo {
  sessionId: string
  mode: 'view' | 'control'
  nonce: string
  backendUrl: string
  deviceId: string
}

export interface AgentEventHandlers {
  onNotification: (title: string, message: string) => void
  onLockScreen: () => void
  onConnectionChange: (connected: boolean) => void
  onUsbUnauthorized: (info: UsbUnauthorizedInfo) => void
  onRemoteStart: (info: RemoteStartInfo) => void
  onRemoteStop: (sessionId: string) => void
}

/** Ask the agent to submit a USB approval request for this machine (never grants access). */
export const requestUsb = (
  usbId: string,
  requestedBy?: string
): Promise<AgentResult<{ status?: string }>> =>
  call('POST', '/usb/request', 20_000, { usbId, requestedBy })

/** Pull the currently-plugged unauthorized USB devices (reliable fallback for the prompt). */
export const scanUsb = (): Promise<AgentResult<{ devices: UsbUnauthorizedInfo[] }>> =>
  call('GET', '/usb/scan', 5000)

let stream: http.ClientRequest | null = null
let reconnectTimer: NodeJS.Timeout | null = null
let stopped = true
let backoffMs = 2000

/**
 * Keeps a GET /events stream open and reconnects with backoff (2 s → 30 s) when the service
 * restarts or is not running yet, so the desktop works whichever starts first.
 */
export function startAgentEvents(handlers: AgentEventHandlers): void {
  stopped = false
  const setConnected = (connected: boolean): void => {
    if (eventsConnected === connected) return
    eventsConnected = connected
    handlers.onConnectionChange(connected)
  }

  const scheduleReconnect = (): void => {
    setConnected(false)
    if (stopped || reconnectTimer) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connect()
    }, backoffMs)
    backoffMs = Math.min(backoffMs * 2, 30_000)
  }

  const dispatch = (type: string, data: string): void => {
    let event: {
      title?: unknown
      message?: unknown
      usbId?: unknown
      name?: unknown
      manufacturer?: unknown
      serial?: unknown
      computer?: unknown
      sessionId?: unknown
      mode?: unknown
      nonce?: unknown
      backendUrl?: unknown
      deviceId?: unknown
    }
    try {
      event = JSON.parse(data)
    } catch {
      return
    }
    if (type === 'notification' && typeof event.message === 'string') {
      const title = typeof event.title === 'string' ? event.title : 'IT Agent'
      handlers.onNotification(title.slice(0, 120), event.message.slice(0, 500))
    } else if (type === 'lock-screen') {
      handlers.onLockScreen()
    } else if (type === 'usb-unauthorized' && typeof event.usbId === 'string') {
      handlers.onUsbUnauthorized({
        usbId: event.usbId,
        name: typeof event.name === 'string' ? event.name.slice(0, 120) : 'USB device',
        manufacturer:
          typeof event.manufacturer === 'string' ? event.manufacturer.slice(0, 120) : undefined,
        serial: typeof event.serial === 'string' ? event.serial.slice(0, 120) : undefined,
        computer: typeof event.computer === 'string' ? event.computer.slice(0, 120) : undefined
      })
    } else if (type === 'remote-start' && typeof event.sessionId === 'string') {
      handlers.onRemoteStart({
        sessionId: event.sessionId,
        mode: event.mode === 'control' ? 'control' : 'view',
        nonce: typeof event.nonce === 'string' ? event.nonce : '',
        backendUrl: typeof event.backendUrl === 'string' ? event.backendUrl : '',
        deviceId: typeof event.deviceId === 'string' ? event.deviceId : ''
      })
    } else if (type === 'remote-stop') {
      handlers.onRemoteStop(typeof event.sessionId === 'string' ? event.sessionId : '')
    } else if (type === 'status') {
      handlers.onConnectionChange(eventsConnected)
    }
  }

  const connect = (): void => {
    if (stopped) return
    const req = http.get({ host: AGENT_HOST, port: AGENT_PORT, path: '/events' }, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        scheduleReconnect()
        return
      }
      backoffMs = 2000
      setConnected(true)
      res.setEncoding('utf8')
      let buffer = ''
      res.on('data', (chunk: string) => {
        buffer += chunk
        if (buffer.length > 1024 * 1024) buffer = '' // runaway stream: drop it
        let sep: number
        while ((sep = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 2)
          let type = 'message'
          const data: string[] = []
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) type = line.slice(6).trim()
            else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
          }
          if (data.length) dispatch(type, data.join('\n'))
        }
      })
      res.on('end', scheduleReconnect)
      res.on('error', scheduleReconnect)
    })
    req.on('error', scheduleReconnect)
    stream = req
  }

  connect()
}

export function stopAgentEvents(): void {
  stopped = true
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
  stream?.destroy()
  stream = null
  eventsConnected = false
}

/** Locks this user's workstation (the service cannot do it from session 0). */
export function lockWorkstation(): void {
  if (process.platform !== 'win32') return
  execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, () => undefined)
}
