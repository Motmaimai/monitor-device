import { spawn, execFile, type ChildProcessWithoutNullStreams } from 'child_process';
import os from 'os';
import { readConfig, writeConfig } from '../config/agentConfig';
import { apiPost, apiGet } from '../utils/apiHelper';
import { publish } from '../api/events';
import { log, errorMessage } from '../utils/logger';

/**
 * USB Mass Storage control — ENFORCEMENT LAYER (Windows).
 *
 * ⚠️ NOT VERIFIED ON WINDOWS in this repository's build/test environment. The
 * detection (WMI device-change + enumeration) and enforcement (Disable-PnpDevice /
 * Enable-PnpDevice of a specific device instance) are implemented to the design in
 * USB_CONTROL_IMPLEMENTATION_PLAN.md but must be validated on a real Windows host
 * running as SYSTEM/admin before any claim that USB is actually blocked.
 *
 * Scope & safety (deliberate):
 *  - MASS STORAGE ONLY. We only ever act on USB disk instances; keyboards, mice,
 *    webcams, NICs and other classes are never touched.
 *  - OPT-IN: management is off until explicitly enabled with server authorization.
 *    WHEN ENABLED: DEFAULT-DENY, FAIL-CLOSED. A storage device we cannot identify, or that has
 *    no valid policy, stays blocked.
 *  - HONEST STATUS. We report APPLIED only when the enable/disable actually
 *    succeeds; a failure is reported as ENFORCEMENT_FAILED (with the real error),
 *    never silently "applied".
 *  - Per physical device by serial, per computer (the granularity chosen by the
 *    operator). A device without a usable serial → fail-closed (blocked).
 *
 * Known limits (documented, not worked around):
 *  - Reactive: a brief window exists between mount and disable.
 *  - Revoke / disable does NOT force-close file handles already open on a mounted
 *    volume; it prevents future use and disables on next sight.
 *  - Requires admin/SYSTEM; without it, enforcement fails and is reported.
 */

export interface UsbDevice {
  instanceId: string; // the Win32 device instance id used by pnputil
  vendorId: number | null;
  productId: number | null;
  serial: string | null;
  name: string;
  manufacturer?: string;
  pnpClass?: string;
}

export interface UsbPolicy {
  usbId: string;
  allow: boolean;
}

/* ----------------------------- pure logic (unit-tested) ----------------------------- */

/** VID/PID from a USB enumerator id like `USB\VID_0951&PID_1666\...`. */
export function parseVidPid(id: string | undefined): { vid: number | null; pid: number | null } {
  if (!id) return { vid: null, pid: null };
  const m = /VID_([0-9A-Fa-f]{4}).*?PID_([0-9A-Fa-f]{4})/.exec(id);
  if (!m) return { vid: null, pid: null };
  return { vid: parseInt(m[1], 16), pid: parseInt(m[2], 16) };
}

/** Serial = last segment of the instance id, minus the trailing `&0`-style suffix. */
export function parseSerial(instanceId: string | undefined): string | null {
  if (!instanceId) return null;
  const last = instanceId.split('\\').pop() || '';
  const serial = last.split('&')[0].trim();
  // A `&` in the last node means Windows generated the id (device has no real serial).
  if (!serial || last.includes('&')) return null;
  return serial;
}

/** Stable identity used on both sides. Mirrors the backend's fallback scheme. */
export function deriveUsbId(vid: number | null, pid: number | null, serial: string | null): string {
  return `${vid ?? 'UNKNOWN'}_${pid ?? 'UNKNOWN'}_${serial || 'UNKNOWN'}`;
}

export type IdentityConfidence = 'VERIFIED' | 'AMBIGUOUS' | 'UNSUPPORTED';

/**
 * Physical-identity confidence for a storage device:
 *  - VERIFIED:    VID+PID and a genuine (non-Windows-generated) serial → a unique physical unit.
 *  - AMBIGUOUS:   VID+PID but no genuine serial → cannot tell two units of the same model apart;
 *                 every such unit shares one usbId (vid_pid_UNKNOWN), so an approval would be
 *                 model-wide, not per-unit. Policy (strict): never ALLOW at runtime.
 *  - UNSUPPORTED: cannot be identified at all (no VID/PID) or no instance to enforce on.
 * This is the identity confidence classification the security model requires; ambiguous/unsupported
 * devices are default-deny and never inherit another unit's authorization.
 */
export function classifyConfidence(d: UsbDevice): IdentityConfidence {
  if (d.vendorId == null || d.productId == null || !d.instanceId) return 'UNSUPPORTED';
  if (!d.serial) return 'AMBIGUOUS';
  return 'VERIFIED';
}

/** A device is enforceable only if we can identify it AND it is mass storage. */
export function isEnforceableStorage(d: UsbDevice): boolean {
  const cls = (d.pnpClass || '').toLowerCase();
  const isStorage = cls === 'diskdrive' || cls === 'usbstor' || cls === 'wpd';
  return isStorage && !!d.instanceId;
}

/**
 * Default-deny decision. Allow only when an explicit approved policy matches the
 * device's usbId. Everything else (no policy, pending, rejected, revoked) blocks.
 */
export function decide(policies: UsbPolicy[], usbId: string): 'allow' | 'block' {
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

# Decide whether a USB device is MASS STORAGE, catching the forms a top-level Class_08
# check misses: UAS/UASP enclosures ("BOX") and composite devices expose storage on a
# CHILD interface node, and some ship a custom storage service. Checked (cheapest first):
#  - obvious non-storage classes (HID, Net, Image, Audio, Bluetooth, ...) -> never storage,
#    so keyboards/mice/USB-Wifi/webcams are never touched and we skip the deep lookups;
#  - DiskDrive / WPD class -> storage;
#  - the device's own USB compatible id Class_08;
#  - the device's service (USBSTOR / uaspstor / disk / WUDFWpdFs);
#  - any child under USBSTOR\\ or UASPSTOR\\, or a child whose service/class is storage.
function Test-Storage($d) {
  $cls = "$($d.Class)"
  if ($cls -match '^(HIDClass|Keyboard|Mouse|Net|Image|Media|AudioEndpoint|Bluetooth|Monitor|Printer|Camera|Biometric|SmartCardReader|Ports)$') { return $false }
  if ($cls -match '^(DiskDrive|WPD)$') { return $true }
  $iid = $d.InstanceId
  $compat = (Get-PnpDeviceProperty -InstanceId $iid -KeyName 'DEVPKEY_Device_CompatibleIds' -ErrorAction SilentlyContinue).Data
  if ($compat) { foreach ($c in $compat) { if ("$c" -like 'USB\\Class_08*') { return $true } } }
  $svc = "" + (Get-PnpDeviceProperty -InstanceId $iid -KeyName 'DEVPKEY_Device_Service' -ErrorAction SilentlyContinue).Data
  if ($svc -match '^(USBSTOR|uaspstor|disk|WUDFWpdFs)$') { return $true }
  $children = (Get-PnpDeviceProperty -InstanceId $iid -KeyName 'DEVPKEY_Device_Children' -ErrorAction SilentlyContinue).Data
  if ($children) {
    foreach ($cid in $children) {
      if ("$cid" -like 'USBSTOR\\*' -or "$cid" -like 'UASPSTOR\\*') { return $true }
      $csvc = "" + (Get-PnpDeviceProperty -InstanceId $cid -KeyName 'DEVPKEY_Device_Service' -ErrorAction SilentlyContinue).Data
      if ($csvc -match '^(USBSTOR|uaspstor|disk)$') { return $true }
      $cc = Get-PnpDevice -InstanceId $cid -ErrorAction SilentlyContinue
      if ($cc -and ("$($cc.Class)" -match '^(DiskDrive|WPD)$')) { return $true }
    }
  }
  return $false
}

function Emit {
  # Emit every present USB device with an isStorage flag; the service decides which to
  # enforce. Emitting all (not just storage) makes the snapshot log show total vs storage,
  # so a device that is not recognised as storage is visible for diagnosis.
  $out = @()
  $devs = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like 'USB\\VID_*' }
  foreach ($d in $devs) {
    $out += [ordered]@{
      instanceId = $d.InstanceId
      parentId   = $d.InstanceId
      name       = "$($d.FriendlyName)"
      manufacturer = "$($d.Manufacturer)"
      class      = "$($d.Class)"
      isStorage  = [bool](Test-Storage $d)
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

let proc: ChildProcessWithoutNullStreams | null = null;
let stopped = true;
const known = new Set<string>(); // usbIds prompted/checked this connection (dedupe)
const prompted = new Set<string>();
const inFlight = new Set<string>(); // PnP instances currently being processed
const lastDecision = new Map<string, 'allow' | 'block'>(); // successful decision per PnP instance

export interface UnauthorizedUsb {
  usbId: string;
  name: string;
  manufacturer?: string;
  serial?: string;
  computer?: string;
}
// Storage devices that are currently plugged in AND not allowed. The desktop pulls
// this (GET /usb/scan) on a timer and shows the prompt, so a prompt appears even if
// the SSE push does not reach the desktop. Kept in sync with what is actually present.
const currentUnauthorized = new Map<string, UnauthorizedUsb>();

export function listUnauthorized(): UnauthorizedUsb[] {
  return Array.from(currentUnauthorized.values());
}

// The single, authoritative decision per device, fed by BOTH the server usb-check
// (immediate, on first sight) and the policy sync (keeps it fresh for approve/revoke).
// Using one source stops the earlier bug where a fresh "allow" from usb-check was
// overwritten one tick later by a stale cache, re-blocking an approved device.
const serverDecision = new Map<string, 'allow' | 'block'>();

type Handlers = { computerName: string };

// Enable/disable a specific device instance. Uses the Disable-PnpDevice / Enable-PnpDevice
// cmdlet (Windows 8+, well-supported, including UAS/UASP) rather than `pnputil
// /disable-device` (Win10 2004+ only), and captures the real error so a failure says WHY
// (e.g. "Access is denied" when the service is not running elevated/SYSTEM).
function runPnpAction(action: 'Enable' | 'Disable', instanceId: string): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const safe = instanceId.replace(/'/g, "''");
    // Silence the progress stream ("Preparing modules for first use") — otherwise it is
    // serialized as CLIXML into stderr and buries the real error. Catch the terminating
    // error and print a clean one-line message to stdout as `ERR:<message>`.
    const ps =
      `$ProgressPreference='SilentlyContinue'; ` +
      `try { ${action}-PnpDevice -InstanceId '${safe}' -Confirm:$false -ErrorAction Stop; 'OK' } ` +
      `catch { 'ERR:' + $_.Exception.Message; exit 1 }`;
    const encoded = Buffer.from(ps, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 20_000 },
      (err, stdout, stderr) => {
        const out = String(stdout || '').replace(/\u0000/g, '').trim();
        if (!err && /(^|\n)OK\s*$/.test(out) && !out.includes('ERR:')) return resolve({ ok: true });
        const m = out.match(/ERR:(.*)/s);
        const raw = m ? m[1] : out || String(stderr || '') || (err && err.message) || 'unknown error';
        const msg = raw.replace(/\s+/g, ' ').trim().slice(0, 300) || 'enforcement failed';
        resolve({ ok: false, error: msg });
      }
    );
  });
}

/** Resolve numeric VID/PID from the device's USB enumerator id (best effort). */
function identify(raw: {
  instanceId: string;
  parentId?: string;
  name?: string;
  manufacturer?: string;
  class?: string;
  pnpClass?: string;
  isStorage?: boolean;
}): UsbDevice {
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
    // The watcher decides storage (covering UAS/BOX/composite); 'USBSTOR' makes
    // isEnforceableStorage pass. Non-storage keeps its real class and is never enforced.
    pnpClass: raw.isStorage ? 'USBSTOR' : raw.class || raw.pnpClass || '',
  };
}

/** Local policy cache: approved usbIds for this machine, persisted for offline/startup. */
function cachedPolicies(): UsbPolicy[] {
  const cfg = readConfig();
  const list = cfg && Array.isArray((cfg as any).usbPolicies) ? (cfg as any).usbPolicies : [];
  return list.filter((p: any) => p && typeof p.usbId === 'string').map((p: any) => ({ usbId: p.usbId, allow: p.allow === true }));
}

async function reportEnforcement(device: string, usbId: string, state: 'APPLIED' | 'ENFORCEMENT_FAILED', error?: string): Promise<void> {
  try {
    await apiPost(`api-public/usb-while-list/enforcement/${device}`, { usbId, state, error });
  } catch (err) {
    log.warn('usb.enforce_report_failed', { usbId, error: errorMessage(err) });
  }
}

/** Pull the machine's policy set from the server and cache it. Best effort (offline-safe). */
export async function syncUsbPolicies(): Promise<UsbPolicy[]> {
  const cfg = readConfig();
  if (cfg?.usbManagementEnabled !== true) { await releaseManagedUsb(); return []; }
  if (!cfg?.device) return cachedPolicies();
  try {
    const res = await apiGet(`api-public/usb-while-list/policies/${cfg.device}`);
    const list = res?.data?.result?.policies;
    if (res?.data?.success !== true || !Array.isArray(list) ||
        list.some((p: any) => !p || typeof p.usbId !== 'string' || typeof p.allow !== 'boolean')) {
      throw new Error('Invalid USB policy response');
    }
    const policies: UsbPolicy[] = list.map((p: any) => ({ usbId: p.usbId, allow: p.allow === true }));
    writeConfig({ usbPolicies: policies } as any);
    // Authoritative refresh: an approve or revoke on the server lands here within the
    // sync interval and the next snapshot pass re-enforces it (enable / disable).
    serverDecision.clear();
    for (const p of policies) serverDecision.set(p.usbId, p.allow ? 'allow' : 'block');
    return policies;
  } catch (err) {
    // Offline: keep the last authenticated policy (default-deny preserved). Never open up.
    log.warn('usb.policy_sync_failed', { error: errorMessage(err) });
    return cachedPolicies();
  }
}

/**
 * Enforce the decision for one device: disable the instance when blocked, enable
 * when explicitly allowed. Reports the honest outcome. Mass-storage only.
 */
async function enforce(device: string, d: UsbDevice, decision: 'allow' | 'block'): Promise<boolean> {
  if (readConfig()?.usbManagementEnabled !== true) return false;
  if (process.platform !== 'win32') return false;
  if (!isEnforceableStorage(d)) return false; // never touch non-storage classes
  const usbId = deriveUsbId(d.vendorId, d.productId, d.serial);

  const action = decision === 'block' ? 'Disable' : 'Enable';
  const before: string[] = readConfig()?.usbDisabledInstances || [];
  const newOwnership = decision === 'block' && !before.includes(d.instanceId);
  if (newOwnership && !writeConfig({ usbDisabledInstances: [...before, d.instanceId] })) {
    log.error('usb.enforce_failed', { error: 'Cannot persist restoration ownership' });
    return false; // Never disable a device without durable information needed to undo it.
  }
  if (readConfig()?.usbManagementEnabled !== true) return false;
  const res = await runPnpAction(action, d.instanceId);
  if (!res.ok && newOwnership) writeConfig({ usbDisabledInstances: (readConfig()?.usbDisabledInstances || []).filter((id: string) => id !== d.instanceId) });
  if (res.ok) {
    const owned: string[] = readConfig()?.usbDisabledInstances || [];
    const next = decision === 'block' ? [...new Set([...owned, d.instanceId])] : owned.filter(id => id !== d.instanceId);
    writeConfig({ usbDisabledInstances: next });
    if (decision === 'block' && readConfig()?.usbManagementEnabled !== true) await releaseManagedUsb();
  }
  if (res.ok) {
    await reportEnforcement(device, usbId, 'APPLIED');
    log.info('usb.enforced', { usbId, decision });
  } else {
    await reportEnforcement(device, usbId, 'ENFORCEMENT_FAILED', `${action}-PnpDevice: ${res.error}`);
    log.error('usb.enforce_failed', { usbId, decision, error: res.error });
  }
  return res.ok;
}

/** Prompt the user once per connection for a blocked device. */
function promptOnce(usbId: string, d: UsbDevice, handlers: Handlers): void {
  if (prompted.has(usbId)) return;
  prompted.add(usbId);
  publish({
    type: 'usb-unauthorized',
    usbId,
    name: d.name,
    manufacturer: d.manufacturer,
    serial: d.serial || '',
    computer: handlers.computerName,
  });
}

/** Apply a decision only when it differs from what we last enforced (idempotent). */
async function applyDecision(device: string, d: UsbDevice, decision: 'allow' | 'block'): Promise<void> {
  if (lastDecision.get(d.instanceId) === decision) return;
  if (await enforce(device, d, decision)) lastDecision.set(d.instanceId, decision);
  else lastDecision.delete(d.instanceId);
}

/**
 * Process one present device. Re-emits are cheap: the server is queried and the user
 * is prompted only the first time a device is seen this connection; afterwards we just
 * reconcile against the cached policy so an approve/revoke is applied on the next pass
 * without re-checking or re-prompting.
 */
async function handleDevice(device: string, d: UsbDevice, handlers: Handlers): Promise<void> {
  const usbId = deriveUsbId(d.vendorId, d.productId, d.serial);
  if (inFlight.has(d.instanceId)) return;
  inFlight.add(d.instanceId);
  try {
    const firstSight = !known.has(usbId);

    // Without VID/PID or a registered machine, block without registering on the server.
    // Serial-less devices with VID/PID are registered below for visibility, but the
    // strict identity gate keeps them blocked even if an administrator approves them.
    if (d.vendorId == null || d.productId == null || !device) {
      await applyDecision(device, d, 'block');
      markUnauthorized(usbId, d, handlers, true);
      promptOnce(usbId, d, handlers);
      return;
    }

    // STRICT identity rule: only a VERIFIED physical identity (genuine serial) can ever be
    // allowed. An AMBIGUOUS unit (no serial) shares one usbId with every other unit of the same
    // model, so allowing it would be model-wide inheritance — forbidden. It is still registered
    // on the server (so an admin can see it) but stays blocked.
    const confidence = classifyConfidence(d);
    const verifiable = confidence === 'VERIFIED';

    let allowed: boolean;
    if (firstSight) {
      // First sighting: record + check on the server (creates a pending row).
      try {
        const res = await apiPost(`api-public/usb-while-list/usb-check/${device}`, {
          usbId,
          vendorId: d.vendorId,
          productId: d.productId,
          serialNumber: d.serial,
          identityConfidence: confidence,
          name: d.name,
          manufacturerName: d.manufacturer,
        });
        allowed = res?.data?.allowed === true;
      } catch (err) {
        // Backend unreachable → fall back to the last authoritative decision, default-deny.
        allowed = (serverDecision.get(usbId) ?? (decide(cachedPolicies(), usbId))) === 'allow';
        log.warn('usb.check_offline', { usbId, allowed, error: errorMessage(err) });
      }
      // Record the decision as authoritative so later passes don't flip it with stale data.
      serverDecision.set(usbId, allowed ? 'allow' : 'block');
      known.add(usbId);
    } else {
      // Subsequent passes: reconcile against the single authoritative decision (no flap).
      allowed = (serverDecision.get(usbId) ?? (decide(cachedPolicies(), usbId))) === 'allow';
    }

    // Final gate: a non-verified device can never be allowed, whatever the server said.
    if (!verifiable) {
      if (allowed) log.warn('usb.ambiguous_block', { usbId, confidence });
      allowed = false;
    }

    await applyDecision(device, d, allowed ? 'allow' : 'block');
    markUnauthorized(usbId, d, handlers, !allowed);
    if (!allowed) promptOnce(usbId, d, handlers);
  } finally {
    inFlight.delete(d.instanceId);
  }
}

/** Keep the pull cache in sync with the current block/allow state of a present device. */
function markUnauthorized(usbId: string, d: UsbDevice, handlers: Handlers, unauthorized: boolean): void {
  if (unauthorized) {
    currentUnauthorized.set(usbId, {
      usbId,
      name: d.name,
      manufacturer: d.manufacturer,
      serial: d.serial || '',
      computer: handlers.computerName,
    });
  } else {
    currentUnauthorized.delete(usbId);
  }
}

function onSnapshot(json: string, device: string, handlers: Handlers): void {
  if (readConfig()?.usbManagementEnabled !== true) return;
  let parsed: { devices?: any };
  try {
    parsed = JSON.parse(json);
  } catch {
    return;
  }
  const raws = Array.isArray(parsed.devices) ? parsed.devices : parsed.devices ? [parsed.devices] : [];

  const present = new Set<string>();
  const presentInstances = new Set<string>();
  const devices: UsbDevice[] = [];
  for (const raw of raws) {
    if (!raw?.instanceId) continue;
    const d = identify(raw);
    if (!isEnforceableStorage(d)) continue;
    present.add(deriveUsbId(d.vendorId, d.productId, d.serial));
    presentInstances.add(d.instanceId);
    devices.push(d);
  }

  // Visibility for diagnosing "no prompt": shows whether the WMI enumeration actually
  // returns USB storage devices on this machine.
  log.info('usb.snapshot', { rawCount: raws.length, storageCount: devices.length, registered: !!device });

  // A device that is gone (unplugged) is forgotten, so re-plugging it is a fresh
  // connection that prompts again and is re-evaluated from scratch.
  for (const usbId of Array.from(known)) {
    if (!present.has(usbId)) {
      known.delete(usbId);
    }
  }
  for (const usbId of Array.from(prompted)) {
    if (!present.has(usbId)) prompted.delete(usbId);
  }
  for (const instanceId of Array.from(lastDecision.keys())) {
    if (!presentInstances.has(instanceId)) lastDecision.delete(instanceId);
  }
  for (const usbId of Array.from(currentUnauthorized.keys())) {
    if (!present.has(usbId)) currentUnauthorized.delete(usbId);
  }

  for (const d of devices) void handleDevice(device, d, handlers);
}

export function startUsbService(): void {
  if (readConfig()?.usbManagementEnabled !== true) return;
  if (process.platform !== 'win32' || proc) return;
  const cfg = readConfig();
  if (!cfg?.device) {
    // Not registered yet: nothing to scope policies to. The heartbeat will register; the
    // service re-inits afterwards. Default-deny still holds (no device is ever auto-allowed).
    log.info('usb.start_deferred', { reason: 'device not registered' });
  }
  stopped = false;
  const handlers: Handlers = { computerName: os.hostname() };

  // Seed the authoritative decisions from the persisted cache (so a restart keeps enforcing
  // the last known approvals/denials offline), then refresh from the server.
  for (const p of cachedPolicies()) serverDecision.set(p.usbId, p.allow ? 'allow' : 'block');
  void syncUsbPolicies();

  try {
    const encoded = Buffer.from(PS_WATCH, 'utf16le').toString('base64');
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
    let buffer = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      let idx = buffer.indexOf('__USB_END__');
      while (idx !== -1) {
        const block = buffer.slice(0, idx).trim();
        // Read the device id fresh each pass so detection starts working as soon as the
        // machine registers, without needing a service restart. An empty device id still
        // blocks + prompts (fail-closed); it just cannot talk to the server yet.
        if (block) onSnapshot(block, readConfig()?.device || '', handlers);
        buffer = buffer.slice(idx + '__USB_END__'.length);
        idx = buffer.indexOf('__USB_END__');
      }
      if (buffer.length > 262144) buffer = buffer.slice(-8192);
    });
    proc.on('error', (err) => log.error('usb.watch_error', { error: errorMessage(err) }));
    proc.on('exit', () => {
      proc = null;
      // Restart the watcher unless we are shutting down (service stop handles that path).
      if (!stopped) setTimeout(() => startUsbService(), 5000).unref();
    });
    log.info('usb.service_started', { device: cfg?.device || null });
  } catch (err) {
    log.error('usb.start_failed', { error: errorMessage(err) });
  }
}

/** Restore only instances this agent recorded disabling; never enable arbitrary USB devices. */
export async function releaseManagedUsb(): Promise<void> {
  const owned: string[] = readConfig()?.usbDisabledInstances || [];
  for (const instanceId of owned) {
    const result = await runPnpAction('Enable', instanceId);
    if (result.ok) writeConfig({ usbDisabledInstances: (readConfig()?.usbDisabledInstances || []).filter((id: string) => id !== instanceId) });
    else log.warn('usb.restore_failed', { instanceId, error: result.error });
  }
}

let modeChange = Promise.resolve();
export function setUsbManagement(enabled: boolean): Promise<void> {
  const next = modeChange.then(async () => {
    if (enabled && !readConfig()?.device) throw new Error('Đăng ký thiết bị trước khi bật quản lý USB');
    if (!writeConfig({ usbManagementEnabled: enabled })) throw new Error('Cannot save USB management configuration');
    if (enabled) startUsbService();
    else { stopUsbService(); await releaseManagedUsb(); }
  });
  modeChange = next.catch(() => {});
  return next;
}

export function stopUsbService(): void {
  stopped = true;
  try {
    proc?.kill();
  } catch {
    /* ignore */
  }
  proc = null;
  known.clear();
  prompted.clear();
  inFlight.clear();
  lastDecision.clear();
  currentUnauthorized.clear();
  serverDecision.clear();
}

/**
 * Called by the desktop (via the local API) when the user presses "send request".
 * Forwards the request to the backend scoped to this machine. Never grants access.
 */
export async function submitUsbRequest(usbId: string, requestedBy?: string): Promise<{ ok: boolean; message: string; status?: string }> {
  const cfg = readConfig();
  if (!cfg?.device) return { ok: false, message: 'This machine is not registered yet' };
  try {
    const res = await apiPost(`api-public/usb-while-list/request/${cfg.device}`, { usbId, requestedBy });
    return { ok: !!res?.data?.success, message: res?.data?.message || '', status: res?.data?.result?.status };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}
