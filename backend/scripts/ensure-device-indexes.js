/**
 * Idempotent, non-destructive index migration for the Device collection.
 *
 * Builds the indexes declared on the Device schema (createIndexes only creates missing ones;
 * it never drops data or existing indexes). Run after deploy, or whenever autoIndex is disabled
 * in production:  `node scripts/ensure-device-indexes.js`
 */
require('dotenv').config({ path: __dirname + '/../.env' });
require('dotenv').config({ path: __dirname + '/../.env.local' });

const mongoose = require('mongoose');
const Device = require('../models/appModels/Device');

async function run() {
  if (!process.env.DATABASE) {
    console.error('DATABASE env is not set; aborting.');
    process.exit(1);
  }
  await mongoose.connect(process.env.DATABASE);
  try {
    await Device.createIndexes();
    const indexes = await Device.collection.indexes();
    console.log('Device indexes ensured:');
    indexes.forEach((i) => console.log(' -', i.name, JSON.stringify(i.key)));
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Index migration failed:', err.message);
  process.exit(1);
});
