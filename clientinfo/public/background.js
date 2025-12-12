
const axios = require('axios');
const si = require('systeminformation');
const cron = require('node-cron');
const { exec, execSync } = require("child_process");
const {
  getInstalledApps
} = require('get-installed-apps');
const { readConfig, writeConfig, init } = require('./config');

const config = readConfig();
const {
  app,
} = require('./api');

const port = 1234;

const osppPaths = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office14\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office12\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

const obj = {
  cpu: '*',
  cpuCache: '*',
  mem: '*',
  memLayout: '*',
  graphics: 'controllers, displays',
  battery: '*',
  osInfo: '*',
  uuid: '*',
  versions: '*',
  diskLayout: '*',
  networkInterfaces: '*',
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
  usb: '*'
}

const handleGetApi = (url) => {
  return axios.get(`${config?.server}/${url}`);
}

const handlePostApi = (url, data = null) => {
  return axios.post(`${config?.server}/${url}`, data);
}

const updateInformation = () => {
  si.networkInterfaces()
  .then(data => {
      data.forEach(iface => {
        if (iface.default) {
          handleGetApi(`api-public/device/update-info-agent/${iface.mac}`).then((response) => {
            const info = response.data.result?.info;
            writeConfig({
              username:info?.username,
              factory:info?.factory?._id,
              part:info?.part?._id
            });
          });
        }
      });
  })
  .catch(error => console.error(error));
}

const information = () => {
  if (config.username && config.factory && config.part && config.version) {
    si.get(obj)
      .then(system => {
          getOfficeProducts().then(officeKey => {
            getInstalledApps().then(apps => {
              let info = {
                ...system,
                program: apps,
                info: config,
                office: officeKey,
                windowsKey: cleanSlmgrJson(getSlmgrInfo())
              }
              
              handlePostApi('api-public/device/create', info).then((response) => {
                if (response.data.success) {
                  let history = {
                    ...info,
                    device: response.data.result._id
                  }
                  writeConfig({
                    device: response.data.result._id
                  });
                  handlePostApi('api-public/device-history/create', history).then((response) => {}).catch((error) => {});
                }
              }).catch((error) => {});
            })
          });
        
      }).catch((error) => {});
  }
}

const parseOfficeInfo = (output) => {
  const products = [];
  
  const blocks = output.split(/---------------------------------------/g);
  
  blocks.forEach(block => {
    const nameMatch = block.match(/LICENSE NAME:\s*(.*)/i);
    const keyMatch = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);

    if (nameMatch) {
      products.push({
        productName: nameMatch[1].trim(),   // Office16Standard, Office16ProPlus...
        last5Key: keyMatch ? keyMatch[1] : null
      });
    }
  });

  return products;
}

const getOfficeProducts = () => {
  return new Promise(resolve => {
    let result = [];

    let pending = osppPaths.length;
    osppPaths.forEach(path => {
      exec(`cscript //nologo ${path} /dstatus`, (err, stdout) => {
        pending--;

        if (!err && stdout) {
          const products = parseOfficeInfo(stdout);
          result = result.concat(products);
        }

        if (pending === 0) {
          resolve(result);
        }
      });
    });
  });
}

const getSlmgrInfo = () => {
  try {
    // Chạy slmgr /dlv
    const output = execSync(
      `cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`,
      { encoding: "utf8" }
    );

    return parseSlmgrOutput(output);

  } catch (err) {
    console.error("Error:", err.message);
    return null;
  }
}

// =============== PARSE FUNCTION ===============
const parseSlmgrOutput = (text) => {
  const lines = text.split(/\r?\n/);

  const json = {};

  lines.forEach(line => {
    // Format: Key: Value
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match) {
      const key = match[1].trim().replace(" ").replace(" ").replace(" ");
      const value = match[2].trim();
      json[key] = value;
    }
  });

  return json;
}

const cleanSlmgrJson = (rawJson) => {
  const mapKeys = {
    "Software licensing service version": "serviceVersion",
    "Name": "name",
    "Description": "description",
    "Activation ID": "activationId",
    "Application ID": "applicationId",
    "Extended PID": "extendedPid",
    "Product Key Channel": "productKeyChannel",
    "Installation ID": "installationId",
    "Use License URL": "licenseUrl",
    "Validation URL": "validationUrl",
    "Partial Product Key": "keyLast5",
    "License Status": "licenseStatus",
    "Remaining Windows rearm count": "windowsRearm",
    "Remaining SKU rearm count": "skuRearm",
    "Trusted time": "trustedTime"
  };

  const cleaned = {};

  for (const uglyKey in rawJson) {
    // 1. Remove 'undefined'
    const prettyKey = uglyKey.replace(/undefined/g, "").trim();

    if (mapKeys[prettyKey]) {
      cleaned[mapKeys[prettyKey]] = rawJson[uglyKey];
    } else {
      // fallback if key not mapped
      const shortKey = prettyKey
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

      cleaned[shortKey] = rawJson[uglyKey];
    }
  }

  return cleaned;
}

const taskAutoUpdate = cron.schedule('0,30 * * * *', () => {
  console.log('Running a task update information');
  updateInformation();
});

app.listen(port, () => {
  init();
  updateInformation();
  information();
  taskAutoUpdate.start();
  console.log(`Server running at http://localhost:${port}`);
});
