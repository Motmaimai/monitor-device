import { spawn, execFile } from 'child_process';
import fs from 'fs';
import path from 'path';

export interface ExecuteOptions {
  cmd: string;
  cwd?: string;
  timeout?: number;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  truncated?: boolean;
}

export class CommandRejectedError extends Error {}

const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_CMD_LENGTH = 4_000;
const MAX_OUTPUT_BYTES = 1024 * 1024; // per stream

/**
 * Runs a command line through cmd.exe for the web console (POST /hook/exec-cmd).
 *
 * This is remote command execution as the service account by design; what protects it is the
 * route policy (backend server only). The blacklist below only prevents accidents, it is not a
 * security boundary: cmd.exe offers many equivalent spellings.
 */
export const executeCmd = ({ cmd, cwd, timeout = DEFAULT_TIMEOUT_MS }: ExecuteOptions): Promise<ExecuteResult> => {
  return new Promise((resolve, reject) => {
    if (typeof cmd !== 'string' || !cmd.trim() || cmd.length > MAX_CMD_LENGTH) {
      return reject(new CommandRejectedError(`cmd must be a non-empty string of at most ${MAX_CMD_LENGTH} characters`));
    }
    if (isBlockedCommand(cmd)) {
      return reject(new CommandRejectedError('Command is not allowed'));
    }
    if (cwd != null && (typeof cwd !== 'string' || !path.isAbsolute(cwd) || !isDirectory(cwd))) {
      return reject(new CommandRejectedError('cwd must be an existing absolute directory'));
    }
    const requested = Number(timeout);
    const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1000), MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;

    // Same invocation Node uses for shell: true — /d skips AutoRun hooks, /s strips the outer quotes.
    const child = spawn('cmd.exe', ['/d', '/s', '/c', `"${cmd}"`], {
      cwd: cwd || process.cwd(),
      windowsHide: true,
      windowsVerbatimArguments: true,
    });

    let stdout = '';
    let stderr = '';
    let truncated = false;
    let settled = false;

    const append = (current: string, data: Buffer): string => {
      if (current.length >= MAX_OUTPUT_BYTES) {
        truncated = true;
        return current;
      }
      return current + data.toString().slice(0, MAX_OUTPUT_BYTES - current.length);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killTree(child.pid);
      reject(new Error(`Command timeout after ${limit} ms`));
    }, limit);

    child.stdout.on('data', (data: Buffer) => {
      stdout = append(stdout, data);
    });

    child.stderr.on('data', (data: Buffer) => {
      stderr = append(stderr, data);
    });

    child.on('close', (code: number | null) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      resolve({ stdout, stderr, exitCode: code, truncated });
    });

    child.on('error', (err: Error) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
};

// child.kill() only ends cmd.exe; the command it started would keep running.
const killTree = (pid: number | undefined): void => {
  if (!pid) return;
  execFile('taskkill', ['/F', '/T', '/PID', String(pid)], { windowsHide: true }, () => undefined);
};

const isDirectory = (dir: string): boolean => {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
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
