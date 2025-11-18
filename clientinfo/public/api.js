const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const express = require('express');
const cors = require('cors');
const app = express();
const { readConfig } = require('./helpers')
const notifier = require("node-notifier");
const path = require("path");

const corsOptions = {
  origin: 'http://localhost', // Replace with your frontend URL
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  credentials: true, // If you need to send cookies with CORS requests
  optionsSuccessStatus: 204 // Some legacy browsers (IE11, various SmartTVs) choke on 200
};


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