/**
 * Idempotent backfill of UsbWhitelist.identityConfidence for existing rows.
 *
 * A row with a non-empty serialNumber is VERIFIED (a genuine per-unit identity); otherwise it is
 * AMBIGUOUS (serial-less → one usbId shared by every unit of the model). Historical approval
 * records are preserved; under the STRICT policy an AMBIGUOUS row simply no longer grants runtime
 * ALLOW. Non-destructive; only sets the field where it is missing.
 *
 *   node scripts/backfill-usb-confidence.js
 */
require('dotenv').config({ path: __dirname + '/../.env' });
require('dotenv').config({ path: __dirname + '/../.env.local' });

const mongoose = require('mongoose');
const UsbWhitelist = require('../models/appModels/UsbWhitelist');

async function run() {
  if (!process.env.DATABASE) {
    console.error('DATABASE env is not set; aborting.');
    process.exit(1);
  }
  await mongoose.connect(process.env.DATABASE);
  try {
    const missing = { $or: [{ identityConfidence: { $exists: false } }, { identityConfidence: null }] };
    const verified = await UsbWhitelist.updateMany(
      { ...missing, serialNumber: { $nin: [null, ''] } },
      { $set: { identityConfidence: 'VERIFIED' } }
    );
    const ambiguous = await UsbWhitelist.updateMany(
      { ...missing, $or: [{ serialNumber: null }, { serialNumber: '' }] },
      { $set: { identityConfidence: 'AMBIGUOUS' } }
    );
    console.log(`Backfilled identityConfidence → VERIFIED: ${verified.modifiedCount}, AMBIGUOUS: ${ambiguous.modifiedCount}`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Backfill failed:', err.message);
  process.exit(1);
});
