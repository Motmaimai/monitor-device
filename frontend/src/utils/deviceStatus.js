/*
  Online rule shared by every screen. Must match backend/utils/deviceStatus.js: a device is online
  when the agent reported online and its last heartbeat is within the window.
*/
export const ONLINE_WINDOW_MINUTES = 10;

export function isDeviceOnline(isOnline, lastSeen, now = Date.now()) {
  if (isOnline !== true || !lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  if (Number.isNaN(seen)) return false;
  return now - seen <= ONLINE_WINDOW_MINUTES * 60 * 1000;
}

export const deviceOnline = (device, now) => isDeviceOnline(device?.isOnline, device?.lastSeen, now);
