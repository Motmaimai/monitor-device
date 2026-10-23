const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const { ONLINE_WINDOW_MS, USAGE_ALERT_PERCENT, onlineExpr } = require('@/utils/deviceStatus');

const DAY_MS = 24 * 60 * 60 * 1000;

// Fleet KPIs for the dashboard, all from one pass over the device collection so every number
// uses the same snapshot and the same online rule (see utils/deviceStatus.js).
const summaryOverview = async (req, res) => {
  try {
    const now = Date.now();
    const isOnline = onlineExpr(now);
    const ageMs = { $subtract: [new Date(now), '$lastSeen'] };
    const count = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });

    const [facets] = await Model.aggregate([
      { $match: { removed: false } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                online: count(isOnline),
                infringing: count({ $eq: ['$softwareInfringement', true] }),
                osChanged: count({ $eq: ['$isOsChanged', true] }),
                hardwareChanged: count({ $eq: ['$isHardwareChanged', true] }),
                unassigned: count({
                  $or: [{ $not: ['$info.factory'] }, { $not: ['$info.part'] }],
                }),
                lastHeartbeatAt: { $max: '$lastSeen' },
              },
            },
          ],
          // How long offline devices have been silent: lets IT tell a machine switched off
          // overnight from one that has not reported for a month.
          offlineByLastSeen: [
            { $match: { $expr: { $not: [isOnline] } } },
            {
              $group: {
                _id: null,
                lessThan1Day: count({ $and: [{ $ne: ['$lastSeen', null] }, { $lt: [ageMs, DAY_MS] }] }),
                from1To7Days: count({
                  $and: [{ $gte: [ageMs, DAY_MS] }, { $lt: [ageMs, 7 * DAY_MS] }],
                }),
                from7To30Days: count({
                  $and: [{ $gte: [ageMs, 7 * DAY_MS] }, { $lt: [ageMs, 30 * DAY_MS] }],
                }),
                moreThan30Days: count({ $gte: [ageMs, 30 * DAY_MS] }),
                unknown: count({ $eq: [{ $ifNull: ['$lastSeen', null] }, null] }),
              },
            },
          ],
          // Last uploaded load of devices that are online now (offline readings are stale).
          highUsage: [
            { $match: { $expr: isOnline } },
            {
              $project: {
                cpu: '$currentLoad.currentLoad',
                ram: {
                  $cond: [
                    { $gt: [{ $ifNull: ['$mem.total', 0] }, 0] },
                    { $multiply: [{ $divide: ['$mem.used', '$mem.total'] }, 100] },
                    null,
                  ],
                },
              },
            },
            {
              $match: {
                $or: [{ cpu: { $gte: USAGE_ALERT_PERCENT } }, { ram: { $gte: USAGE_ALERT_PERCENT } }],
              },
            },
            { $count: 'total' },
          ],
          osDistribution: [
            { $group: { _id: { $ifNull: ['$osInfo.distro', null] }, total: { $sum: 1 } } },
            { $sort: { total: -1 } },
            { $limit: 10 },
            { $project: { _id: 0, name: '$_id', total: 1 } },
          ],
          agentVersions: [
            { $group: { _id: { $ifNull: ['$info.version', null] }, total: { $sum: 1 } } },
            { $sort: { total: -1 } },
            { $limit: 10 },
            { $project: { _id: 0, version: '$_id', total: 1 } },
          ],
        },
      },
    ]);

    const totals = facets.totals[0] || {};
    const offline = facets.offlineByLastSeen[0] || {};
    const total = totals.total || 0;
    const online = totals.online || 0;

    return res.status(200).json({
      success: true,
      result: {
        generatedAt: new Date(now),
        onlineWindowMinutes: ONLINE_WINDOW_MS / 60000,
        usageAlertPercent: USAGE_ALERT_PERCENT,
        total,
        online,
        offline: total - online,
        offlineByLastSeen: {
          lessThan1Day: offline.lessThan1Day || 0,
          from1To7Days: offline.from1To7Days || 0,
          from7To30Days: offline.from7To30Days || 0,
          moreThan30Days: offline.moreThan30Days || 0,
          unknown: offline.unknown || 0,
        },
        infringing: totals.infringing || 0,
        osChanged: totals.osChanged || 0,
        hardwareChanged: totals.hardwareChanged || 0,
        unassigned: totals.unassigned || 0,
        highUsage: facets.highUsage[0]?.total || 0,
        lastHeartbeatAt: totals.lastHeartbeatAt || null,
        osDistribution: facets.osDistribution,
        agentVersions: facets.agentVersions,
      },
      message: 'Dashboard overview retrieved successfully',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
    });
  }
};

module.exports = summaryOverview;
