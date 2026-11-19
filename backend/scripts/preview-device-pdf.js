// Synthetic inventory only; no database or network connection.
const fs = require('node:fs/promises');
const path = require('node:path');
const { generateDevicePdf, renderDeviceHtml } = require('../services/devicePdf');
const device = {
  _id: '69ca16580367cd0879e82c7d',
  isOnline: false,
  updated: '2026-11-18T06:55:00Z',
  created: '2026-03-30T06:21:00Z',
  lastSeen: '2026-11-18T06:55:00Z',
  info: {
    username: 'Nguyễn Văn An (dữ liệu minh họa)',
    factory: { name: 'Nhà máy 1' },
    part: { name: 'IT' },
    version: '1.1.6',
  },
  osInfo: {
    hostname: 'DESKTOP-DEMO',
    distro: 'Microsoft Windows 11 Home',
    release: '10.0.26200',
    build: '26200',
    arch: 'x64',
  },
  system: {
    manufacturer: 'Gigabyte Technology Co., Ltd.',
    model: 'H510M H',
    serial: 'DEMO-SERIAL-001',
  },
  uuid: { hardware: '03560274-043c-0502-e106-8d0700000000' },
  identityConfidence: 'VERIFIED',
  cpu: { manufacturer: 'Intel', brand: 'Core i3-10105', physicalCores: 4, cores: 8, speed: 3.7 },
  mem: { total: 8 * 1024 ** 3, used: 6 * 1024 ** 3, available: 2 * 1024 ** 3 },
  memLayout: [
    {
      bank: 'BANK 0',
      size: 8 * 1024 ** 3,
      type: 'DDR4',
      clockSpeed: 2666,
      manufacturer: 'Silicon Power',
      serialNum: 'DEMO-MEM-001',
    },
  ],
  diskLayout: [
    {
      name: 'ADATA SX6000LNP',
      type: 'SSD',
      interfaceType: 'NVMe',
      size: 256 * 1024 ** 3,
      serialNum: 'DEMO-DISK-001',
      smartStatus: 'Ok',
    },
  ],
  fsSize: [
    {
      mount: 'C:',
      type: 'NTFS',
      size: 238 * 1024 ** 3,
      used: 154 * 1024 ** 3,
      available: 84 * 1024 ** 3,
    },
  ],
  graphics: {
    controllers: [{ model: 'Intel UHD Graphics 630', vendor: 'Intel', vram: 1024, bus: 'PCI' }],
    displays: [
      {
        model: 'Generic PnP Monitor',
        connection: 'DP',
        resolutionX: 1920,
        resolutionY: 1080,
        currentRefreshRate: 60,
      },
    ],
  },
  baseboard: { manufacturer: 'Gigabyte', model: 'H510M H', serial: 'DEMO-BOARD' },
  bios: { vendor: 'American Megatrends', version: 'FC', releaseDate: '2022-03-25' },
  chassis: { type: 'Desktop' },
  networkInterfaces: [
    {
      iface: 'Ethernet',
      ip4: '192.168.160.3',
      ip4subnet: '255.255.255.0',
      mac: '00:11:22:33:44:55',
      type: 'wired',
      operstate: 'up',
      default: true,
    },
  ],
  infringingSoftware: [
    {
      appName: 'Phần mềm mẫu cần xác minh',
      identify: 'Quy tắc minh họa',
      levelViolation: 'medium_rick',
      isLicensed: false,
    },
  ],
  licensedSoftware: [
    {
      appName: 'Phần mềm đã duyệt mẫu',
      approvedBy: 'IT Admin',
      approvedAt: '2026-11-01',
      note: 'Ngoại lệ minh họa',
    },
  ],
  windowsKey: { name: 'Windows 11 Home', productkeychannel: 'OEM', licensestatus: 'Licensed' },
  program: Array.from({ length: 75 }, (_, i) => ({
    appName: `Ứng dụng quản lý sản xuất - bản minh họa ${String(i + 1).padStart(3, '0')}`,
    appVersion: `1.${i}.0`,
    appPublisher: 'Nhà phát hành minh họa',
    appInstallDate: '20261101',
  })),
  usb: [
    {
      name: 'USB Storage (minh họa)',
      manufacturer: 'Example',
      deviceId: 'USB\\VID_DEMO&PID_DEMO\\' + 'SERIAL'.repeat(16),
    },
  ],
  printer: [{ name: 'Microsoft Print to PDF', status: 'Idle', default: true }],
  audio: [{ name: 'Realtek High Definition Audio', manufacturer: 'Realtek', type: 'Sound Driver' }],
  services: Array.from({ length: 15 }, (_, i) => ({
    name: `DemoService${i}`,
    displayName: `Dịch vụ minh họa ${i}`,
    running: true,
    startmode: 'Auto',
  })),
};
async function main() {
  const destination = path.resolve(__dirname, '../../output/pdf');
  await fs.mkdir(destination, { recursive: true });
  await fs.writeFile(
    path.join(destination, 'device-report-preview.html'),
    renderDeviceHtml(device)
  );
  await fs.writeFile(
    path.join(destination, 'device-report-preview.pdf'),
    await generateDevicePdf(device)
  );
  console.log(
    'Synthetic device PDF generated:',
    path.join(destination, 'device-report-preview.pdf')
  );
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = { device };
