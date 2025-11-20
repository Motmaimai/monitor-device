const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const express = require('express');
const cors = require('cors');
const app = express();
const notifier = require("node-notifier");
const path = require("path");
const axios = require('axios');
const { writeConfig, readConfig } = require('./config');

app.use(cors());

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
        let device = {
            ...system,
            program: apps,
            info: info
        }
     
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
            res.status(200).json({
                result : 'Update information fail !!',
                success: false,
                message: 'Update information fail !!',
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
    si.get(obj)
    .then(system => {
        let config = readConfig();
         getInstalledApps().then(apps => {
            let info = {
                ...system,
                program     :   apps,
                info        :   config
            }
            res.status(200).json({
                result : info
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

// Start the server
module.exports = { 
    app
}