module.exports = {
  apps: [
    {
      name: 'Monitor Device API',
      script: 'server.js',
      watch: false,
      autorestart: true,
    },
  ],
};
