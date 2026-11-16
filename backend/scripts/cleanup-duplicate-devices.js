/**
 * SAFE duplicate-device cleanup (Phase 5). DRY RUN by default — writes NOTHING unless --apply.
 *
 *   node scripts/cleanup-duplicate-devices.js            # dry run (report only)
 *   node scripts/cleanup-duplicate-devices.js --apply    # perform the soft-merge
 *
 * Only CONFIRMED_DUPLICATE groups (share a trustworthy uuid.hardware/uuid.os, no conflicting
 * serial+mac) are touched. For each such group:
 *   1. Pick a canonical record (most recently seen; tiebreak oldest created).
 *   2. Reassign references (DeviceHistory.device, UsbWhitelist.device) from redundant → canonical.
 *   3. USB authorization boundaries are preserved: a UsbWhitelist row whose usbId already exists on
 *      the canonical with a DIFFERENT status is a CONFLICT — it is left untouched and the group is
 *      reported as needing manual review (security policies are never auto-combined).
 *   4. Soft-delete redundant records (removed:true, mergedInto:canonicalId) — reversible.
 *
 * It never hard-deletes and never touches IDENTITY_COLLISION / POSSIBLE_DUPLICATE / REVIEW groups.
 * BACK UP the database (mongodump) before running with --apply.
 */
require('dotenv').config({ path: __dirname + '/../.env' });
require('dotenv').config({ path: __dirname + '/../.env.local' });

const mongoose = require('mongoose');
const Device = require('../models/appModels/Device');
require('../models/appModels/DeriveHistory');
require('../models/appModels/UsbWhitelist');
const { isValidId } = require('../controllers/appControllers/deviceController/deviceIdentity');

const APPLY = process.argv.includes('--apply');
const DeviceHistory = mongoose.model('DeviceHistory');
const UsbWhitelist = mongoose.model('UsbWhitelist');

function keyOf(d) {
  if (isValidId(d.uuid?.hardware)) return 'hw:' + String(d.uuid.hardware).toLowerCase();
  if (isValidId(d.uuid?.os)) return 'os:' + String(d.uuid.os).toLowerCase();
  return null; // only uuid-backed groups are eligible for automatic merge
}

function isConfirmed(group) {
  const serials = new Set(group.map((d) => d.osInfo?.serial).filter(Boolean));
  const macs = new Set(group.map((d) => d.primaryMac).filter(Boolean));
  return !(serials.size > 1 && macs.size > 1); // conflicting serial AND mac → not auto-mergeable
}

async function run() {
  if (!process.env.DATABASE) {
    console.error('DATABASE env is not set; aborting.');
    process.exit(1);
  }
  await mongoose.connect(process.env.DATABASE);
  console.log(APPLY ? '*** APPLY MODE: changes WILL be written ***' : '--- DRY RUN: no changes will be written ---');
  try {
    const devices = await Device.find({ removed: false }).select('uuid primaryMac osInfo created lastSeen').lean();
    const groups = new Map();
    for (const d of devices) {
      const k = keyOf(d);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(d);
    }

    let mergedGroups = 0;
    let reassignedHistory = 0;
    let reassignedUsb = 0;
    let softDeleted = 0;
    let conflicts = 0;

    for (const [k, members] of groups) {
      if (members.length < 2) continue;
      if (!isConfirmed(members)) {
        console.log(`SKIP (collision) ${k}: conflicting serial+mac — manual review required`);
        conflicts++;
        continue;
      }
      const sorted = [...members].sort(
        (a, b) => new Date(b.lastSeen || 0) - new Date(a.lastSeen || 0) || new Date(a.created || 0) - new Date(b.created || 0)
      );
      const canonical = sorted[0];
      const redundant = sorted.slice(1);
      console.log(`GROUP ${k}: canonical=${canonical._id} redundant=[${redundant.map((r) => r._id).join(', ')}]`);

      for (const r of redundant) {
        // DeviceHistory: free reassignment (no unique constraint).
        const histCount = await DeviceHistory.countDocuments({ device: r._id });
        reassignedHistory += histCount;
        if (APPLY && histCount) await DeviceHistory.updateMany({ device: r._id }, { $set: { device: canonical._id } });

        // USB rows: respect the unique {device, usbId} boundary and never combine conflicting status.
        const usbRows = await UsbWhitelist.find({ device: r._id, removed: false }).select('usbId status').lean();
        for (const u of usbRows) {
          const existing = await UsbWhitelist.findOne({ device: canonical._id, usbId: u.usbId, removed: false })
            .select('status')
            .lean();
          if (!existing) {
            reassignedUsb++;
            if (APPLY) await UsbWhitelist.updateOne({ device: r._id, usbId: u.usbId, removed: false }, { $set: { device: canonical._id } });
          } else if (existing.status === u.status) {
            // Same decision already on canonical → drop the redundant row (soft).
            if (APPLY) await UsbWhitelist.updateOne({ device: r._id, usbId: u.usbId, removed: false }, { $set: { removed: true } });
          } else {
            console.log(`   USB CONFLICT usbId=${u.usbId}: canonical=${existing.status} vs redundant=${u.status} — left for manual review`);
            conflicts++;
          }
        }

        softDeleted++;
        if (APPLY) await Device.updateOne({ _id: r._id }, { $set: { removed: true, mergedInto: canonical._id } });
      }
      mergedGroups++;
    }

    console.log('\n==== Summary ====');
    console.log(`Confirmed-duplicate groups ${APPLY ? 'merged' : 'to merge'}: ${mergedGroups}`);
    console.log(`Redundant records ${APPLY ? 'soft-deleted' : 'to soft-delete'}: ${softDeleted}`);
    console.log(`DeviceHistory rows ${APPLY ? 'reassigned' : 'to reassign'}: ${reassignedHistory}`);
    console.log(`UsbWhitelist rows ${APPLY ? 'reassigned' : 'to reassign'}: ${reassignedUsb}`);
    console.log(`Conflicts left for manual review: ${conflicts}`);
    if (!APPLY) console.log('\nRe-run with --apply (after a mongodump backup) to perform the merge. Rollback: clear mergedInto + removed on the affected records.');
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Cleanup failed:', err.message);
  process.exit(1);
});
