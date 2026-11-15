import { spawn, execFile, ChildProcess } from 'child_process';
import { randomUUID } from 'crypto';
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

export type CommandState =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'timed_out';

const TERMINAL_STATES: CommandState[] = ['completed', 'failed', 'cancelled', 'timed_out'];
export const isTerminalState = (s: CommandState): boolean => TERMINAL_STATES.includes(s);

export interface OutputChunk {
  seq: number;
  t: number; // epoch ms
  stream: 'stdout' | 'stderr';
  data: string;
}

export interface CommandSnapshot {
  commandId: string;
  cmd: string;
  state: CommandState;
  exitCode: number | null;
  truncated: boolean;
  startedAt: number;
  endedAt: number | null;
  error?: string;
}

interface CommandRecord extends CommandSnapshot {
  child?: ChildProcess;
  timer?: NodeJS.Timeout;
  gcTimer?: NodeJS.Timeout;
  chunks: OutputChunk[];
  bytes: number;
  seq: number;
  subscribers: Set<Subscriber>;
}

interface Subscriber {
  onChunk: (chunk: OutputChunk) => void;
  onEnd: (snapshot: CommandSnapshot) => void;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_CMD_LENGTH = 4_000;
const MAX_OUTPUT_BYTES = 1024 * 1024; // combined stdout+stderr buffer kept for replay
const RECORD_TTL_MS = 5 * 60_000; // keep a finished command around this long for late readers

const registry = new Map<string, CommandRecord>();

const clampTimeout = (timeout?: number): number => {
  const requested = Number(timeout);
  return Number.isFinite(requested)
    ? Math.min(Math.max(requested, 1000), MAX_TIMEOUT_MS)
    : DEFAULT_TIMEOUT_MS;
};

const isDirectory = (dir: string): boolean => {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

/** Throws CommandRejectedError on invalid input; returns the clamped timeout otherwise. */
const validate = ({ cmd, cwd, timeout }: ExecuteOptions): number => {
  if (typeof cmd !== 'string' || !cmd.trim() || cmd.length > MAX_CMD_LENGTH) {
    throw new CommandRejectedError(
      `cmd must be a non-empty string of at most ${MAX_CMD_LENGTH} characters`
    );
  }
  if (isBlockedCommand(cmd)) {
    throw new CommandRejectedError('Command is not allowed');
  }
  if (cwd != null && (typeof cwd !== 'string' || !path.isAbsolute(cwd) || !isDirectory(cwd))) {
    throw new CommandRejectedError('cwd must be an existing absolute directory');
  }
  return clampTimeout(timeout);
};

const snapshot = (rec: CommandRecord): CommandSnapshot => ({
  commandId: rec.commandId,
  cmd: rec.cmd,
  state: rec.state,
  exitCode: rec.exitCode,
  truncated: rec.truncated,
  startedAt: rec.startedAt,
  endedAt: rec.endedAt,
  error: rec.error,
});

const emitChunk = (rec: CommandRecord, stream: 'stdout' | 'stderr', text: string): void => {
  if (!text) return;
  // Bounded ring: once the buffer is full we stop keeping output for replay but
  // still forward live chunks to connected subscribers so a watcher is not starved.
  if (rec.bytes >= MAX_OUTPUT_BYTES) {
    rec.truncated = true;
  }
  const remaining = MAX_OUTPUT_BYTES - rec.bytes;
  const slice = remaining > 0 ? text.slice(0, remaining) : '';
  const chunk: OutputChunk = { seq: ++rec.seq, t: Date.now(), stream, data: text };
  if (slice) {
    rec.chunks.push({ ...chunk, data: slice });
    rec.bytes += slice.length;
    if (slice.length < text.length) rec.truncated = true;
  }
  rec.subscribers.forEach((s) => {
    try {
      s.onChunk(chunk);
    } catch {
      /* a broken subscriber must not break the command */
    }
  });
};

const finalize = (rec: CommandRecord, state: CommandState, exitCode: number | null, error?: string): void => {
  if (isTerminalState(rec.state)) return;
  rec.state = state;
  rec.exitCode = exitCode;
  rec.endedAt = Date.now();
  if (error) rec.error = error;
  if (rec.timer) clearTimeout(rec.timer);
  const snap = snapshot(rec);
  rec.subscribers.forEach((s) => {
    try {
      s.onEnd(snap);
    } catch {
      /* ignore */
    }
  });
  rec.subscribers.clear();
  rec.gcTimer = setTimeout(() => registry.delete(rec.commandId), RECORD_TTL_MS);
};

// child.kill() only ends cmd.exe; the command it started would keep running.
const killTree = (pid: number | undefined): void => {
  if (!pid) return;
  execFile('taskkill', ['/F', '/T', '/PID', String(pid)], { windowsHide: true }, () => undefined);
};

/**
 * Starts a command and returns its id immediately. Output is buffered (bounded) and streamed to
 * subscribers; the command runs through its lifecycle (running -> completed/failed/timed_out/cancelled).
 */
export const startCommand = ({ cmd, cwd, timeout }: ExecuteOptions): string => {
  const limit = validate({ cmd, cwd, timeout });
  const commandId = randomUUID();
  const rec: CommandRecord = {
    commandId,
    cmd,
    state: 'running',
    exitCode: null,
    truncated: false,
    startedAt: Date.now(),
    endedAt: null,
    chunks: [],
    bytes: 0,
    seq: 0,
    subscribers: new Set(),
  };
  registry.set(commandId, rec);

  // Same invocation Node uses for shell: true — /d skips AutoRun hooks, /s strips the outer quotes.
  const child = spawn('cmd.exe', ['/d', '/s', '/c', `"${cmd}"`], {
    cwd: cwd || process.cwd(),
    windowsHide: true,
    windowsVerbatimArguments: true,
  });
  rec.child = child;

  rec.timer = setTimeout(() => {
    if (isTerminalState(rec.state)) return;
    killTree(child.pid);
    finalize(rec, 'timed_out', null, `Command timeout after ${limit} ms`);
  }, limit);

  child.stdout.on('data', (data: Buffer) => emitChunk(rec, 'stdout', data.toString()));
  child.stderr.on('data', (data: Buffer) => emitChunk(rec, 'stderr', data.toString()));
  child.on('close', (code: number | null) => finalize(rec, 'completed', code));
  child.on('error', (err: Error) => finalize(rec, 'failed', null, err.message));

  return commandId;
};

export const getCommand = (commandId: string): CommandSnapshot | null => {
  const rec = registry.get(commandId);
  return rec ? snapshot(rec) : null;
};

export const cancelCommand = (commandId: string): boolean => {
  const rec = registry.get(commandId);
  if (!rec || isTerminalState(rec.state)) return false;
  killTree(rec.child?.pid);
  finalize(rec, 'cancelled', null, 'Command cancelled');
  return true;
};

/**
 * Replays buffered output from `fromSeq` then streams live output and the terminal event.
 * Returns an unsubscribe function. If the command is already finished, replays and ends synchronously.
 */
export const subscribeCommand = (
  commandId: string,
  fromSeq: number,
  onChunk: (chunk: OutputChunk) => void,
  onEnd: (snapshot: CommandSnapshot) => void
): (() => void) => {
  const rec = registry.get(commandId);
  if (!rec) {
    onEnd({
      commandId,
      cmd: '',
      state: 'failed',
      exitCode: null,
      truncated: false,
      startedAt: 0,
      endedAt: Date.now(),
      error: 'Unknown commandId',
    });
    return () => undefined;
  }
  // Replay what we already have beyond fromSeq.
  rec.chunks.filter((c) => c.seq > fromSeq).forEach((c) => onChunk(c));
  if (isTerminalState(rec.state)) {
    onEnd(snapshot(rec));
    return () => undefined;
  }
  const sub: Subscriber = { onChunk, onEnd };
  rec.subscribers.add(sub);
  return () => rec.subscribers.delete(sub);
};

/**
 * Backward-compatible one-shot execution for POST /hook/exec-cmd. Runs the command to completion
 * and resolves with the aggregated output. Validation failures reject with CommandRejectedError.
 */
export const executeCmd = (opts: ExecuteOptions): Promise<ExecuteResult> =>
  new Promise((resolve, reject) => {
    let commandId: string;
    try {
      commandId = startCommand(opts);
    } catch (err) {
      return reject(err);
    }
    let stdout = '';
    let stderr = '';
    subscribeCommand(
      commandId,
      0,
      (chunk) => {
        if (chunk.stream === 'stdout') stdout += chunk.data;
        else stderr += chunk.data;
      },
      (snap) => {
        if (snap.state === 'failed' || snap.state === 'timed_out') {
          return reject(new Error(snap.error || `Command ${snap.state}`));
        }
        resolve({ stdout, stderr, exitCode: snap.exitCode, truncated: snap.truncated });
      }
    );
  });

/**
 * Kiểm tra câu lệnh nằm trong danh sách cấm hay không. Chỉ chống nhầm lẫn, không phải
 * biên giới bảo mật (cmd.exe có nhiều cách viết tương đương); bảo vệ thật nằm ở route policy.
 */
const isBlockedCommand = (cmd: string): boolean => {
  const blacklist = ['format', 'shutdown', 'reboot', 'rm ', 'del /f', 'poweroff'];
  return blacklist.some((c) => cmd.toLowerCase().includes(c));
};
