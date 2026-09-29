import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import pjson from '../../package.json'; 

// Định nghĩa kiểu dữ liệu cho cấu hình hệ thống
export interface AgentConfig {
  server?: string;
  version?: string;
  device?: string;
  username?: string;
  factory?: string;
  part?: string;
  lockSetting?: boolean;
  lockUSB?: boolean;
  lockNetwork?: boolean;
  lockBluetooth?: boolean;
  lockInstall?: boolean;
  lockTaskMgr?: boolean;
  lastOfficeScan?: number;
  lastLicenseScan?: number;
  lastInventoryHash?: string;
  lastInventoryAt?: number;
  updatedAt?: string;
  [key: string]: any;
}

export const getConfigPath = (): string | null => {
  try {
    const folder = app.getPath('userData');
    return path.join(folder, 'config.json');
  } catch (err: any) {
    console.error('getConfigPath error:', err.message);
    return null;
  }
};

export const readConfig = (): AgentConfig | null => {
  try {
    const configFile = getConfigPath();
    if (!configFile) return null;

    if (!fs.existsSync(configFile)) {
      return {};
    }

    const raw = fs.readFileSync(configFile, 'utf8');
    if (!raw) return {};

    return JSON.parse(raw) as AgentConfig;
  } catch (err: any) {
    console.error('❌ Read config error:', err.message);
    return null;
  }
};

export const writeConfig = (data: Partial<AgentConfig> = {}): boolean => {
  try {
    const configFile = getConfigPath();
    if (!configFile) return false;

    const oldConfig = readConfig();

    // ❗ Nếu đọc lỗi → không ghi đè
    if (oldConfig === null) {
      console.error('❌ Skip writeConfig vì readConfig lỗi');
      return false;
    }

    const newConfig: AgentConfig = {
      ...oldConfig,
      ...data,
      updatedAt: new Date().toISOString(),
    };

    // backup trước khi ghi
    if (fs.existsSync(configFile)) {
      try {
        fs.copyFileSync(configFile, configFile + '.bak');
      } catch (e: any) {
        console.warn('⚠️ Backup config failed:', e.message);
      }
    }

    // ✅ ghi file an toàn (atomic write)
    const tempFile = configFile + '.tmp';

    fs.writeFileSync(
      tempFile,
      JSON.stringify(newConfig, null, 2),
      'utf8'
    );

    fs.renameSync(tempFile, configFile);

    return true;
  } catch (err: any) {
    console.error('❌ Write config error:', err.message);
    return false;
  }
};

// Khởi tạo config (KHÔNG overwrite)
export const init = (): void => {
  try {
    const current = readConfig();

    // nếu đọc lỗi → không làm gì
    if (current === null) {
      console.error('❌ Init skipped vì readConfig lỗi');
      return;
    }

    // nếu chưa có file → tạo mới với default
    if (Object.keys(current).length === 0) {
      writeConfig({
        server: 'http://100.100.155.248:8000',
        version: pjson.version,
      });
      return;
    }

    // nếu thiếu server → bổ sung
    if (!current.server) {
      writeConfig({
        server: 'http://100.100.155.248:8000',
      });
    }

    // update version nếu khác (KHÔNG đụng config khác)
    if (current.version !== pjson.version) {
      writeConfig({
        version: pjson.version,
      });
    }
  } catch (err: any) {
    console.error('❌ init config failed:', err.message);
  }
};