import { formatGB } from './helpers';
const columnsCheckLicenses = [
  {
    title: 'No',
    dataIndex: 'no',
    key: 'no',
    width: 50,
  },
  {
    title: 'Dept',
    dataIndex: ['info', 'part', 'name'],
    key: ['info', 'part', 'name'],
  },
  {
    title: 'Fac',
    dataIndex: ['info', 'factory', 'name'],
    key: ['info', 'factory', 'name'],
  },
  {
    title: 'Username',
    dataIndex: ['info', 'username'],
    key: ['info', 'username'],
  },
  {
    title: 'IP',
    dataIndex: 'networkInterfaces',
    key: 'networkInterfaces',
    render: (data) => {
      // eslint-disable-next-line no-unused-vars
      const network = data.find((x) => {
        return x.default;
      });
      return network.ip4;
    },
  },
  {
    title: 'Type',
    dataIndex: ['osInfo', 'platform'],
    key: ['osInfo', 'platform'],
  },
  {
    title: 'Hostname',
    dataIndex: ['osInfo', 'hostname'],
    key: ['osInfo', 'hostname'],
  },
  {
    title: 'Serial number',
    dataIndex: ['osInfo', 'serial'],
    key: ['osInfo', 'serial'],
  },
  {
    title: 'MAC',
    dataIndex: 'networkInterfaces',
    key: 'networkInterfaces',
    render: (data) => {
      // eslint-disable-next-line no-unused-vars
      const network = data.find((x) => {
        return x.default;
      });
      return network.mac;
    },
  },
  {
    title: 'Hardware',
    children: [
      {
        title: 'Disk drive',
        children: [
          {
            title: 'Disk drive (GB)',
            dataIndex: 'diskLayout',
            key: 'diskLayout',
            render: (text) => {
              return dickDeviceDB(text);
            },
          },
          {
            title: 'Type',
            dataIndex: 'diskLayout',
            key: 'diskLayout',
            render: (text) => {
              return dickDeviceType(text);
            },
          },
        ],
      },
      {
        title: 'Memory',
        children: [
          {
            title: 'Ram (GB)',
            dataIndex: 'memLayout',
            key: 'memLayout',
            render: (text) => {
              return memoryDeviceDB(text);
            },
          },
          {
            title: 'Type',
            dataIndex: 'memLayout',
            key: 'memLayout',
            render: (text) => {
              return memoryDeviceType(text);
            },
          },
        ],
      },
    ],
  },
];

const dickDeviceDB = (data) => {
  let string = '';
  data.forEach((element) => {
    string += `${formatGB(element.size)} `;
  });
  return string;
};

const dickDeviceType = (data) => {
  let string = '';
  data.forEach((element) => {
    string += `${element.type} `;
  });
  return string;
};

const memoryDeviceDB = (data) => {
  let string = '';
  data.forEach((element) => {
    string += `${formatGB(element.size)} `;
  });
  return string;
};

const memoryDeviceType = (data) => {
  let string = '';
  data.forEach((element) => {
    string += `${element.type} `;
  });
  return string;
};

export default columnsCheckLicenses;
