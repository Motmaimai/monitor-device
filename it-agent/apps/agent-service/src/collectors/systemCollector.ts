import si from 'systeminformation';
// @ts-ignore
import { getInstalledApps } from 'get-installed-apps';
import { getOfficeProducts, SYSTEM_OBJECT } from '../utils/systemHelper'; 
import { getSlmgrInfo, cleanSlmgrJson } from '../services/licenseService';
import { readConfig } from '../config/agentConfig';

export async function collectFullSystemInfo() {
  const config = readConfig();
  const system = await si.get(SYSTEM_OBJECT);
  const apps = await getInstalledApps();
  const office = await getOfficeProducts();
  const slmgrInfo = getSlmgrInfo();

  return {
    ...system,
    program: apps,
    info: config,
    office,
    windowsKey: cleanSlmgrJson(slmgrInfo)
  };
}