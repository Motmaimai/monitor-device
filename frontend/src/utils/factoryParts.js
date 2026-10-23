import { request } from '@/request';

/**
 * Calls `fn(factory, part)` for every factory/part pair that has at least one device, in order.
 * Pairs come from device/summary-report, so exports no longer request every factory × part
 * combination (parts are not tied to a factory, so most combinations are empty).
 * factory = { id, name }, part = { id, name }.
 */
export async function forEachFactoryPart(fn) {
  const report = await request.get({ entity: 'device/summary-report' });
  if (!report?.success) return;
  for (const factory of report.result || []) {
    for (const part of factory.child || []) {
      await fn({ id: factory.id, name: factory.factory }, { id: part.id, name: part.part });
    }
  }
}
