/*
  Builds the Mongo filter for device list endpoints from req.query.

  Shared by device/list and device/summary-count so the counters above the table always describe
  the same rows as the table. Parameter names and meanings are the ones the frontend already sends;
  user input is escaped before it is used in a regex.
*/
const ObjectID = require('mongodb').ObjectId;
const { onlineFilter, offlineFilter } = require('./deviceStatus');

class DeviceSearchError extends Error {}

// Query params that are not filters at all.
const CONTROL_PARAMS = new Set(['page', 'items', 'view', 'sortBy', 'sortOrder']);

const isEmpty = (value) =>
  value === undefined || value === null || value === '' || value === 'undefined' || value === 'null';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const containsRegex = (value) => new RegExp(escapeRegex(String(value).trim()), 'i');

// "AA-BB-CC" / "aabbcc" / "aa:bb" → "aa:bb:cc" so partial input matches the stored format.
const normalizeMac = (value) => {
  const hex = String(value).toLowerCase().replace(/[^a-f0-9]/g, '');
  return hex ? hex.match(/.{1,2}/g).join(':') : String(value).trim();
};

const toObjectId = (param, value) => {
  if (!ObjectID.isValid(value)) throw new DeviceSearchError(`Invalid ${param}`);
  return new ObjectID(value);
};

const toBoolean = (param, value) => {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new DeviceSearchError(`Invalid ${param}`);
};

// [startMs, endMs] → { $gte, $lte }. Anything that is not a pair of timestamps is rejected.
const toDateRange = (param, value) => {
  if (value.length !== 2) throw new DeviceSearchError(`Invalid ${param}`);
  const [start, end] = value.map((v) => new Date(Number(v)));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new DeviceSearchError(`Invalid ${param}`);
  }
  return { $gte: start, $lte: end };
};

const defaultInterface = (field, regex) => ({
  networkInterfaces: { $elemMatch: { [field]: regex, default: true } },
});

const buildDeviceSearch = (params = {}, now = Date.now()) => {
  const conditions = [];

  for (const param in params) {
    const value = params[param];
    if (CONTROL_PARAMS.has(param) || isEmpty(value)) continue;

    switch (param) {
      case 'created':
      case 'updated':
        // A single value was always ignored; only a [start, end] pair is a filter.
        if (Array.isArray(value)) conditions.push({ [param]: toDateRange(param, value) });
        break;
      case 'ip4':
        conditions.push(defaultInterface('ip4', containsRegex(value)));
        break;
      case 'mac':
        conditions.push(defaultInterface('mac', containsRegex(normalizeMac(value))));
        break;
      case 'hostname':
        conditions.push({ 'osInfo.hostname': containsRegex(value) });
        break;
      case 'version':
        conditions.push({ 'info.version': String(value) });
        break;
      case 'softwareInfringement':
        conditions.push({ softwareInfringement: toBoolean(param, value) });
        break;
      case 'isOnline':
        conditions.push(toBoolean(param, value) ? onlineFilter(now) : offlineFilter(now));
        break;
      case 'device':
        conditions.push({ device: toObjectId(param, value) });
        break;
      case 'factory':
        conditions.push({ 'info.factory': toObjectId(param, value) });
        break;
      case 'part':
        conditions.push({ 'info.part': toObjectId(param, value) });
        break;
      case 'q': {
        // Quick search box: hostname, user, IP or MAC of the default interface.
        const text = containsRegex(value);
        conditions.push({
          $or: [
            { 'osInfo.hostname': text },
            { 'info.username': text },
            defaultInterface('ip4', text),
            defaultInterface('mac', containsRegex(normalizeMac(value))),
          ],
        });
        break;
      }
      default:
        // Any other field is matched as "contains", as before.
        conditions.push({ [param]: containsRegex(value) });
    }
  }

  return conditions.length ? { $and: conditions } : {};
};

module.exports = { buildDeviceSearch, DeviceSearchError, escapeRegex };
