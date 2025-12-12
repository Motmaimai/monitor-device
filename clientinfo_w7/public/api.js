const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const express = require('express');
const cors = require('cors');
const app = express();
const notifier = require("node-notifier");
const path = require("path");
const axios = require('axios');
const { writeConfig, readConfig } = require('./config');
const { exec, execSync } = require("child_process");

app.use(cors());

const paths = [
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

const showWinNotification = (message) => {
  notifier.notify({
    title: "Cảnh báo phần mềm vi phạm",
    message: message,
    icon: path.join(__dirname, 'logo192.png'),
    sound: true,
    wait: false,
    timeout: 5,
  });
}
const handleGetApi = (url) => {
    const config = readConfig();
    return axios.get(`${config?.server}/${url}`);
}

const handlePostApi = (url, data = null) => {
    const config = readConfig();
    return axios.post(`${config?.server}/${url}`, data);
}

// Middleware to parse JSON request bodies
app.use(express.json());

// Define a basic routeA
app.get('/ping', (req, res) => {
    res.send('Hello from your REST API!');
});

app.get('/config', (req, res) => {
    const config = readConfig();
    res.status(200).json({
        result : config
    });
})

app.get('/client-password', async (req, res) => {
    const url = 'api-public/setting/readBySettingKey/client_password';
    handleGetApi(url).then((response) => {
        const result = response.data.result;
        res.status(200).json({
            result : result,
            success: true,
            message: 'Required client password success !',
        });
    })
});

app.post('/information', (req, res) => {
    const config = readConfig();
    let info = {
        ...config,
        ...req.body
    }
    writeConfig(info);
    si.get(obj)
    .then(system => {
        getInstalledApps().then(apps => {
            getOfficeProducts().then(office => {
                let device = {
                    ...system,
                    program: apps,
                    info: info,
                    office: office,
                    windowsKey: cleanSlmgrJson(getSlmgrInfo())
                }
                
                console.log(device);
                
                handlePostApi('api-public/device/create', device).then((response) => {
                    if (response.data.success) {
                        let history = {
                            ...device,
                            device: response.data.result._id
                        }
                        writeConfig({
                            device: response.data.result._id
                        });
                        
                        handlePostApi('api-public/device-history/create', history).then((response) => {
                            res.status(200).json({
                                result : 'Update information success !!',
                                success: true,
                                message: 'Update information success !!',
                            });
                        }).catch((error) => {
                            res.status(500).json({
                                result : 'Update information fail !!',
                                success: false,
                                message: 'Update information fail !!',
                            });
                        });
                        
                    }
                }).catch((error) => {
                    res.status(500).json({
                        result : 'Update information fail !!',
                        success: false,
                        message: 'Update information fail !!',
                    });
                });
            });
        })
    })
});

app.get('/factory', (req, res) => {
    handleGetApi('api-public/factory/listAll').then((response) => {
        const result = response.data.result;
        res.status(200).json({
            result : result,
            success: true,
            message: 'Required factory info success !',
        });
    })
});

app.get('/part', (req, res) => {
    handleGetApi('api-public/part/listAll').then((response) => {
        const result = response.data.result;
         res.status(200).json({
            result : result
        });
    })
});

app.post('/system', (req, res) => {
    const obj = req.body;
    si.get(obj)
    .then(system => {
        res.status(200).json({
            result : system
        });
    })
});

app.get('/systeminformation', (req, res) => {
    si.get(obj)
    .then(system => {
        res.status(200).json({
            result : system
        });
    })
});

app.get('/installed-apps', (req, res) => {
    getInstalledApps().then(apps => {
        res.status(200).json({
            result : apps
        });
    });
});

app.get('/tracking', (req, res) => {
    let config = readConfig();
    si.get(obj)
    .then(system => {
         getInstalledApps().then(apps => {
            getOfficeProducts().then(office => {
                let info = {
                    ...system,
                    program     :   apps,
                    info        :   config,
                    office      :   office,
                    windowsKey  :   cleanSlmgrJson(getSlmgrInfo())
                }
                res.status(200).json({
                    result : info
                });
            });
        });
        
    })
})

app.post('/hook/violation', (req, res) => {
    const { message } = req.body;
    console.log("⚠️ Nhận cảnh báo từ server:", message);
    showWinNotification(message);
    res.json({ status: "ok" });
});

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

    let pending = paths.length;
    paths.forEach(path => {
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

// Start the server
module.exports = { 
    app
}