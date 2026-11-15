import { Request, Response } from 'express';
import { log } from '../utils/logger';

/**
 * Service → desktop events over Server-Sent Events (GET /events, loopback only).
 *
 * The service runs in session 0 and cannot show notifications or lock a user's workstation;
 * the desktop app (one per logged-in session) subscribes here and performs those actions in its
 * own session. Each event: `event: <type>` + `data: <json>`; `id` increases per event.
 */
export type AgentEvent =
  | { type: 'notification'; title: string; message: string }
  | { type: 'lock-screen' }
  | { type: 'status'; reason: string }
  | {
      type: 'usb-unauthorized';
      usbId: string;
      name: string;
      manufacturer?: string;
      serial?: string;
      computer?: string;
    }
  // Remote desktop is hosted by the desktop app (user session), never the service.
  // The service only relays these start/stop signals; the desktop connects to the
  // backend signaling channel using sessionId + nonce.
  | {
      type: 'remote-start';
      sessionId: string;
      mode: 'view' | 'control';
      nonce: string;
      backendUrl: string;
      deviceId: string;
    }
  | { type: 'remote-stop'; sessionId: string };

const HEARTBEAT_MS = 25_000;
const MAX_SUBSCRIBERS = 16;

const subscribers = new Set<Response>();
let nextId = 1;

export const subscriberCount = (): number => subscribers.size;

export function subscribe(req: Request, res: Response): void {
  if (subscribers.size >= MAX_SUBSCRIBERS) {
    res.status(503).json({ success: false, result: null, message: 'Too many event subscribers' });
    return;
  }

  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();
  res.write(`retry: 5000\n\n`);
  subscribers.add(res);
  log.info('events.subscribed', { subscribers: subscribers.size });

  const keepAlive = setInterval(() => res.write(`: keep-alive\n\n`), HEARTBEAT_MS);
  req.on('close', () => {
    clearInterval(keepAlive);
    subscribers.delete(res);
    log.info('events.unsubscribed', { subscribers: subscribers.size });
  });
}

/** Sends to every connected desktop; returns how many received it. */
export function publish(event: AgentEvent): number {
  const id = nextId++;
  const payload = `id: ${id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  let delivered = 0;
  for (const res of subscribers) {
    try {
      res.write(payload);
      delivered++;
    } catch {
      subscribers.delete(res);
    }
  }
  log.info('events.published', { type: event.type, id, delivered });
  return delivered;
}
