module.exports = {
  apps: [
    {
      name: 'Monitor Device',
      script: 'server.js',
      watch: false,
      autorestart: true,
    },
  ],
};
