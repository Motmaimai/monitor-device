"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseVidPid = parseVidPid;
exports.parseSerial = parseSerial;
exports.deriveUsbId = deriveUsbId;
exports.isEnforceableStorage = isEnforceableStorage;
exports.decide = decide;
exports.syncUsbPolicies = syncUsbPolicies;
exports.startUsbService = startUsbService;
exports.stopUsbService = stopUsbService;
exports.submitUsbRequest = submitUsbRequest;
const child_process_1 = require("child_process");
const os_1 = __importDefault(require("os"));
const agentConfig_1 = require("../config/agentConfig");
const apiHelper_1 = require("../utils/apiHelper");
const events_1 = require("../api/events");
const logger_1 = require("../utils/logger");
/* ----------------------------- pure logic (unit-tested) ----------------------------- */
/** VID/PID from a USB enumerator id like `USB\VID_0951&PID_1666\...`. */
function parseVidPid(id) {
    if (!id)
        return { vid: null, pid: null };
    const m = /VID_([0-9A-Fa-f]{4}).*?PID_([0-9A-Fa-f]{4})/.exec(id);
    if (!m)
        return { vid: null, pid: null };
    return { vid: parseInt(m[1], 16), pid: parseInt(m[2], 16) };
}
/** Serial = last segment of the instance id, minus the trailing `&0`-style suffix. */
function parseSerial(instanceId) {
    if (!instanceId)
        return null;
    const last = instanceId.split('\\').pop() || '';
    const serial = last.split('&')[0].trim();
    // A `&` in the last node means Windows generated the id (device has no real serial).
    if (!serial || last.includes('&'))
        return null;
    return serial;
}
/** Stable identity used on both sides. Mirrors the backend's fallback scheme. */
function deriveUsbId(vid, pid, serial) {
    return `${vid ?? 'UNKNOWN'}_${pid ?? 'UNKNOWN'}_${serial || 'UNKNOWN'}`;
}
/** A device is enforceable only if we can identify it AND it is mass storage. */
function isEnforceableStorage(d) {
    const cls = (d.pnpClass || '').toLowerCase();
    const isStorage = cls === 'diskdrive' || cls === 'usbstor' || cls === 'wpd';
    return isStorage && !!d.instanceId;
}
/**
 * Default-deny decision. Allow only when an explicit approved policy matches the
 * device's usbId. Everything else (no policy, pending, rejected, revoked) blocks.
 */
function decide(policies, usbId) {
    const p = policies.find((x) => x.usbId === usbId);
    return p && p.allow ? 'allow' : 'block';
}
/* ----------------------------- Windows I/O (UNVERIFIED) ----------------------------- */
// Event-driven: subscribe to Win32_DeviceChangeEvent (async WMI notification, not a
// tight poll) and, on each change, emit the current set of USB storage instances.
const PS_WATCH = `
$ErrorActionPreference='SilentlyContinue'
function Emit {
  $disks = Get-CimInstance Win32_DiskDrive | Where-Object { $_.InterfaceType -eq 'USB' }
  $out = @()
  foreach ($d in $disks) {
    $pnp = Get-PnpDevice -InstanceId $d.PNPDeviceID -ErrorAction SilentlyContinue
    $parent = (Get-PnpDeviceProperty -InstanceId $d.PNPDeviceID -KeyName 'DEVPKEY_Device_Parent' -ErrorAction SilentlyContinue).Data
    $out += [ordered]@{
      instanceId = $d.PNPDeviceID
      parentId   = "$parent"
      name       = "$($d.Model)"
      manufacturer = "$($d.Manufacturer)"
      pnpClass   = "$($pnp.Class)"
    }
  }
  (@{ devices = $out } | ConvertTo-Json -Compress -Depth 5)
  '__USB_END__'
}
Emit
Register-CimIndicationEvent -Query "SELECT * FROM Win32_DeviceChangeEvent" -Action { } | Out-Null
while ($true) {
  Wait-Event -Timeout 3600 | Out-Null
  Get-Event | Remove-Event -ErrorAction SilentlyContinue
  Emit
}
`;
let proc = null;
let stopped = true;
const known = new Set(); // usbIds seen this run (dedupe notifications/jobs)
const inFlight = new Set(); // usbIds currently being processed (single-flight)
function runPnputil(args) {
    return new Promise((resolve) => {
        (0, child_process_1.execFile)('pnputil.exe', args, { windowsHide: true, timeout: 20_000 }, (err) => resolve(!err));
    });
}
/** Resolve numeric VID/PID from the parent USB enumerator id (best effort). */
function identify(raw) {
    const fromParent = parseVidPid(raw.parentId);
    const fromSelf = parseVidPid(raw.instanceId);
    const vid = fromParent.vid ?? fromSelf.vid;
    const pid = fromParent.pid ?? fromSelf.pid;
    return {
        instanceId: raw.instanceId,
        vendorId: vid,
        productId: pid,
        serial: parseSerial(raw.parentId) ?? parseSerial(raw.instanceId),
        name: raw.name || `USB Storage`,
        manufacturer: raw.manufacturer,
        pnpClass: raw.pnpClass,
    };
}
/** Local policy cache: approved usbIds for this machine, persisted for offline/startup. */
function cachedPolicies() {
    const cfg = (0, agentConfig_1.readConfig)();
    const list = cfg && Array.isArray(cfg.usbPolicies) ? cfg.usbPolicies : [];
    return list.filter((p) => p && typeof p.usbId === 'string').map((p) => ({ usbId: p.usbId, allow: !!p.allow }));
}
async function reportEnforcement(device, usbId, state, error) {
    try {
        await (0, apiHelper_1.apiPost)(`api-public/usb-while-list/enforcement/${device}`, { usbId, state, error });
    }
    catch (err) {
        logger_1.log.warn('usb.enforce_report_failed', { usbId, error: (0, logger_1.errorMessage)(err) });
    }
}
/** Pull the machine's policy set from the server and cache it. Best effort (offline-safe). */
async function syncUsbPolicies() {
    const cfg = (0, agentConfig_1.readConfig)();
    if (!cfg?.device)
        return cachedPolicies();
    try {
        const res = await (0, apiHelper_1.apiGet)(`api-public/usb-while-list/policies/${cfg.device}`);
        const list = Array.isArray(res?.data?.result?.policies) ? res.data.result.policies : [];
        const policies = list.map((p) => ({ usbId: p.usbId, allow: !!p.allow }));
        (0, agentConfig_1.writeConfig)({ usbPolicies: policies });
        return policies;
    }
    catch (err) {
        // Offline: keep the last authenticated policy (default-deny preserved). Never open up.
        logger_1.log.warn('usb.policy_sync_failed', { error: (0, logger_1.errorMessage)(err) });
        return cachedPolicies();
    }
}
/**
 * Enforce the decision for one device: disable the instance when blocked, enable
 * when explicitly allowed. Reports the honest outcome. Mass-storage only.
 */
async function enforce(device, d, decision) {
    if (process.platform !== 'win32')
        return;
    if (!isEnforceableStorage(d))
        return; // never touch non-storage classes
    const usbId = deriveUsbId(d.vendorId, d.productId, d.serial);
    const args = decision === 'block'
        ? ['/disable-device', d.instanceId]
        : ['/enable-device', d.instanceId];
    const okRun = await runPnputil(args);
    if (okRun) {
        await reportEnforcement(device, usbId, 'APPLIED');
        logger_1.log.info('usb.enforced', { usbId, decision });
    }
    else {
        await reportEnforcement(device, usbId, 'ENFORCEMENT_FAILED', `pnputil ${args[0]} failed (admin rights / unsupported?)`);
        logger_1.log.error('usb.enforce_failed', { usbId, decision });
    }
}
/** The full pipeline for a freshly-seen device. */
async function handleDevice(device, d, handlers) {
    const usbId = deriveUsbId(d.vendorId, d.productId, d.serial);
    if (inFlight.has(usbId))
        return;
    inFlight.add(usbId);
    try {
        // Fail-closed: a storage device we cannot identify by serial stays blocked and is
        // NOT registered with bogus identity on the server.
        if (!d.serial || d.vendorId == null || d.productId == null) {
            await enforce(device, d, 'block');
            if (!known.has(usbId)) {
                known.add(usbId);
                (0, events_1.publish)({ type: 'usb-unauthorized', usbId, name: d.name, manufacturer: d.manufacturer, serial: d.serial || '', computer: handlers.computerName });
            }
            return;
        }
        // Record + check on the server (creates a pending row on first sight).
        let allowed = false;
        try {
            const res = await (0, apiHelper_1.apiPost)(`api-public/usb-while-list/usb-check/${device}`, {
                usbId,
                vendorId: d.vendorId,
                productId: d.productId,
                serialNumber: d.serial,
                name: d.name,
                manufacturerName: d.manufacturer,
            });
            allowed = res?.data?.allowed === true;
        }
        catch (err) {
            // Backend unreachable → fall back to the cached policy, default-deny. Never auto-allow.
            allowed = decide(cachedPolicies(), usbId) === 'allow';
            logger_1.log.warn('usb.check_offline', { usbId, allowed, error: (0, logger_1.errorMessage)(err) });
        }
        await enforce(device, d, allowed ? 'allow' : 'block');
        if (!allowed && !known.has(usbId)) {
            known.add(usbId);
            (0, events_1.publish)({ type: 'usb-unauthorized', usbId, name: d.name, manufacturer: d.manufacturer, serial: d.serial, computer: handlers.computerName });
        }
    }
    finally {
        inFlight.delete(usbId);
    }
}
function onSnapshot(json, device, handlers) {
    let parsed;
    try {
        parsed = JSON.parse(json);
    }
    catch {
        return;
    }
    const devices = Array.isArray(parsed.devices) ? parsed.devices : parsed.devices ? [parsed.devices] : [];
    for (const raw of devices) {
        if (!raw?.instanceId)
            continue;
        const d = identify(raw);
        if (!isEnforceableStorage(d))
            continue;
        void handleDevice(device, d, handlers);
    }
}
function startUsbService() {
    if (process.platform !== 'win32' || proc)
        return;
    const cfg = (0, agentConfig_1.readConfig)();
    if (!cfg?.device) {
        // Not registered yet: nothing to scope policies to. The heartbeat will register; the
        // service re-inits afterwards. Default-deny still holds (no device is ever auto-allowed).
        logger_1.log.info('usb.start_deferred', { reason: 'device not registered' });
    }
    stopped = false;
    const device = cfg?.device || '';
    const handlers = { computerName: os_1.default.hostname() };
    // Prime the policy cache so enforcement has something to reconcile against offline.
    void syncUsbPolicies();
    try {
        const encoded = Buffer.from(PS_WATCH, 'utf16le').toString('base64');
        proc = (0, child_process_1.spawn)('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
        let buffer = '';
        proc.stdout.on('data', (chunk) => {
            buffer += chunk.toString();
            let idx = buffer.indexOf('__USB_END__');
            while (idx !== -1) {
                const block = buffer.slice(0, idx).trim();
                if (block && device)
                    onSnapshot(block, device, handlers);
                buffer = buffer.slice(idx + '__USB_END__'.length);
                idx = buffer.indexOf('__USB_END__');
            }
            if (buffer.length > 262144)
                buffer = buffer.slice(-8192);
        });
        proc.on('error', (err) => logger_1.log.error('usb.watch_error', { error: (0, logger_1.errorMessage)(err) }));
        proc.on('exit', () => {
            proc = null;
            // Restart the watcher unless we are shutting down (service stop handles that path).
            if (!stopped)
                setTimeout(() => startUsbService(), 5000).unref();
        });
        logger_1.log.info('usb.service_started', { device: device || null });
    }
    catch (err) {
        logger_1.log.error('usb.start_failed', { error: (0, logger_1.errorMessage)(err) });
    }
}
function stopUsbService() {
    stopped = true;
    try {
        proc?.kill();
    }
    catch {
        /* ignore */
    }
    proc = null;
    known.clear();
    inFlight.clear();
}
/**
 * Called by the desktop (via the local API) when the user presses "send request".
 * Forwards the request to the backend scoped to this machine. Never grants access.
 */
async function submitUsbRequest(usbId, requestedBy) {
    const cfg = (0, agentConfig_1.readConfig)();
    if (!cfg?.device)
        return { ok: false, message: 'This machine is not registered yet' };
    try {
        const res = await (0, apiHelper_1.apiPost)(`api-public/usb-while-list/request/${cfg.device}`, { usbId, requestedBy });
        return { ok: !!res?.data?.success, message: res?.data?.message || '', status: res?.data?.result?.status };
    }
    catch (err) {
        return { ok: false, message: (0, logger_1.errorMessage)(err) };
    }
}
