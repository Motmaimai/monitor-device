const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const axios = require('axios');

const parseData = (data, key = null) => {
  let array = JSON.parse(data);
  if (key === 'audio') {
    return array;
  }
  if (key === 'networkInterfaceDefault') {
    return array;
  }
  if (key === 'networkInterfaces') {
    return array;
  }
  if (key === 'mem') {
    return array;
  }
  if (array.length == 1) {
    array = array[0];
    return array;
  } else {
    return array;
  }
};
const violationDevice = (ip4, software) => {
  const url = `http://${ip4}:1234/hook/violation`;
  axios
    .post(url, { message: software })
    .then((response) => {
      console.log('Checking');
    })
    .catch((error) => {});
};

const getViolationApps = (program, softwareChecks) => {
  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);
  return installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );
};

function isDefaultAdapter(adapter, config) {
  return (
    adapter.NetEnabled === true &&
    config?.IPEnabled === true &&
    Array.isArray(config?.DefaultIPGateway) &&
    config.DefaultIPGateway.length > 0
  );
}

function joinNetworkInfo(adapters, configs) {
  return adapters.map((adapter) => {
    // tìm config theo MAC (ưu tiên)
    const cfg =
      configs.find((c) => c.MACAddress?.toLowerCase() === adapter.MACAddress?.toLowerCase()) ||
      // nếu MAC null, fallback theo InterfaceIndex
      configs.find((c) => c.InterfaceIndex === adapter.InterfaceIndex) ||
      null;
    // lấy IPv4/IPv6
    const ip4 = cfg?.IPAddress?.find((ip) => ip.includes('.')) || null;
    const ip6 = cfg?.IPAddress?.find((ip) => ip.includes(':')) || null;

    // convert speed từ bits → Mbps (giống systeminformation)
    const speedMbps = adapter.Speed ? adapter.Speed / 1_000_000 : null;

    return {
      // === format giống systeminformation ===
      iface: adapter.NetConnectionID || adapter.Name,
      ifaceName: adapter.Name,
      mac: adapter.MACAddress?.toLowerCase() || null,

      ip4,
      ip6,
      default: isDefaultAdapter(adapter, cfg),
      gateway: cfg?.DefaultIPGateway?.[0] || null,
      dns: cfg?.DNSServerSearchOrder || [],
      dhcp: cfg?.DHCPEnabled || false,

      // trạng thái
      operstate: adapter.NetEnabled ? 'up' : 'down',
      internal: adapter.PhysicalAdapter === false, // miniport = true

      // tốc độ
      speed: speedMbps,

      // thông tin khác
      mtu: cfg?.MTU || null,
      interfaceIndex: adapter.InterfaceIndex,
      // wmiAdapter: adapter,
      // wmiConfig: cfg,
    };
  });
}

const createW7 = async (req, res) => {
  try {
    let body = req.body;

    let result;
    let data = {
      location: req.body.location,
      info: {},
      cpu: {},
      cpuCache: {},
      mem: {},
      memLayout: {},
      graphics: {},
      battery: {},
      osInfo: {},
      networkInterfaces: [],
      networkInterfaceDefault: {},
      system: {},
      bios: {},
      baseboard: {},
      chassis: {},
      audio: {},
      bluetoothDevices: {},
      printer: {},
      usb: {},
      program: {},
    };
    // Creating a new document in the collection
    const id = body.info?.device;

    const cpu = parseData(body.cpu);
    // const cpuCache = parseData(body.cpuCache);
    const mem = parseData(body.mem, 'mem');
    // const graphics = parseData(body.graphics);
    // const battery = parseData(body.battery);
    const osInfo = parseData(body.osInfo);
    const networkInterfaces = parseData(body.networkInterfaces, 'networkInterfaces');
    const networkInterfaceDefault = parseData(
      body.networkInterfaceDefault,
      'networkInterfaceDefault'
    );
    // const system = parseData(body.system);
    const bios = parseData(body.bios, 'bios');
    const baseboard = parseData(body.baseboard);
    // const chassis = parseData(body.chassis);
    const audio = parseData(body.audio, 'audio');
    // const bluetoothDevices = parseData(body.bluetoothDevices);
    const printer = parseData(body.printer);
    const usb = parseData(body.usb);
    const program = parseData(body.program);
    data.info = body.info;

    data.cpu = {
      manufacturer: cpu.Manufacturer,
      brand: cpu.Name,
      vendor: null,
      family: cpu.Family,
      model: null,
      stepping: cpu.Stepping,
      revision: cpu.Revision,
      voltage: cpu.VoltageCaps,
      speed: cpu.CurrentClockSpeed,
      speedMin: cpu.L3CacheSize,
      speedMax: cpu.MaxClockSpeed,
      governor: '',
      cores: cpu.NumberOfCores,
      physicalCores: cpu.NumberOfEnabledCore,
      performanceCores: cpu.NumberOfLogicalProcessors,
      efficiencyCores: null,
      processors: 1,
      socket: null,
      flags: null,
      virtualization: cpu.VirtualizationFirmwareEnabled,
      cache: {},
    };
    let totalCapacity = 0;
    data.memLayout = mem.map((x) => {
      totalCapacity += x.Capacity;
      return {
        size: x.Capacity,
        bank: x.BankLabel,
        type: null,
        ecc: false,
        clockSpeed: x.Speed,
        formFactor: null,
        manufacturer: x.Manufacturer,
        partNum: null,
        serialNum: x.SerialNumber,
        voltageConfigured: null,
        voltageMin: null,
        voltageMax: null,
      };
    });
    data.mem = {
      total: totalCapacity,
      free: null,
      used: null,
      active: null,
      available: null,
      buffers: null,
      cached: null,
      slab: null,
      buffcache: null,
      swaptotal: null,
      swapused: null,
      swapfree: null,
      writeback: null,
      dirty: null,
    };

    data.graphics = {};
    data.battery = {};

    data.osInfo = {
      platform: osInfo.platform,
      distro: osInfo.Caption,
      release: osInfo.Version,
      codename: '',
      kernel: osInfo.Version,
      arch: null,
      hostname: osInfo.CSName,
      fqdn: osInfo.CSName,
      codepage: null,
      logofile: null,
      serial: osInfo.SerialNumber,
      build: null,
      servicepack: null,
      uefi: null,
      hypervisor: null,
      remoteSession: null,
    };

    data.networkInterfaces = joinNetworkInfo(networkInterfaces, networkInterfaceDefault);

    data.networkInterfaceDefault = data.networkInterfaces.find((x) => x.default).gateway;

    data.bios = {
      vendor: bios.Manufacturer,
      version: bios.SMBIOSBIOSVersion,
      releaseDate: null,
      revision: null,
      serial: bios.SerialNumber,
    };

    data.baseboard = {
      manufacturer: baseboard.Manufacturer,
      model: baseboard.Product,
      version: baseboard.Version,
      serial: '',
      assetTag: '',
      memMax: null,
      memSlots: null,
    };
    data.chassis = {
      manufacturer: '',
      model: '',
      type: null,
      version: '',
      serial: '',
      assetTag: '',
      sku: '',
    };
    data.audio = audio.map((x) => {
      return {
        id: x.DeviceID,
        name: x.Name,
        manufacturer: x.Manufacturer,
        revision: null,
        driver: null,
        default: null,
        channel: null,
        type: null,
        in: null,
        out: null,
        status: x.StatusInfo,
      };
    });
    data.bluetoothDevices = {};

    data.printer = printer.map((x) => {
      return {
        id: x.DeviceID,
        name: x.Name,
        model: x.DriverName,
        uri: null,
        uuid: null,
        status: x.Status,
        local: null,
        default: null,
        shared: null,
      };
    });

    data.usb = usb.map((x) => {
      return {
        bus: null,
        deviceId: x.DeviceID,
        id: null,
        name: x.Name,
        type: null,
        removable: null,
        vendor: null,
        manufacturer: '',
        maxPower: null,
        serialNumber: null,
      };
    });

    data.program = program;
    data.isOnline = true;
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });
    const violatedSoftwares = getViolationApps(data.program, listCheck);
    data.softwareInfringement = false;
    if (violatedSoftwares.length > 0) {
      data.softwareInfringement = true;
    }
    if (id) {
      let device = await Model.findOne({ _id: id, removed: false });
      if (!device) {
        result = await new Model(data).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: data },
          {
            new: true,
          }
        ).exec();
      }
    } else {
      const network = data.networkInterfaces.find((x) => {
        return x.default;
      });
      const mac = network.mac;
      const serial = data.osInfo?.serial;

      let device = await Model.findOne({
        'osInfo.serial': serial,
        networkInterfaces: {
          $elemMatch: {
            mac: mac,
            default: true,
          },
        },
        removed: false,
      });

      if (!device) {
        result = await new Model(data).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: data },
          {
            new: true,
          }
        ).exec();
      }
    }

    // Returning successfull response
    return res.status(200).json({
      success: true,
      result: result,
      message: 'Device created successfully',
    });
  } catch (error) {
    // If error is thrown by Mongoose due to required validations
    if (error.name == 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        message: error.message,
      });
    }
  }
};

const createW10 = async (req, res) => {
  try {
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });

    let body = req.body;
    let result;
    // Creating a new document in the collection
    const id = body.info?.device;
    delete body.info.device;
    const serial = body.osInfo?.serial;
    const network = body.networkInterfaces.find((x) => {
      return x.default;
    });
    const mac = network.mac;
    const program = body.program;
    const violatedSoftwares = getViolationApps(program, listCheck);

    body.softwareInfringement = false;

    if (violatedSoftwares.length > 0) {
      violatedSoftwares.forEach((element) => {
        violationDevice(network.ip4, element);
      });
      body.softwareInfringement = true;
    }
    body.isOnline = true;

    if (id) {
      let device = await Model.findOne({ _id: id, removed: false });
      if (!device) {
        result = await new Model(body).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: body },
          {
            new: true,
          }
        ).exec();
      }
    } else {
      let device = await Model.findOne({
        'osInfo.serial': serial,
        networkInterfaces: {
          $elemMatch: {
            mac: mac,
            default: true,
          },
        },
        removed: false,
      });

      if (!device) {
        result = await new Model(body).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: body },
          {
            new: true,
          }
        ).exec();
      }
    }

    // Returning successfull response
    return res.status(200).json({
      success: true,
      result: result,
      message: 'Device created successfully',
    });
  } catch (error) {
    // If error is thrown by Mongoose due to required validations
    if (error.name == 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        message: error.message,
      });
    }
  }
};

const create = async (req, res) => {
  if (req.body.location === 'winform') {
    createW7(req, res);
  } else {
    createW10(req, res);
  }
};

module.exports = create;
