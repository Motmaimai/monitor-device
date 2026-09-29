const Service = require('node-windows').Service;
const path = require('path');

// Cấu hình Windows Service cho agent-service
const svc = new Service({
  name: 'ITAgentBackgroundService',
  description: 'IT Management Agent Background Windows Service',
  script: path.join(__dirname, '../../apps/agent-service/dist/index.js'),
  nodeOptions: [
    '--max-old-space-size=256'
  ],
  env: [
    {
      name: "NODE_ENV",
      value: "production"
    }
  ]
});

svc.on('install', function() {
  console.log('[Service] Đã cài đặt thành công Windows Service!');
  svc.start();
});

svc.on('alreadyinstalled', function() {
  console.log('[Service] Windows Service đã tồn tại từ trước.');
  svc.start();
});

svc.on('uninstall', function() {
  console.log('[Service] Đã gỡ bỏ Windows Service.');
});

if (process.argv[2] === 'uninstall') {
  svc.uninstall();
} else {
  svc.install();
}