import { Buffer } from 'buffer';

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

export function statusDevice(isOnline, lastSeen, timeoutMinutes = 10) {
  if (isOnline) {
    const diff = Date.now() - new Date(lastSeen).getTime();
    return diff <= timeoutMinutes * 60 * 1000;
  }
  return isOnline;
}
