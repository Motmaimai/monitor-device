import { spawn } from 'child_process';

export interface ExecuteOptions {
  cmd: string;
  cwd?: string;
  timeout?: number;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

/**
 * Thực thi câu lệnh CMD an toàn với cơ chế timeout và kiểm tra blacklist
 */
export const executeCmd = ({ cmd, cwd, timeout = 20000 }: ExecuteOptions): Promise<ExecuteResult> => {
  return new Promise((resolve, reject) => {
    if (isBlockedCommand(cmd)) {
      return reject(new Error("Command is not allowed"));
    }

    const child = spawn("cmd.exe", ["/c", cmd], {
      cwd: cwd || process.cwd(),
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Command timeout"));
    }, timeout);

    child.stdout.on("data", (data: Buffer) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });

    child.on("close", (code: number | null) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode: code,
      });
    });

    child.on("error", (err: Error) => {
      clearTimeout(timer);
      reject(err);
    });
  });
};

/**
 * Kiểm tra câu lệnh nằm trong danh sách cấm hay không
 */
const isBlockedCommand = (cmd: string): boolean => {
  const blacklist = [
    "format",
    "shutdown",
    "reboot",
    "rm ",
    "del /f",
    "poweroff",
  ];
  return blacklist.some((c) => cmd.toLowerCase().includes(c));
};