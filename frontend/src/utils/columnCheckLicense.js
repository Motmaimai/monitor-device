import { formatGB } from './helpers';
const columnsCheckLicenses = [
  // {
  //   title: 'No',
  //   dataIndex: 'no',
  //   key: 'no',
  //   width: 50,
  // },
  // {
  //   title: 'Dept',
  //   dataIndex: 'dept',
  //   key: 'dept',
  // },
  // {
  //   title: 'Fac',
  //   dataIndex: 'fac',
  //   key: 'fac',
  // },
  // {
  //   title: 'Line',
  //   dataIndex: 'line',
  //   key: 'line',
  // },
  // {
  //   title: 'User',
  //   dataIndex: 'user',
  //   key: 'user',
  // },
  // {
  //   title: 'IP',
  //   dataIndex: 'ip4',
  //   key: 'ip4',
  // },
  // {
  //   title: 'Type',
  //   dataIndex: ['os', 'platform'],
  //   key: ['os', 'platform'],
  // },
  // {
  //   title: 'Hostname',
  //   dataIndex: ['os', 'hostname'],
  //   key: ['os', 'hostname'],
  // },
  // {
  //   title: 'Serial number',
  //   dataIndex: ['os', 'serial'],
  //   key: ['os', 'serial'],
  // },
  // {
  //   title: 'MAC',
  //   dataIndex: 'mac',
  //   key: 'mac',
  // },
  // {
  //   title: 'Hardware',
  //   children: [
  //     {
  //       title: 'Disk drive',
  //       children: [
  //         {
  //           title: 'Disk drive (GB)',
  //           dataIndex: 'disk',
  //           key: 'disk',
  //           render: (text) => {
  //             return dickDeviceDB(text);
  //           },
  //         },
  //         {
  //           title: 'Type',
  //           dataIndex: 'disk',
  //           key: 'disk',
  //           render: (text) => {
  //             return dickDeviceType(text);
  //           },
  //         },
  //       ],
  //     },
  //     {
  //       title: 'Memory',
  //       children: [
  //         {
  //           title: 'Ram (GB)',
  //           dataIndex: 'memory',
  //           key: 'memory',
  //           render: (text) => {
  //             return memoryDeviceDB(text);
  //           },
  //         },
  //         {
  //           title: 'Type',
  //           dataIndex: 'memory',
  //           key: 'memory',
  //           render: (text) => {
  //             return memoryDeviceType(text);
  //           },
  //         },
  //       ],
  //     },
  //   ],
  // },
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
