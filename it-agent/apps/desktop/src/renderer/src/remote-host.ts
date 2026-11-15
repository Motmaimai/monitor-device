import type { RemoteApi } from '@shared/ipc'

/**
 * Remote-desktop HOST peer (runs in the hidden desktop window). It captures this screen and
 * answers the operator's WebRTC offer; media flows P2P (DTLS-SRTP), only SDP/ICE go through the
 * backend host-signaling channel, authenticated by sessionId + one-time nonce. Full-Control input
 * is forwarded to the main process, which injects it only if a native backend is available.
 */
declare global {
  interface Window {
    remote: RemoteApi
  }
}

const params = new URLSearchParams(location.search)
const sessionId = params.get('sessionId') || ''
const nonce = params.get('nonce') || ''
const backendUrl = (params.get('backendUrl') || '').replace(/\/$/, '')
const consent = params.get('consent') === '1'

const signalUrl = `${backendUrl}/api-public/device/remote/host/signal`
const streamUrl = `${backendUrl}/api-public/device/remote/host/stream?sessionId=${encodeURIComponent(
  sessionId
)}&nonce=${encodeURIComponent(nonce)}`

let pc: RTCPeerConnection | null = null
let iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
let pendingOffer: RTCSessionDescriptionInit | null = null
let started = false
let tracksReady = false

const postSignal = (type: string, data?: unknown): Promise<unknown> =>
  fetch(signalUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, nonce, type, data })
  }).catch(() => undefined)

// Lightweight status beacon relayed to the operator so the web UI can show where a
// handshake stalls (capturing / answered / failed) instead of a blank "connecting".
const report = (stage: string, detail?: string): void => {
  postSignal('hoststatus', { stage, detail })
}

const finish = (): void => {
  try {
    pc?.close()
  } catch {
    /* ignore */
  }
  pc = null
  window.remote?.ended(sessionId)
}

const applyOffer = async (offer: RTCSessionDescriptionInit): Promise<void> => {
  // Only answer once the screen track is attached, otherwise the answer carries no video.
  if (!pc || !tracksReady) {
    pendingOffer = offer
    return
  }
  await pc.setRemoteDescription(new RTCSessionDescription(offer))
  const answer = await pc.createAnswer()
  await pc.setLocalDescription(answer)
  await postSignal('answer', { type: answer.type, sdp: answer.sdp })
  await postSignal('active')
  report('answered')
}

const startCapture = async (): Promise<void> => {
  if (started) return
  started = true
  pc = new RTCPeerConnection({ iceServers })
  pc.onicecandidate = (e) => {
    if (e.candidate) postSignal('ice', e.candidate.toJSON())
  }
  pc.onconnectionstatechange = () => {
    if (!pc) return
    if (pc.connectionState === 'connected') report('connected')
    if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) finish()
  }
  // The operator creates the input data channel (Full-Control); forward it to main for injection.
  pc.ondatachannel = (e) => {
    e.channel.onmessage = (m) => {
      try {
        window.remote.inject(JSON.parse(m.data))
      } catch {
        /* ignore malformed input */
      }
    }
  }
  report('capturing')
  try {
    // Screen is granted by main via setDisplayMediaRequestHandler.
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
    stream.getTracks().forEach((t) => pc?.addTrack(t, stream))
    tracksReady = true
    report('capture_ok')
  } catch (err) {
    report('capture_failed', err instanceof Error ? err.message : String(err))
    postSignal('bye')
    finish()
    return
  }
  if (pendingOffer) {
    const offer = pendingOffer
    pendingOffer = null
    await applyOffer(offer)
  }
}

const handleEvent = async (evt: {
  type?: string
  data?: unknown
  state?: string
  iceServers?: RTCIceServer[]
}): Promise<void> => {
  if (!evt || !evt.type) return
  if (evt.type === 'session') {
    if (Array.isArray(evt.iceServers) && evt.iceServers.length) iceServers = evt.iceServers
    return
  }
  if (evt.type === 'offer' && evt.data) {
    pendingOffer = evt.data as RTCSessionDescriptionInit
    if (!started) await startCapture()
    else if (tracksReady) await applyOffer(pendingOffer)
  } else if (evt.type === 'ice' && evt.data && pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(evt.data as RTCIceCandidateInit))
    } catch {
      /* ignore */
    }
  } else if (evt.type === 'state' && ['ended', 'declined', 'failed', 'timed_out'].includes(evt.state || '')) {
    finish()
  }
}

const consumeSignaling = async (): Promise<void> => {
  const res = await fetch(streamUrl)
  if (!res.ok || !res.body) {
    finish()
    return
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx: number
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const raw = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 2)
      for (const line of raw.split('\n')) {
        if (line.startsWith('data:')) {
          const json = line.slice(5).trim()
          if (json) {
            try {
              await handleEvent(JSON.parse(json))
            } catch {
              /* skip */
            }
          }
        }
      }
    }
  }
  finish()
}

async function main(): Promise<void> {
  if (!sessionId || !nonce || !backendUrl) return
  if (!consent) {
    await postSignal('consent', { accepted: false })
    finish()
    return
  }
  await postSignal('consent', { accepted: true })
  report('consent_ok')
  // Open the signaling channel first so the host is registered immediately, then capture in
  // parallel. This avoids the previous stall where a slow getDisplayMedia blocked registration.
  consumeSignaling()
  startCapture()
}

main()
