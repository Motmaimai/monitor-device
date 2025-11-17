const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');

const parseData = (data, key = null) => {
  let array = JSON.parse(data);
  if (key === 'networkInterfaceDefault') {
    return array[0];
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

const createW7 = async (req, res) => {
  try {
    let body = req.body;
    let result;
    let data = {
      cpu: {},
      cpuCache: {},
      mem: {},
      memLayout: {},
      graphics: {},
      battery: {},
      osInfo: {},
      networkInterfaces: {},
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
    const serial = body.osInfo?.serial;
    const mac = body.mac;
    const cpu = parseData(body.cpu);
    const cpuCache = parseData(body.cpuCache);
    const mem = parseData(body.mem, 'mem');
    const graphics = parseData(body.graphics);
    const battery = parseData(body.battery);
    const osInfo = parseData(body.osInfo);
    const networkInterfaces = parseData(body.networkInterfaces, 'networkInterfaces');
    const networkInterfaceDefault = parseData(
      body.networkInterfaceDefault,
      'networkInterfaceDefault'
    );

    // const system = parseData(body.system);
    const bios = parseData(body.bios, 'bios');
    console.log(bios);
    const baseboard = parseData(body.baseboard);
    const chassis = parseData(body.chassis);
    const audio = parseData(body.audio);
    const bluetoothDevices = parseData(body.bluetoothDevices);
    const printer = parseData(body.printer);
    const usb = parseData(body.usb);
    const program = parseData(body.program);

    data.cpu = {
      manufacturer: cpu.Manufacturer,
      brand: cpu.Name,
      vendor: null,
      family: cpu.Family,
      model: '140',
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
      socket: 'Other',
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
    data.networkInterfaces = networkInterfaces.map((x) => {
      return {
        iface: x.AdapterType,
        ifaceName: x.Description,
        default: true,
        ip4: x.IPAddress[0],
        ip4subnet: x.IPSubnet[0],
        ip6: x.IPAddress[1],
        ip6subnet: null,
        mac: x.MACAddress,
        internal: null,
        virtual: null,
        operstate: null,
        type: null,
        duplex: null,
        mtu: null,
        speed: null,
        dhcp: false,
        dnsSuffix: '',
        ieee8021xAuth: null,
        ieee8021xState: null,
        carrierChanges: null,
      };
    });
    data.networkInterfaceDefault = networkInterfaceDefault.DefaultIPGateway[0];
    data.bios = {
      vendor: bios.Manufacturer,
      version: bios.SMBIOSBIOSVersion,
      releaseDate: null,
      revision: null,
      serial: bios.SerialNumber,
    };
    data.baseboard = {};
    data.chassis = {};
    data.bluetoothDevices = {};
    data.printer = {};
    data.usb = {};
    data.program = program;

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
        'networkInterfaces.0.mac': mac,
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

const createW10 = async (req, res) => {
  try {
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });
    const identifyList = listCheck.map((i) => i.identify);

    let body = req.body;
    let result;
    // Creating a new document in the collection
    const id = body.info?.device;
    const serial = body.osInfo?.serial;
    const network = body.networkInterfaces.find((x) => {
      return x.default;
    });
    const mac = network.mac;
    const program = body.program;
    const violatedSoftwares = program.filter(
      (p) => identifyList.includes(p.appName) || identifyList.includes(p.DisplayName)
    );
    if (violatedSoftwares.length > 0) {
      body.softwareInfringement = true;
    }
    body.isOnline = true;
    delete body.info.device;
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
