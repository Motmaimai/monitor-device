// All of the Node.js APIs are available in the preload process.
// It has the same sandbox as a Chrome extension.
const {
  contextBridge,
  ipcRenderer
} = require("electron");
const axios = require('axios');
const si = require('systeminformation');
const cron = require('node-cron');
const {
  getInstalledApps
} = require('get-installed-apps');
const {
  readConfig, 
  writeConfig
} = require('./helpers')
const config = readConfig();
const {
  app
} = require('./api');
const port = 1234;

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
        getInstalledApps().then(apps => {
          let info = {
            ...system,
            program: apps,
            info: config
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
      }).catch((error) => {});
  }
}

const taskAutoUpdate = cron.schedule('0,30 * * * *', () => {
  console.log('Running a task update information');
  updateInformation();
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
  information();
  updateInformation();
  taskAutoUpdate.start();
});

// As an example, here we use the exposeInMainWorld API to expose the browsers
// and node versions to the main window.
// They'll be accessible at "window.versions".
process.once("loaded", () => {
    contextBridge.exposeInMainWorld("versions", process.versions);
});