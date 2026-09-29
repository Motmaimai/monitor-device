import { execSync } from 'child_process';

// Định nghĩa kiểu dữ liệu cho object chứa key-value thô từ slmgr.vbs
export type SlmgrRawData = Record<string, string>;

// Định nghĩa kiểu dữ liệu sau khi được clean / map keys
export type CleanedSlmgrData = Record<string, string>;

/**
 * Phân tích chuỗi output từ lệnh slmgr thành dạng Key-Value object
 */
const parseSlmgrOutput = (text: string): SlmgrRawData => {
  return text.split(/\r?\n/).reduce((acc: SlmgrRawData, line: string) => {
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match) {
      acc[match[1].trim()] = match[2].trim();
    }
    return acc;
  }, {});
};

/**
 * Thực thi lệnh lấy thông tin chi tiết bản quyền Windows qua slmgr.vbs
 */
export const getSlmgrInfo = (): SlmgrRawData | null => {
  try {
    const output = execSync('cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv', { 
      encoding: 'utf8' 
    });
    return parseSlmgrOutput(output);
  } catch {
    return null;
  }
};

/**
 * Chuẩn hóa và làm sạch dữ liệu slmgr để đưa vào payload gửi lên server
 */
export const cleanSlmgrJson = (raw: SlmgrRawData | null): CleanedSlmgrData => {
  if (!raw) return {};
  
  const map: Record<string, string> = {
    'Software licensing service version': 'serviceVersion',
    'Name': 'name',
    'Description': 'description',
    'Partial Product Key': 'keyLast5',
    'License Status': 'licenseStatus'
  };

  return Object.entries(raw).reduce((acc: CleanedSlmgrData, [k, v]) => {
    const key = map[k] || k.toLowerCase().replace(/\W+/g, '_');
    acc[key] = v;
    return acc;
  }, {});
};