const mongoose = require('mongoose');
const axios = require('axios');
const ObjectID = require('mongodb').ObjectId;

const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const { classifyIdentity, buildDeviceQuery } = require('./deviceIdentity');

const DEFAULT_TIMEOUT = 2000;

/* -------------------- Utils -------------------- */

const notifyViolation = (ip4, software) => {
  const agentPort = process.env.PORT_AGENT || 54321;
  axios
    .post(
      `http://${ip4}:${agentPort}/hook/violation`,
      { message: software },
      {
        timeout: DEFAULT_TIMEOUT,
        validateStatus: () => true,
      }
    )
    .catch(() => {
      console.error('[CRON] Violation hook failed');
    });
};

/* -------------------- Violation Check -------------------- */

const { loadSoftwareChecks, evaluateSoftware, newUnlicensedViolations, isProgramInventory } = require('@/utils/softwareHelper');
const getViolationApps = async (ip4, programs, softwareChecks, licenses = [], previous = []) => {
  const { violations, hasUnlicensed } = evaluateSoftware(programs, softwareChecks, licenses);
  for (const v of newUnlicensedViolations(violations, previous)) {
    if (ip4) notifyViolation(ip4, v.detectedName);
  }
  return { softwareInfringement: hasUnlicensed, infringingSoftware: violations };
};

/* -------------------- Save Device + History -------------------- */

const saveDeviceAndHistory = async (query, body) => {
  try {
    let deviceOld = await Device.findOne(query);

    body.isOsChanged = false;
    body.isHardwareChanged = false;

    const currentOsId = body.uuid?.os;
    const currentHardwareId = body.uuid?.hardware;

    if (deviceOld) {
      const oldOsId = deviceOld.uuid?.os;
      const oldHardwareId = deviceOld.uuid?.hardware;

      if (currentOsId && oldOsId && oldOsId !== currentOsId) {
        body.isOsChanged = true;
      }

      if (currentHardwareId && oldHardwareId && oldHardwareId !== currentHardwareId) {
        body.isHardwareChanged = true;
      }

      if (body.isOsChanged || body.isHardwareChanged) {
        body.latestInfo = {
          uuid: deviceOld.uuid || null,
          isOsChanged: deviceOld.isOsChanged ?? false,
          isHardwareChanged: deviceOld.isHardwareChanged ?? false,
          created: deviceOld.created || null
        };
      }
    }
    
    const device = await Device.findOneAndUpdate(
      query,
      {
        $set: body,
        $setOnInsert: {
          created: new Date(),
        },
      },
      {
        upsert: true,
        new: true,
      }
    );

    await DeviceHistory.create({
      ...body,
      device: device._id,
    });

    return device;
  } catch (error) {
    if (error.code === 11000) {
      return Device.findOne(query);
    }
    throw error;
  }
};

/**
 * Ambiguous identity: no trustworthy hardware/OS id. We must NOT upsert by a wildcard (that would
 * merge unrelated placeholder machines). Create a fresh record flagged for admin review instead.
 */
const createReviewRecord = async (body) => {
  body.needsIdentityReview = true;
  const device = await Device.create({ ...body, created: new Date() });
  await DeviceHistory.create({ ...body, device: device._id });
  return device;
};

/* -------------------- Main Handler -------------------- */

const createW10 = async (req, res) => {
  try {
    const softwareChecks = await loadSoftwareChecks();

    const body = { ...req.body, isOnline: true };
    delete body.licensedSoftware;
    if (body.program !== undefined && !isProgramInventory(body.program)) {
      return res.status(400).json({ success: false, message: 'program must be an array' });
    }

    const deviceId = body.info?.device;
    delete body.info?.device;

    const network = body.networkInterfaces?.find((n) => n.default);
    const { ip4 } = network || {};
    const program = body.program || [];

    // Canonical identity: reject placeholder uuids, build a safe dedup filter, record confidence.
    const identity = classifyIdentity(body);
    body.primaryMac = identity.mac;
    body.identityConfidence = identity.confidence;

    let deviceIdExists = false;
    let normalizedDeviceId = null;
    if (deviceId && ObjectID.isValid(deviceId)) {
      normalizedDeviceId = new ObjectID(deviceId);
      deviceIdExists = !!(await Device.findOne({ _id: normalizedDeviceId, removed: false }).select('_id'));
    }

    const { query: deviceQuery } = buildDeviceQuery({
      deviceId: normalizedDeviceId,
      deviceIdExists,
      identity,
    });

    const existingDevice = deviceQuery ? await Device.findOne(deviceQuery).select('licensedSoftware infringingSoftware').lean() : null;
    const violationResult = await getViolationApps(ip4, program, softwareChecks, existingDevice?.licensedSoftware || [], existingDevice?.infringingSoftware || []);

    body.softwareInfringement = violationResult.softwareInfringement;
    body.infringingSoftware = violationResult.infringingSoftware;

    // No trustworthy identity → never wildcard-upsert (prevents merging unrelated machines).
    const result = deviceQuery
      ? await saveDeviceAndHistory(deviceQuery, body)
      : await createReviewRecord(body);

    return res.status(200).json({
      success: true,
      result,
      message: 'Device processed successfully without DeviceInfringing collection',
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
      });
    }

    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
    });
  }
};

module.exports = async (req, res) => {
  await createW10(req, res);
};
