"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.subscriberCount = void 0;
exports.subscribe = subscribe;
exports.publish = publish;
const logger_1 = require("../utils/logger");
const HEARTBEAT_MS = 25_000;
const MAX_SUBSCRIBERS = 16;
const subscribers = new Set();
let nextId = 1;
const subscriberCount = () => subscribers.size;
exports.subscriberCount = subscriberCount;
function subscribe(req, res) {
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
    logger_1.log.info('events.subscribed', { subscribers: subscribers.size });
    const keepAlive = setInterval(() => res.write(`: keep-alive\n\n`), HEARTBEAT_MS);
    req.on('close', () => {
        clearInterval(keepAlive);
        subscribers.delete(res);
        logger_1.log.info('events.unsubscribed', { subscribers: subscribers.size });
    });
}
/** Sends to every connected desktop; returns how many received it. */
function publish(event) {
    const id = nextId++;
    const payload = `id: ${id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    let delivered = 0;
    for (const res of subscribers) {
        try {
            res.write(payload);
            delivered++;
        }
        catch {
            subscribers.delete(res);
        }
    }
    logger_1.log.info('events.published', { type: event.type, id, delivered });
    return delivered;
}
