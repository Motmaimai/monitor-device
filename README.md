
# Monitor devices 

Is a project to monitor device and system viewer

## System Analysis

[Documentation](./docs/system_analysis.pptx)

## Development

Run the project on the development environment
- Nodejs Version 20.9.0

```bash
npm i --force
```

```bash
	cd backend
	npm run dev
```

```bash
	cd frontend
	npm run dev
```

Struct project

```bash
	monitor-app
		backend
		
		frontend
		
		client-monitor
```

## API Client

#### Get ping

```http
  GET /ping
```
## Response Example
```string
Hello from your REST API!
```

#### Get config

```http
  GET /config
```
## Response Example
```json
{
	"server":"http://192.168.160.3:8003",
	"version":"1.0.4",
	"username":"Trọng Nhất",
	"factory":"66e3e4a16b667f0fbea534bf",
	"part":"66e3e4aa6b667f0fbea534d0",
	"device":"690190bc41ac4610f49b2898"
}
```

#### Get systeminformation

```http
  GET /systeminformation
```
## Response Example
```json
{
  "cpu": "*",
  "cpuCache": "*",
  "mem": "*",
  "memLayout": "*",
  "graphics": "*",,
  "battery": "*",
  "osInfo": "*",
  "uuid": "*",
  "versions": "*",
  "diskLayout": "*",
  "networkInterfaces": "*",
  "networkGatewayDefault": "*",
  "networkInterfaceDefault": "*",
  "wifiNetworks": "*",
  "system": "*",
  "bios": "*",
  "baseboard": "*",
  "chassis": "*",
  "audio": "*",
  "bluetoothDevices": "*",
  "printer": "*",
  "usb": "*"
}
```

#### Get installed apps

```http
  GET /installed-apps
```
## Response Example
```json
[
  {
    "appIdentifier": "{771FD6B0-FA20-440A-A002-3B3BAC16DC50}_is1",
    "DisplayName": "Microsoft Visual Studio Code (User)",
    "appName": "Microsoft Visual Studio Code (User)",
    "DisplayIcon": "D:\\software\\Microsoft VS Code\\Code.exe",
    "UninstallString": "D:\\software\\Microsoft VS Code\\unins000.exe",
    "QuietUninstallString": "D:\\software\\Microsoft VS Code\\unins000.exe",
    "DisplayVersion": "1.80.0",
    "appVersion": "1.80.0",
    "Publisher": "Microsoft Corporation",
    "appPublisher": "Microsoft Corporation",
    "URLInfoAbout": "https://code.visualstudio.com/",
    "HelpLink": "https://code.visualstudio.com/",
    "URLUpdateInfo": "https://code.visualstudio.com/",
    "NoModify": "0x1",
    "NoRepair": "0x1",
    "InstallDate": "20230709",
    "appInstallDate": "20230709",
    "MajorVersion": "0x1",
    "MinorVersion": "0x50",
    "VersionMajor": "0x1",
    "VersionMinor": "0x50",
    "EstimatedSize": "0x55f14"
  }
]
```

#### Get tracking

```http
  GET /tracking
```
## Response Example
```json
{
  "cpu": "*",
  "cpuCache": "*",
  "mem": "*",
  "memLayout": "*",
  "graphics": "*",,
  "battery": "*",
  "osInfo": "*",
  "uuid": "*",
  "versions": "*",
  "diskLayout": "*",
  "networkInterfaces": "*",
  "networkGatewayDefault": "*",
  "networkInterfaceDefault": "*",
  "wifiNetworks": "*",
  "system": "*",
  "bios": "*",
  "baseboard": "*",
  "chassis": "*",
  "audio": "*",
  "bluetoothDevices": "*",
  "printer": "*",
  "usb": "*",
  "program": "*"
}
```

Takes two numbers and returns the sum.

## Features

- Track hardware and software information on client devices
- Track hardware and software changes under other machines
- Tracks hardware and software information history of client devices
- Check the installed software is in the copyright checklist
- Check the installed software is in the copyright checklist
- Check all the applications installed on the devices, the number of devices that have that application installed
- Block access setting, control panel, task manager, usb port

## Expected
- Block internet device
- Remove control

# Screenshots
## Client info tool
![1](./screenshot/client_tool.png)
## Admin manager
![2](./screenshot/home_page.png)
### Device page
![3](./screenshot/device_page.png)
![4](./screenshot/device_monitor.png)
![5](./screenshot/device_history.png)
![6](./screenshot/info_change_device.png)
### Software page
![7](./screenshot/sofrware_deive.png)
### Office page
![8](./screenshot/office_device.png)
### Windows page
![9](./screenshot/windows_device.png)
### Account page
![10](./screenshot/account_page.png)
### Audi log page
![11](./screenshot/audit_log_page.png)