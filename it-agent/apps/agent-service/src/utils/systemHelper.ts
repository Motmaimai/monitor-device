import { exec } from 'child_process';
import { readConfig, writeConfig } from '../config/agentConfig';

export const SYSTEM_OBJECT: Record<string, string> = {
    cpu: '*',
    cpuCache: '*',
    currentLoad: '*',
    mem: '*',
    memLayout: '*',
    graphics: 'controllers, displays',
    battery: '*',
    osInfo: '*',
    uuid: '*',
    versions: '*',
    diskLayout: '*',
    fsSize: '*',
    networkInterfaces: '*',
    networkStats: '*',
    networkGatewayDefault: '*',
    networkInterfaceDefault: '*',
    wifiNetworks: '*',
    system: '*',
    bios: '*',
    baseboard: '*',
    chassis: '*',
    audio: '*',
    bluetoothDevices: '*',
    printer: '*',
    usb: '*',
    time: '*'
};

const OFFICE_PATHS: string[] = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

export interface OfficeProduct {
  productName: string;
  last5Key: string | null;
}

/**
 * Hàm chạy lệnh qua child_process với Promise và timeout
 */
const runCmd = (cmd: string, timeout: number = 7000): Promise<string | null> =>
  new Promise(resolve => {
    exec(cmd, { timeout }, (err, stdout) => {
      resolve(err ? null : stdout);
    });
  });

/**
 * Phân tích kết quả output từ ospp.vbs để lấy thông tin Office
 */
const parseOfficeInfo = (output: string): OfficeProduct[] => {
  const products: OfficeProduct[] = [];
  const blocks = output.split(/---------------------------------------/g);

  blocks.forEach(block => {
    const name = block.match(/LICENSE NAME:\s*(.*)/i);
    const key = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);

    if (name) {
      products.push({
        productName: name[1].trim(),
        last5Key: key ? key[1] : null
      });
    }
  });

  return products;
};

/**
 * Lấy danh sách sản phẩm Microsoft Office kèm Cache theo ngày (24h)
 */
export const getOfficeProducts = async (): Promise<OfficeProduct[]> => {
  const currentConfig = readConfig();
  if (!currentConfig)
    return [];
  if (Date.now() - (currentConfig.lastOfficeScan || 0) < 86400000)
    return currentConfig.officeCache || [];

  let result: OfficeProduct[] = [];
  for (const path of OFFICE_PATHS) {
    const out = await runCmd(`cscript //nologo ${path} /dstatus`);
    if (out) result.push(...parseOfficeInfo(out));
  }

  writeConfig({
    officeCache: result,
    lastOfficeScan: Date.now()
  });

  return result;
};

/**
 * Lấy thông tin bản quyền Windows thông qua slmgr.vbs
 */
export const getWindowsLicense = async (): Promise<string | null> => {
  try {
    const output = await runCmd(
      `cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`,
      7000
    );
    return output;
  } catch {
    return null;
  }
};