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
exports.listUnauthorized = listUnauthorized;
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
// Event-driven: subscribe to Win32_DeviceChangeEvent (async WMI notification) and
// re-emit the current USB storage set on each change. A 10 s Wait-Event timeout also
// re-emits as a safety-net reconcile, so a missed event or a policy change is still
// picked up without a tight loop. The subscription has NO -Action, otherwise the
// action would consume the events and Wait-Event would never see them (the bug that
// stopped hot-plug detection).
const PS_WATCH = `
$ErrorActionPreference='SilentlyContinue'
function Emit {
  # Detect USB MASS STORAGE at the USB DEVICE layer, not the disk layer: a device whose
  # USB compatible id is Class_08 (mass storage). This is visible even when storage is
  # blocked and the device never becomes a mounted disk (which is exactly the case here —
  # a Win32_DiskDrive query returns nothing for a blocked device). Storage class only, so
  # keyboards/mice (HID, Class_03), webcams, NICs, hubs etc. are never matched.
  $out = @()
  $devs = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like 'USB\\VID_*' }
  foreach ($d in $devs) {
    $compat = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_CompatibleIds' -ErrorAction SilentlyContinue).Data
    $isStorage = $false
    if ($compat) { foreach ($c in $compat) { if ("$c" -like 'USB\\Class_08*') { $isStorage = $true } } }
    if (-not $isStorage) { continue }
    $out += [ordered]@{
      instanceId = $d.InstanceId
      parentId   = $d.InstanceId
      name       = "$($d.FriendlyName)"
      manufacturer = "$($d.Manufacturer)"
      pnpClass   = 'USBSTOR'
    }
  }
  (@{ devices = @($out) } | ConvertTo-Json -Compress -Depth 5)
  '__USB_END__'
}
Register-CimIndicationEvent -Query "SELECT * FROM Win32_DeviceChangeEvent" -SourceIdentifier UsbChange | Out-Null
Emit
while ($true) {
  $e = Wait-Event -SourceIdentifier UsbChange -Timeout 10
  if ($e) { Remove-Event -SourceIdentifier UsbChange -ErrorAction SilentlyContinue }
  Emit
}
`;
let proc = null;
let stopped = true;
const known = new Set(); // usbIds prompted/checked this connection (dedupe)
const inFlight = new Set(); // usbIds currently being processed (single-flight)
const lastDecision = new Map(); // last decision we actually enforced
// Storage devices that are currently plugged in AND not allowed. The desktop pulls
// this (GET /usb/scan) on a timer and shows the prompt, so a prompt appears even if
// the SSE push does not reach the desktop. Kept in sync with what is actually present.
const currentUnauthorized = new Map();
function listUnauthorized() {
    return Array.from(currentUnauthorized.values());
}
// The single, authoritative decision per device, fed by BOTH the server usb-check
// (immediate, on first sight) and the policy sync (keeps it fresh for approve/revoke).
// Using one source stops the earlier bug where a fresh "allow" from usb-check was
// overwritten one tick later by a stale cache, re-blocking an approved device.
const serverDecision = new Map();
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
        // Authoritative refresh: an approve or revoke on the server lands here within the
        // sync interval and the next snapshot pass re-enforces it (enable / disable).
        for (const p of policies)
            serverDecision.set(p.usbId, p.allow ? 'allow' : 'block');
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
/** Prompt the user once per connection for a blocked device. */
function promptOnce(usbId, d, handlers) {
    if (known.has(usbId))
        return;
    known.add(usbId);
    (0, events_1.publish)({
        type: 'usb-unauthorized',
        usbId,
        name: d.name,
        manufacturer: d.manufacturer,
        serial: d.serial || '',
        computer: handlers.computerName,
    });
}
/** Apply a decision only when it differs from what we last enforced (idempotent). */
async function applyDecision(device, d, usbId, decision) {
    if (lastDecision.get(usbId) === decision)
        return;
    await enforce(device, d, decision);
    lastDecision.set(usbId, decision);
}
/**
 * Process one present device. Re-emits are cheap: the server is queried and the user
 * is prompted only the first time a device is seen this connection; afterwards we just
 * reconcile against the cached policy so an approve/revoke is applied on the next pass
 * without re-checking or re-prompting.
 */
async function handleDevice(device, d, handlers) {
    const usbId = deriveUsbId(d.vendorId, d.productId, d.serial);
    if (inFlight.has(usbId))
        return;
    inFlight.add(usbId);
    try {
        const firstSight = !known.has(usbId);
        // Fail-closed: a storage device we cannot identify by serial (or VID/PID), or when
        // this machine is not registered yet, stays blocked and is not sent to the server.
        if (!d.serial || d.vendorId == null || d.productId == null || !device) {
            await applyDecision(device, d, usbId, 'block');
            markUnauthorized(usbId, d, handlers, true);
            promptOnce(usbId, d, handlers);
            return;
        }
        let allowed;
        if (firstSight) {
            // First sighting: record + check on the server (creates a pending row).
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
                // Backend unreachable → fall back to the last authoritative decision, default-deny.
                allowed = (serverDecision.get(usbId) ?? (decide(cachedPolicies(), usbId))) === 'allow';
                logger_1.log.warn('usb.check_offline', { usbId, allowed, error: (0, logger_1.errorMessage)(err) });
            }
            // Record the decision as authoritative so later passes don't flip it with stale data.
            serverDecision.set(usbId, allowed ? 'allow' : 'block');
            known.add(usbId);
        }
        else {
            // Subsequent passes: reconcile against the single authoritative decision (no flap).
            allowed = (serverDecision.get(usbId) ?? (decide(cachedPolicies(), usbId))) === 'allow';
        }
        await applyDecision(device, d, usbId, allowed ? 'allow' : 'block');
        markUnauthorized(usbId, d, handlers, !allowed);
        if (!allowed)
            promptOnce(usbId, d, handlers);
    }
    finally {
        inFlight.delete(usbId);
    }
}
/** Keep the pull cache in sync with the current block/allow state of a present device. */
function markUnauthorized(usbId, d, handlers, unauthorized) {
    if (unauthorized) {
        currentUnauthorized.set(usbId, {
            usbId,
            name: d.name,
            manufacturer: d.manufacturer,
            serial: d.serial || '',
            computer: handlers.computerName,
        });
    }
    else {
        currentUnauthorized.delete(usbId);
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
    const raws = Array.isArray(parsed.devices) ? parsed.devices : parsed.devices ? [parsed.devices] : [];
    const present = new Set();
    const devices = [];
    for (const raw of raws) {
        if (!raw?.instanceId)
            continue;
        const d = identify(raw);
        if (!isEnforceableStorage(d))
            continue;
        present.add(deriveUsbId(d.vendorId, d.productId, d.serial));
        devices.push(d);
    }
    // Visibility for diagnosing "no prompt": shows whether the WMI enumeration actually
    // returns USB storage devices on this machine.
    logger_1.log.info('usb.snapshot', { rawCount: raws.length, storageCount: devices.length, registered: !!device });
    // A device that is gone (unplugged) is forgotten, so re-plugging it is a fresh
    // connection that prompts again and is re-evaluated from scratch.
    for (const usbId of Array.from(known)) {
        if (!present.has(usbId)) {
            known.delete(usbId);
            lastDecision.delete(usbId);
        }
    }
    for (const usbId of Array.from(currentUnauthorized.keys())) {
        if (!present.has(usbId))
            currentUnauthorized.delete(usbId);
    }
    for (const d of devices)
        void handleDevice(device, d, handlers);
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
    const handlers = { computerName: os_1.default.hostname() };
    // Seed the authoritative decisions from the persisted cache (so a restart keeps enforcing
    // the last known approvals/denials offline), then refresh from the server.
    for (const p of cachedPolicies())
        serverDecision.set(p.usbId, p.allow ? 'allow' : 'block');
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
                // Read the device id fresh each pass so detection starts working as soon as the
                // machine registers, without needing a service restart. An empty device id still
                // blocks + prompts (fail-closed); it just cannot talk to the server yet.
                if (block)
                    onSnapshot(block, (0, agentConfig_1.readConfig)()?.device || '', handlers);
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
        logger_1.log.info('usb.service_started', { device: cfg?.device || null });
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
    lastDecision.clear();
    currentUnauthorized.clear();
    serverDecision.clear();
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
