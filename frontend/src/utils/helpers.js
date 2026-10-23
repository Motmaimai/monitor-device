import { Buffer } from 'buffer';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { isDeviceOnline } from './deviceStatus';

export function get(obj, key) {
  return key.split('.').reduce(function (o, x) {
    return o === undefined || o === null ? o : o[x];
  }, obj);
}

Object.byString = function (o, s) {
  s = s.replace(/\[(\w+)\]/g, '.$1'); // convert indexes to properties
  s = s.replace(/^\./, ''); // strip a leading dot
  let a = s.split('.');
  for (let i = 0, n = a.length; i < n; ++i) {
    let k = a[i];
    if (o !== null) {
      if (k in o) {
        o = o[k];
      } else {
        return;
      }
    } else {
      return;
    }
  }
  return o;
};

/* 
 To check only if a property exists, without getting its value. It similar get function.
*/
export function has(obj, key) {
  return key.split('.').every(function (x) {
    if (typeof obj !== 'object' || obj === null || x in obj === false)
      /// !x in obj or  x in obj === true *** if you find any bug
      return false;
    obj = obj[x];
    return true;
  });
}

/* 
 convert indexes to properties
*/
export function valueByString(obj, string, devider) {
  if (devider === undefined) {
    devider = '|';
  }
  return string
    .split(devider)
    .map(function (key) {
      return get(obj, key);
    })
    .join(' ');
}

/*
 Submit multi-part form using ajax.
*/
export function toFormData(form) {
  let formData = new FormData();
  const elements = form.querySelectorAll('input, select, textarea');
  for (let i = 0; i < elements.length; ++i) {
    const element = elements[i];
    const name = element.name;

    if (name && element.dataset.disabled !== 'true') {
      if (element.type === 'file') {
        const file = element.files[0];
        formData.append(name, file);
      } else {
        const value = element.value;
        if (value && value.trim()) {
          formData.append(name, value);
        }
      }
    }
  }

  return formData;
}

/*
 Format Date to display admin
*/
export function formatDate(param) {
  const date = new Date(param);
  let day = date.getDate().toString();
  let month = (date.getMonth() + 1).toString();
  const year = date.getFullYear();
  if (month.length < 2) month = `0${month}`;
  if (day.length < 2) day = `0${day}`;
  const fullDate = `${day}/${month}/${year}`;
  return fullDate;
}

export const isDate = function ({ date, format = 'YYYY-MM-DD' }) {
  if (typeof date == 'boolean') return false;
  if (typeof date == 'number') return false;
  if (dayjs(date, format).isValid()) return true;
  return false;
};
/*
 Format Datetime to display admin
*/
export function formatDatetime(param) {
  let time = new Date(param).toLocaleTimeString();
  return formatDate(param) + ' ' + time;
}

/*
  Regex to validate phone number format
*/
export const validatePhoneNumber = /^(?:[+\d()\-\s]+)$/;

/*
 Set object value in html
*/
export function bindValue(obj, parentElement) {
  parentElement.querySelectorAll('[data-property]').forEach((element) => {
    const type = element.dataset.type;
    let value = valueByString(obj, element.dataset.property);
    console.log({ type });
    switch (type) {
      case 'date':
        value = formatDate(value);
        break;

      case 'datetime':
        value = formatDatetime(value);
        break;

      case 'currency':
        value = value.toFixed(2).replace(/(\d)(?=(\d\d\d)+(?!\d))/g, '$1,');
        break;

      default:
        break;
    }
    element.innerHTML = value;
  });
}

export function formatSizeUnits(bytes) {
  if (bytes >= 1073741824) {
    bytes = (bytes / 1073741824).toFixed(2) + ' GB';
  } else if (bytes >= 1048576) {
    bytes = (bytes / 1048576).toFixed(2) + ' MB';
  } else if (bytes >= 1024) {
    bytes = (bytes / 1024).toFixed(2) + ' KB';
  } else if (bytes > 1) {
    bytes = bytes + ' bytes';
  } else if (bytes == 1) {
    bytes = bytes + ' byte';
  } else {
    bytes = '0 bytes';
  }
  return bytes;
}
export function formatGB(bytes) {
  if (bytes >= 1073741824) {
    bytes = (bytes / 1073741824).toFixed(2);
  } else {
    bytes = 0;
  }
  return bytes;
}
export function secondToHouse(second) {
  const hours = Math.floor(second / 3600);
  const minutes = Math.floor((second % 3600) / 60);
  return `${hours} hours : ${minutes} minutes`;
}

export function formatUptime(seconds) {
  const days = Math.floor(seconds / (24 * 3600));
  seconds %= 24 * 3600;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);

  return `${days}d ${hours}h ${minutes}m`;
}

export function timeTicksToHours(timeTicks) {
  // Convert TimeTicks to seconds
  const seconds = timeTicks / 100.0;
  const minutes = Math.floor((seconds % 3600) / 60);
  // Convert seconds to hours
  const hours = Math.round(seconds / 3600.0);
  return `${hours} hours : ${minutes} minutes`;
}

export function hexString(data) {
  // Convert array to hexadecimal string
  const hexString = data
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('-')
    .toUpperCase();
  return hexString;
}

export function arrayToString(data) {
  // Convert array to string
  const str = String.fromCharCode(...data);
  return str;
}

export function stringToGauge(data, string = '°C') {
  let array = String(data)
    .split('')
    .map((num) => {
      return Number(num);
    });

  let last = '';
  for (let i = 0; i < array.length; i++) {
    if (i < array.length - 1) {
      last += array[i];
    }
  }
  return `${last}.${array[array.length - 1]} ${string}`;
}

export function stringToNumber(data) {
  let array = String(data)
    .split('')
    .map((num) => {
      return Number(num);
    });

  let last = '';
  for (let i = 0; i < array.length; i++) {
    if (i < array.length - 1) {
      last += array[i];
    }
  }
  return parseFloat(`${last}.${array[array.length - 1]}`);
}

export function stringConnect(data, connect = '°C') {
  return `${data} ${connect}`;
}

export function timeToMinutes(data) {
  const minutes = data / (100 * 60);
  return `${minutes} minutes`;
}

export function switchReason(data) {
  switch (data) {
    case '1':
      return 'No events';
    case '2':
      return 'High line voltage';
    case '3':
      return 'Brownout';
    case '4':
      return 'Loss of mains power';
    case '5':
      return 'Small temporary power drop';
    case '6':
      return 'Large temporary power drop';
    case '7':
      return 'Small spike';
    case '8':
      return 'Large spike';
    case '9':
      return 'UPS self test';
    case '10':
      return 'Excessive input voltage fluctuation';
  }
}

// Kept for existing callers; the rule lives in utils/deviceStatus.js.
export function statusDevice(isOnline, lastSeen) {
  return isDeviceOnline(isOnline, lastSeen);
}

const setSummaryStyle = (cell, color) => {
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: color },
  };

  cell.font = { bold: true };

  cell.alignment = {
    horizontal: 'center',
    vertical: 'middle',
  };

  cell.border = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };
};

const formatLevelViolation = (levelViolation) => {
  switch (levelViolation) {
    case 'none':
      return '';
    case 'low_rick':
      return 'Thấp';
    case 'medium_rick':
      return 'Trung bình';
    case 'high_rick':
      return 'Cao';
    case 'critical':
      return 'Khẩn cấp';
    case 'undefined_rick':
      return 'Không xác định được';
    default:
      return '';
  }
};

const levelRowColorMap = {
  low_rick: 'FFFFFF00', // vàng nhạt
  medium_rick: 'FFFFC000', // cam nhạt
  high_rick: 'FFFF0000', // đỏ nhạt
  critical: 'FF92D050', // xanh lá nhạt
  undefined_rick: 'FF808080', // xám nhạt
};

const fillRowByLevel = (row, level) => {
  if (!level) return;
  const color = levelRowColorMap[level];
  if (!color) return;

  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: color },
    };
  });
};

const formatDevices = (devices = []) => {
  return devices.map((d) => `${d?.username} - ${d?.hostname} - ${d?.ip4}`).join('\n');
};

export const exportViolationReport = async (data, fileName = 'software-report') => {
  const formattedDate = new Date().toLocaleDateString('sv-SE').replaceAll('-', '.');

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('software');

  // ================= TITLE BLOCK =================
  ws.mergeCells('A1:F5');
  const titleCell = ws.getCell('A1');
  titleCell.value = `Kết quả kiểm tra chương trình vi phạm\nBộ phận : ${fileName}\nNgày kiểm tra: ${formattedDate}`;
  titleCell.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  };
  titleCell.font = { bold: true, size: 14 };

  // ================= SUMMARY RIGHT =================
  ws.getCell('G1').value = 'Thấp';
  ws.getCell('H1').value = { formula: `COUNTIF($H$8:$H${data.length + 10},G1)` };
  setSummaryStyle(ws.getCell('G1'), 'FFFFFF00');
  setSummaryStyle(ws.getCell('H1'), 'FFFFFFFF');

  ws.getCell('G2').value = 'Trung bình';
  ws.getCell('H2').value = { formula: `COUNTIF($H$8:$H${data.length + 10},G2)` };
  setSummaryStyle(ws.getCell('G2'), 'FFFFC000');
  setSummaryStyle(ws.getCell('H2'), 'FFFFFFFF');

  ws.getCell('G3').value = 'Cao';
  ws.getCell('H3').value = { formula: `COUNTIF($H$8:$H${data.length + 10},G3)` };
  setSummaryStyle(ws.getCell('G3'), 'FFFF0000');
  setSummaryStyle(ws.getCell('H3'), 'FFFFFFFF');

  ws.getCell('G4').value = 'Kiểm tra mục đích sử dung';
  ws.getCell('H4').value = { formula: `COUNTIF($H$8:$H${data.length + 10},G4)` };
  setSummaryStyle(ws.getCell('G4'), 'FF92D050');
  setSummaryStyle(ws.getCell('H4'), 'FFFFFFFF');

  ws.getCell('G5').value = 'Không xác định được';
  ws.getCell('H5').value = { formula: `COUNTIF($H$8:$H${data.length + 10},G5)` };
  setSummaryStyle(ws.getCell('G5'), 'FF808080');
  setSummaryStyle(ws.getCell('H5'), 'FFFFFFFF');

  // ================= WARNING =================
  ws.mergeCells('A6:F6');
  ws.getCell('A6').value =
    '⚠️ Riêng MS Windows + MS Office chưa xác định có vi phạm hay không, cần kiểm tra thêm.';

  // ================= HEADER =================
  const headerRow = ws.addRow([
    'STT',
    'Name',
    'Publisher',
    'RawName',
    'Version',
    'Count',
    'Devices',
    'Level of violation',
    'Note',
  ]);

  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF8BC34A' },
    };
    cell.font = { bold: true };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  // ================= DATA =================
  data.forEach((item, index) => {
    const row = ws.addRow([
      index + 1,
      item.name,
      item.publisher,
      item.rawName,
      item.version,
      item.devices?.length || 0,
      formatDevices(item.devices),
      formatLevelViolation(item.softwareCheck?.levelViolation),
      item.note || '',
    ]);

    // wrap text cho cột multi-line
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).alignment = { vertical: 'middle' };
    row.getCell(3).alignment = { vertical: 'middle' };
    row.getCell(4).alignment = { wrapText: true, vertical: 'middle' };
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(6).alignment = {
      wrapText: true,
      vertical: 'middle',
    };
    row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
    // ⭐⭐ QUAN TRỌNG: tô màu cả dòng
    fillRowByLevel(row, item.softwareCheck?.levelViolation);

    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
  });

  // ================= FILTER =================
  ws.autoFilter = {
    from: 'A7',
    to: 'H7',
  };

  // ================= WIDTH =================
  ws.columns = [
    { width: 6 },
    { width: 25 },
    { width: 25 },
    { width: 35 },
    { width: 10 },
    { width: 10 },
    { width: 35 },
    { width: 20 },
    { width: 20 },
  ];

  // ================= EXPORT =================
  const buf = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buf]), `${fileName}.xlsx`);
};

const formatDiskLayout = (data) => {
  if (Array.isArray(data)) {
    let html = [];
    data.forEach((element) => {
      html += `${formatSizeUnits(element.size)}\n`;
    });
    return html;
  }
  return null;
};

const formatDiskType = (data) => {
  if (Array.isArray(data)) {
    let html = [];
    data.forEach((element) => {
      html += `${element?.type} \n`;
    });
    return html;
  }
  return null;
};

const formatMemLayout = (data) => {
  if (Array.isArray(data)) {
    let html = [];
    data.forEach((element) => {
      html += `${formatSizeUnits(element.size)}\n`;
    });
    return html;
  }
  return null;
};

const formatMemType = (data) => {
  if (Array.isArray(data)) {
    let html = [];
    data.forEach((element) => {
      html += `${element.type} \n`;
    });
    return html;
  }
  return null;
};

export async function exportDevices(data, fileName = 'device_export') {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('device');

  // =====================
  // HEADER ROW 1
  // =====================
  ws.addRow([
    'Information',
    '',
    '',
    '',
    'Hardware',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'Software',
    'Windows',
    'Online',
  ]);

  // =====================
  // HEADER ROW 2
  // =====================
  ws.addRow([
    'Username',
    'Factory',
    'Part',
    'Version',
    'Type',
    'Hostname',
    'Ip4',
    'Mac',
    'Disk',
    '',
    'Memory',
    '',
    'Cpu',
    'Gateway',
    'Interface',
    'App Name',
    '',
    '',
  ]);

  // =====================
  // HEADER ROW 3
  // =====================
  ws.addRow([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'Size (GB)',
    'Type',
    'Size (GB)',
    'Type',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);

  // =====================
  // MERGE CELLS (QUAN TRỌNG)
  // =====================

  // Information
  ws.mergeCells('A1:D1');
  ws.mergeCells('A2:A3');
  ws.mergeCells('B2:B3');
  ws.mergeCells('C2:C3');
  ws.mergeCells('D2:D3');
  // Hardware
  ws.mergeCells('E1:O1');
  ws.mergeCells('E2:E3');
  ws.mergeCells('F2:F3');
  ws.mergeCells('G2:G3');
  ws.mergeCells('H2:H3');

  ws.mergeCells('M2:M3');
  ws.mergeCells('N2:N3');
  ws.mergeCells('O2:O3');
  // Disk
  ws.mergeCells('I2:J2');

  // Memory
  ws.mergeCells('K2:L2');

  // Software / Windows / Online
  ws.mergeCells('P1:P3');
  ws.mergeCells('Q1:Q3');
  ws.mergeCells('R1:R3');

  // Filter
  ws.autoFilter = {
    from: 'A2',
    to: 'H2',
  };
  // =====================
  // STYLE HEADER
  // =====================
  const GREEN_HEADER = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF8BC34A' }, // xanh lá giống ảnh
  };

  [1, 2, 3].forEach((rowNum) => {
    const row = ws.getRow(rowNum);
    row.height = 26;

    row.eachCell((cell) => {
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true,
      };

      cell.font = {
        bold: true,
        color: { argb: 'FF1F2937' }, // chữ đen đậm như hình
      };

      cell.fill = GREEN_HEADER;

      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
  });

  // =====================
  // ADD DATA
  // =====================
  data.forEach((item, index) => {
    const net = item.networkInterfaces?.find((i) => i.default);
    const row = ws.addRow([
      item.info?.username || '',
      item.info?.factory?.name || '',
      item.info?.part?.name || '',
      item.info?.version || '',
      item.chassis?.type || '',
      item.osInfo?.hostname || '',
      net?.ip4 || '',
      net?.mac || '',
      formatDiskLayout(item.diskLayout),
      formatDiskType(item.diskLayout),
      formatMemLayout(item.memLayout),
      formatMemType(item.memLayout),
      item.cpu?.brand,
      item.networkGatewayDefault,
      item.networkInterfaceDefault,
      '',
      item.osInfo?.distro,
      isDeviceOnline(item.isOnline, item.lastSeen) ? 'Online' : 'Offline',
    ]);

    // style từng row
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', wrapText: true };

      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
  });

  // =====================
  // AUTO WIDTH
  // =====================
  ws.columns.forEach((col) => {
    col.width = 18;
  });

  // =====================
  // EXPORT FILE
  // =====================
  const buffer = await wb.xlsx.writeBuffer();

  saveAs(new Blob([buffer]), `${fileName}_${Date.now()}.xlsx`);
}
