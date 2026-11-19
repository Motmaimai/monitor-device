import { agent, sysapi } from '../../lib/api'
import { cachedRead, singleFlight } from './panel-requests'
export const readHardware = cachedRead(async () => {
  const info = await sysapi.getStatic()
  // The report/inventory cache remains in main; retain only what this UI renders.
  return {
    cpu: info.cpu,
    osInfo: info.osInfo,
    networkInterfaces: info.networkInterfaces,
    system: info.system
  }
})
export const readMeta = cachedRead(() => sysapi.getMeta())
export const readOverview = singleFlight(() => agent.getOverview())
export const readOptions = singleFlight(() =>
  Promise.all([agent.listFactories(), agent.listParts()])
)
