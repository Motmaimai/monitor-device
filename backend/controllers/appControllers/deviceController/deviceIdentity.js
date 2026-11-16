/**
 * Canonical device identity helpers — the single place that decides how a registration payload
 * maps to an existing Device, and how trustworthy that identity is.
 *
 * Background (root cause of duplicate devices): registration used
 *   { $or: [ { 'uuid.os': osId }, { 'uuid.hardware': hardwareId } ] }  + upsert
 * as the ONLY dedup. When the SMBIOS/OS UUID is missing or a well-known placeholder (VMs, boards
 * that ship "Default string" / all-zero UUIDs, un-sysprepped clones), those ids are empty or
 * identical, so the match either misses (→ a NEW doc every enrollment = duplicates) or hits an
 * arbitrary placeholder device (→ two different machines merged = identity collision). These
 * helpers reject placeholder ids, build the dedup query only from trustworthy evidence, and report
 * an identity confidence so ambiguous enrollments can be flagged instead of silently duplicated.
 */

// Well-known junk / placeholder identifiers that are NOT unique to a physical machine.
const PLACEHOLDER_IDS = new Set(
  [
    '',
    '0',
    'none',
    'null',
    'nil',
    'na',
    'n/a',
    'unknown',
    'default string',
    'to be filled by o.e.m.',
    'to be filled by o.e.m',
    'system serial number',
    'system uuid',
    'not specified',
    'not available',
    'not applicable',
    'oem',
    'invalid',
    '00000000-0000-0000-0000-000000000000',
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    '03000200-0400-0500-0006-000700080009', // common VMware/MSI placeholder UUID
  ].map((s) => s.toLowerCase())
);

const normalizeId = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** A usable, machine-unique identifier (not empty, long enough, not a known placeholder). */
function isValidId(v) {
  const s = normalizeId(v).toLowerCase();
  if (!s || s.length < 4) return false;
  if (PLACEHOLDER_IDS.has(s)) return false;
  if (/^0+$/.test(s.replace(/-/g, ''))) return false; // all zeros
  if (/^f+$/.test(s.replace(/-/g, ''))) return false; // all Fs
  return true;
}

/**
 * Classify the identity evidence in a registration body.
 * Returns { osId, hardwareId, serial, mac, hostname, confidence }.
 *  - VERIFIED:  at least one trustworthy hardware/OS id (uuid.hardware / uuid.os / osInfo.serial).
 *  - AMBIGUOUS: no trustworthy hardware id — dedup by such evidence is unsafe.
 */
function classifyIdentity(body = {}) {
  const osId = isValidId(body?.uuid?.os) ? normalizeId(body.uuid.os) : null;
  const hardwareId = isValidId(body?.uuid?.hardware) ? normalizeId(body.uuid.hardware) : null;
  const serial = isValidId(body?.osInfo?.serial) ? normalizeId(body.osInfo.serial) : null;
  const network = Array.isArray(body?.networkInterfaces)
    ? body.networkInterfaces.find((n) => n && n.default)
    : null;
  const mac = network?.mac || null;
  const hostname = body?.osInfo?.hostname || null;
  const confidence = osId || hardwareId || serial ? 'VERIFIED' : 'AMBIGUOUS';
  return { osId, hardwareId, serial, mac, hostname, confidence };
}

/**
 * Build the dedup filter for a registration.
 *  - If the agent sent a known device _id → use it (authoritative).
 *  - Else build an $or over the TRUSTWORTHY ids only.
 *  - If there is no trustworthy identity at all → return null: the caller must NOT upsert by a
 *    wildcard (which would merge unrelated placeholder machines); it should create a fresh,
 *    review-flagged record instead.
 * `deviceIdExists` tells us whether the sent _id resolves to a live device.
 */
function buildDeviceQuery({ deviceId, deviceIdExists, identity }) {
  if (deviceId && deviceIdExists) {
    return { query: { _id: deviceId, removed: false }, byId: true };
  }
  const or = [];
  if (identity.hardwareId) or.push({ 'uuid.hardware': identity.hardwareId });
  if (identity.osId) or.push({ 'uuid.os': identity.osId });
  if (or.length > 0) return { query: { removed: false, $or: or }, byId: false };
  if (identity.serial) return { query: { removed: false, 'osInfo.serial': identity.serial }, byId: false };
  return { query: null, byId: false };
}

module.exports = { isValidId, normalizeId, classifyIdentity, buildDeviceQuery, PLACEHOLDER_IDS };
