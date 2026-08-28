const axios = require('axios');
const si = require('systeminformation');
const cron = require('node-cron');
const crypto = require('crypto');
const { getInstalledApps } = require('get-installed-apps');
const notifier = require('node-notifier');
const path = require('path');
const { usb } = require('usb');

const { readConfig, writeConfig, init } = require('./config');
const { app } = require('./api');
const { getOfficeProducts, getWindowsLicense, SYSTEM_OBJECT } = require('./utils/systemHelper');
const { exec } = require('child_process');
const config = readConfig();
const port = 54321;

/* ======================== API CLIENT ======================== */

const api = axios.create({
  baseURL: config?.server,
  timeout: 15000
});

const post = (url, data) => api.post(url, data);
const get  = (url) => api.get(url);

/* ======================== UTIL ======================== */

const safe = fn => async (...args) => {
  try {
    return await fn(...args);
  } catch (e) {
    console.error(`[${fn.name}]`, e.message);
    return null;
  }
};

const hash = (data) =>
  crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');

const showWinNotification = (message) => {
  notifier.notify({
    title: 'Cảnh báo phần mềm vi phạm',
    message,
    icon: path.join(__dirname, 'logo192.png'),
    sound: true,
    timeout: 5
  });
};

/* ======================== HEARTBEAT ======================== */

const heartbeat = safe(async () => {
  const currentConfig = readConfig();
  if (!currentConfig.device) return;

  await post(`api-public/device/heartbeat/${currentConfig.device}`, {
    online: true,
  });
});

/* ======================== DEVICE INFO UPDATE ======================== */

const updateInformation = safe(async () => {
  const interfaces = await si.networkInterfaces();

  const defaultIF = interfaces.find(i => i.default && i.mac);
  if (!defaultIF) return;

  const res = await get(`api-public/device/update-info-agent/${defaultIF.mac}`);
  const resultData = res?.data?.result;
  
  if (!resultData) return;

  const { info, options } = resultData;

  writeConfig({
    username: info?.username,
    factory: info?.factory?._id,
    part: info?.part?._id,
    lockSetting: !!options.blockSetting,
    lockUSB: !!options.blockUsb,
    lockNetwork: !!options.blockNetwork,
    lockBluetooth: !!options.blockBluetooth,
    lockInstall: !!options.blockInstall,
    lockTaskMgr: !!options.blockTaskManager,
    lastOfficeScan: Date.now() 
  });
});

/* ======================== INVENTORY ======================== */

const collectInventory = async () => {
  const system = await si.get(SYSTEM_OBJECT);
  const services = await si.services('*');
  const apps = await getInstalledApps();

  return {
    ...system,
    program: apps,
    services: services
  };
};

const inventoryJob = safe(async () => {
  const currentConfig = readConfig();
  if (!currentConfig.device) return;
  
  const inventory = await collectInventory();
  if (!inventory) return;

  const inventoryHash = hash(inventory);
  if (inventoryHash === currentConfig.lastInventoryHash) {
    return;
  }

  const res = await post(`api-public/device/inventory/${currentConfig.device}`, {
    ...inventory
  });

  if (res && res.data && res.data.success) {
    writeConfig({
      lastInventoryHash: inventoryHash,
      lastInventoryAt: Date.now()
    });

    if (res.data.isViolated === true) {
      showWinNotification('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
    }
  }
});

/* ======================== LICENSE ======================== */

const licenseJob = safe(async () => {
  const currentConfig = readConfig();

  if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000) return;

  const office = await getOfficeProducts();
  const windows = await getWindowsLicense();

  await post(`api-public/device/license/${currentConfig.device}`, {
    office: office,
    windowsKey: windows
  });

  writeConfig({
    lastLicenseScan: Date.now()
  });
});

/* ======================== DEVICE REGISTER ======================== */

const registerDevice = safe(async () => {
  const currentConfig = readConfig();
  const inventory = await collectInventory();
  if (!inventory) return;

  const office = await getOfficeProducts();
  const windows = getWindowsLicense();

  const payload = {
    ...inventory,
    office,
    windows,
    info: currentConfig
  };

  const res = await post('api-public/device/create', payload);
  if (!res?.data?.success) return;

  writeConfig({
    device: res.data.result._id,
    lastInventoryHash: hash(inventory)
  });
});

/* ======================== USB MONITOR & WHITELIST CHECK ======================== */
const monitorUSB = () => {
  console.log("=== EPS AGENT: ĐANG GIÁM SÁT THIẾT BỊ USB ===");

  usb.addEventListener('connect', async (event) => {
    try {
      const devices = await usb.getDevices();
      if (!devices) return;

      for (const device of devices) {
        // Thu thập toàn bộ thông tin chi tiết của UsbDevice theo chuẩn interface mới
        const vendorId = device.vendorId ?? 0;
        const productId = device.productId ?? 0;
        const serialNumber = device.serialNumber || 'UNKNOWN_SERIAL';
        
        // Tạo định danh duy nhất (deviceId) cho kết hợp device + thông số cơ bản của thiết bị này
        const hexVid = vendorId.toString(16).padStart(4, '0');
        const hexPid = productId.toString(16).padStart(4, '0');
        const usbId = `${hexVid}_${hexPid}_${serialNumber}`;

        const payload = {
          usbId,
          vendorId: vendorId,
          productId: productId,
          serialNumber: serialNumber,
          manufacturerName: device.manufacturerName || null,
          productName: device.productName || null,
          deviceVersionMajor: device.deviceVersionMajor ?? 0,
          deviceVersionMinor: device.deviceVersionMinor ?? 0,
          deviceVersionSubminor: device.deviceVersionSubminor ?? 0,
          usbVersionMajor: device.usbVersionMajor ?? 0,
          usbVersionMinor: device.usbVersionMinor ?? 0,
          usbVersionSubminor: device.usbVersionSubminor ?? 0,
          deviceClass: device.deviceClass ?? 0,
          deviceSubclass: device.deviceSubclass ?? 0,
          deviceProtocol: device.deviceProtocol ?? 0,
          bus: device.bus || '',
          address: device.address ?? 0,
          speed: device.speed || '',
          name: device.productName || `USB (${hexVid}:${hexPid})`
        };

        console.log(`[+] Phát hiện USB: ${payload.name} [VID=${hexVid}, PID=${hexPid}]`);

        const currentConfig = readConfig();
        if (!currentConfig.device) return;

        const res = await post(`api-public/usb-while-list/usb-check/${currentConfig.device}`, payload);

        if (res && res.data && res.data.allowed) {
          console.log(`    -> TRẠNG THÁI: [HỢP LỆ] Cho phép sử dụng thiết bị.\n`);
          // --- UNBLOCK: Gán lại ký tự ổ đĩa hoặc kích hoạt lại volume dựa theo serial ---
          const unblockCmd = `powershell -Command "$disk = Get-Disk | Where-Object { $_.SerialNumber -eq '${serialNumber}' }; if ($disk) { $partition = $disk | Get-Partition; if ($partition -and !$partition.DriveLetter) { Set-Partition -InputObject $partition -AssignDriveLetter } }"`;
          exec(unblockCmd, (error) => {
            if (error) return;
            console.log(`    -> [SEC-ACTION]: Đã mở khóa (Unblock) phân vùng USB thành công.`);
          });

        } else {
          console.log(`    -> TRẠNG THÁI: [BỊ CHẶN] Thiết bị chưa được cấp phép hoặc chờ Admin phê duyệt!\n`);
          showWinNotification('[Cảnh báo bảo mật] Thiết bị USB lạ bị từ chối hoặc đang chờ duyệt!');
          // --- BLOCK CHÍNH XÁC: Gỡ bỏ Drive Letter (Ẩn/Ngắt phân vùng) của riêng Serial này ---
          const blockCmd = `powershell -Command "$disk = Get-Disk | Where-Object { $_.SerialNumber -eq '${serialNumber}' }; if ($disk) { $partition = $disk | Get-Partition; if ($partition -and $partition.DriveLetter) { Remove-PartitionAccessPath -InputObject $partition -AccessPath ($partition.DriveLetter + ':\\') -Confirm:$false } }"`;
          exec(blockCmd, (error, stdout, stderr) => {
            if (error) {
              console.error(`    [X] Không thể khóa phân vùng USB:`, error.message);
              return;
            }
            console.log(`    -> [SEC-ACTION]: Đã khóa thành công phân vùng của đúng thiết bị USB này.`);
          });
        }

      }
    } catch (err) {
      console.error(`    [X] Lỗi xử lý sự kiện cắm USB:`, err.message);
    }
  });

  usb.addEventListener('disconnect', (event) => {
    console.log(`[-] Thiết bị USB đã được rút ra.\n`);
  });
};
/* ======================== CRON ======================== */

cron.schedule('10,40 * * * *', inventoryJob);  
cron.schedule('*/5 * * * *', heartbeat);    
cron.schedule('20 * * * *', licenseJob);    

cron.schedule('*/5 * * * *', updateInformation); 

/* ======================== START ======================== */

app.listen(port, async () => {
  init();
  if (!config.device) {
    await registerDevice();
  }
  monitorUSB();
  console.log(`Agent running at http://localhost:${port}`);
});
