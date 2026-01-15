const bytesToGB = (bytes) => {
  if (!bytes || isNaN(bytes)) return '';
  return (Number(bytes) / 1024 / 1024 / 1024).toFixed(2) + ' GB';
};

const getDefaultIp4 = (interfaces = []) => {
  const iface = interfaces.find((i) => i.default === true);
  return iface ? iface.ip4 : '';
};

module.exports = {
  bytesToGB,
  getDefaultIp4,
};
