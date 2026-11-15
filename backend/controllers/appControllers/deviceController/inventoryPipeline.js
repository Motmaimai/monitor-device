const ObjectID = require('mongodb').ObjectId;

/** Default-interface IPv4 expression, reused by every inventory pipeline. */
const ip4Expr = {
  $let: {
    vars: {
      mainNet: {
        $first: {
          $filter: {
            input: '$networkInterfaces',
            as: 'ni',
            cond: { $eq: ['$$ni.default', true] },
          },
        },
      },
    },
    in: { $ifNull: ['$$mainNet.ip4', null] },
  },
};

/** Builds the `info.factory` / `info.part` match fragment from query params. */
const factoryPartFilter = ({ factory, part }) => {
  const filter = {};
  if (factory && ObjectID.isValid(factory)) filter['info.factory'] = new ObjectID(factory);
  if (part && ObjectID.isValid(part)) filter['info.part'] = new ObjectID(part);
  return filter;
};

/**
 * Shared leading stages for the per-device inventory aggregations
 * (software / service / office / windows).
 *
 * Why this exists: the devices collection stores large per-device telemetry blobs
 * (systeminformation, every inventory array, etc.). The previous pipelines carried the whole
 * document through the factory/part $lookups and the array $unwind, which is a lot of wasted
 * I/O and memory. This projects the few fields each pipeline needs *before* the joins and
 * unwind — the device document is reduced to one inventory array + hostname/user/ip/factory/part.
 * Output is unchanged; it is purely a cost reduction (helped by the matching index).
 *
 * `arrayField` is the inventory array kept for the caller to $unwind
 * (e.g. 'program', 'services', 'office', 'windowsKey').
 */
const baseStages = (arrayField, query) => [
  { $match: { removed: false, ...factoryPartFilter(query) } },
  {
    $project: {
      [arrayField]: 1,
      hostname: '$osInfo.hostname',
      username: '$info.username',
      factory: '$info.factory',
      part: '$info.part',
      ip4: ip4Expr,
    },
  },
  { $lookup: { from: 'factories', localField: 'factory', foreignField: '_id', as: 'factoryInfo' } },
  { $unwind: { path: '$factoryInfo', preserveNullAndEmptyArrays: true } },
  { $lookup: { from: 'parts', localField: 'part', foreignField: '_id', as: 'partInfo' } },
  { $unwind: { path: '$partInfo', preserveNullAndEmptyArrays: true } },
];

module.exports = { baseStages, ip4Expr, factoryPartFilter };
