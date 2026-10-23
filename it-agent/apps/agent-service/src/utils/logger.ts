/**
 * One JSON object per line on stdout/stderr. Under the Windows service host (WinSW) both streams
 * are written to the service log directory, so every line carries a timestamp, a level and an
 * event name that can be grepped. Never pass tokens or full config objects as fields.
 */
type Level = 'info' | 'warn' | 'error';

const write = (level: Level, event: string, fields: Record<string, unknown> = {}): void => {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
  if (level === 'error') process.stderr.write(line + '\n');
  else process.stdout.write(line + '\n');
};

export const log = {
  info: (event: string, fields?: Record<string, unknown>) => write('info', event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => write('warn', event, fields),
  error: (event: string, fields?: Record<string, unknown>) => write('error', event, fields),
};

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown error';
