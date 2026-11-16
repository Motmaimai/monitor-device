/**
 * READ-ONLY duplicate / identity-collision audit for the Device collection (Phase 4).
 *
 * Groups devices by their strongest canonical identity and classifies each group. Writes NOTHING.
 *
 *   node scripts/audit-duplicate-devices.js            # summary
 *   node scripts/audit-duplicate-devices.js --verbose  # per-group document ids + evidence
 *   node scripts/audit-duplicate-devices.js --json      # machine-readable groups
 *
 * Classes:
 *   CONFIRMED_DUPLICATE  – share a trustworthy uuid.hardware or uuid.os (same machine, re-enrolled).
 *   IDENTITY_COLLISION   – share a trustworthy uuid but conflicting serial AND mac (maybe different
 *                          machines that got a cloned uuid) → needs human judgement.
 *   POSSIBLE_DUPLICATE   – share primaryMac + hostname but have no trustworthy uuid.
 *   NEEDS_MANUAL_REVIEW  – grouped only by a placeholder/weak signal.
 */
require('dotenv').config({ path: __dirname + '/../.env' });
require('dotenv').config({ path: __dirname + '/../.env.local' });

const mongoose = require('mongoose');
const Device = require('../models/appModels/Device');
const { isValidId } = require('../controllers/appControllers/deviceController/deviceIdentity');

const argv = process.argv.slice(2);
const VERBOSE = argv.includes('--verbose');
const AS_JSON = argv.includes('--json');

const short = (d) => ({
  _id: String(d._id),
  hostname: d.osInfo?.hostname || null,
  mac: d.primaryMac || null,
  uuidHardware: d.uuid?.hardware || null,
  uuidOs: d.uuid?.os || null,
  serial: d.osInfo?.serial || null,
  user: d.info?.username || null,
  created: d.created || null,
  lastSeen: d.lastSeen || null,
  identityConfidence: d.identityConfidence || null,
});

function classify(group) {
  const validHw = new Set(group.map((d) => d.uuidHardware).filter(isValidId));
  const validOs = new Set(group.map((d) => d.uuidOs).filter(isValidId));
  const serials = new Set(group.map((d) => d.serial).filter(Boolean));
  const macs = new Set(group.map((d) => d.mac).filter(Boolean));
  if (validHw.size === 1 || validOs.size === 1) {
    // Same trustworthy machine id. If serial AND mac both diverge, the uuid may be cloned.
    if (serials.size > 1 && macs.size > 1) return 'IDENTITY_COLLISION';
    return 'CONFIRMED_DUPLICATE';
  }
  if (macs.size === 1 && group.every((d) => d.hostname === group[0].hostname)) return 'POSSIBLE_DUPLICATE';
  return 'NEEDS_MANUAL_REVIEW';
}

// Strongest available canonical key for grouping.
function keyOf(d) {
  if (isValidId(d.uuidHardware)) return 'hw:' + d.uuidHardware.toLowerCase();
  if (isValidId(d.uuidOs)) return 'os:' + d.uuidOs.toLowerCase();
  if (d.mac) return 'mac:' + String(d.mac).toLowerCase() + '|host:' + (d.hostname || '').toLowerCase();
  if (d.hostname) return 'host:' + d.hostname.toLowerCase();
  return 'id:' + d._id; // ungroupable → unique
}

async function run() {
  if (!process.env.DATABASE) {
    console.error('DATABASE env is not set; aborting.');
    process.exit(1);
  }
  await mongoose.connect(process.env.DATABASE);
  try {
    const rows = (
      await Device.find({ removed: false })
        .select('uuid primaryMac osInfo info created lastSeen identityConfidence')
        .lean()
    ).map(short);

    const groups = new Map();
    for (const d of rows) {
      const k = keyOf(d);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(d);
    }

    const dupGroups = [];
    for (const [k, members] of groups) {
      if (members.length < 2) continue;
      const cls = classify(members);
      // Recommended canonical: most recently seen, tiebreak oldest created (longest-lived record).
      const canonical = [...members].sort(
        (a, b) => new Date(b.lastSeen || 0) - new Date(a.lastSeen || 0) || new Date(a.created || 0) - new Date(b.created || 0)
      )[0];
      dupGroups.push({ key: k, class: cls, count: members.length, canonicalId: canonical._id, members });
    }

    const byClass = dupGroups.reduce((acc, g) => ((acc[g.class] = (acc[g.class] || 0) + 1), acc), {});
    const redundant = dupGroups.reduce((n, g) => n + (g.count - 1), 0);

    if (AS_JSON) {
      console.log(JSON.stringify({ totalDevices: rows.length, groups: dupGroups }, null, 2));
      return;
    }

    console.log(`Devices (not removed): ${rows.length}`);
    console.log(`Duplicate/collision groups: ${dupGroups.length} (redundant records: ${redundant})`);
    console.log('By class:', JSON.stringify(byClass));
    const ambiguous = rows.filter((d) => d.identityConfidence === 'AMBIGUOUS').length;
    if (ambiguous) console.log(`Records with AMBIGUOUS identity: ${ambiguous}`);

    if (VERBOSE) {
      for (const g of dupGroups.sort((a, b) => b.count - a.count)) {
        console.log(`\n[${g.class}] key=${g.key} count=${g.count} recommendedCanonical=${g.canonicalId}`);
        for (const m of g.members) {
          console.log(
            `   ${m._id}  host=${m.hostname}  mac=${m.mac}  hw=${m.uuidHardware}  os=${m.uuidOs}  serial=${m.serial}  user=${m.user}  lastSeen=${m.lastSeen}`
          );
        }
      }
      console.log('\nCONFIRMED_DUPLICATE groups can be merged with cleanup-duplicate-devices.js (dry-run first).');
    } else {
      console.log('Run with --verbose for per-group document ids, or --json for the full report.');
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Audit failed:', err.message);
  process.exit(1);
});
