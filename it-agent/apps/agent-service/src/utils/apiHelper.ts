import axios, { AxiosResponse } from 'axios';
import { Request, Response, NextFunction, RequestHandler } from 'express';
import { readConfig, isServerUrl } from '../config/agentConfig';
import { publish } from '../api/events';
import { NotSupportedError } from '../services/systemService';
import { CommandRejectedError } from './cmdExecutor';
import { log, errorMessage } from './logger';

// Inventory payloads (installed programs, services) can be large on slow links.
const BACKEND_TIMEOUT_MS = 60_000;

/** Request input failed validation → 400. */
export class ValidationError extends Error {}

const serverUrl = (url: string): string => {
  const config = readConfig();
  if (!isServerUrl(config?.server)) throw new Error('Server address is not configured');
  return `${config!.server!.replace(/\/+$/, '')}/${url}`;
};

export const apiGet = async <T = any>(url: string): Promise<AxiosResponse<T>> =>
  axios.get<T>(serverUrl(url), { timeout: BACKEND_TIMEOUT_MS });

export const apiPost = async <T = any>(url: string, data?: any): Promise<AxiosResponse<T>> =>
  axios.post<T>(serverUrl(url), data, { timeout: BACKEND_TIMEOUT_MS, maxBodyLength: Infinity });

const statusFor = (err: unknown): number => {
  if (err instanceof ValidationError || err instanceof CommandRejectedError) return 400;
  if (err instanceof NotSupportedError) return 501;
  if (axios.isAxiosError(err)) return 502;
  return 500;
};

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any> | void
): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch((err: unknown) => {
      const status = statusFor(err);
      const message =
        status === 502 ? `Server request failed: ${errorMessage(err)}` : errorMessage(err) || 'Internal Server Error';
      log.error('api.request_failed', { path: req.path, status, error: message });
      if (res.headersSent) return;
      res.status(status).json({
        success: false,
        result: null,
        message,
        error: status === 501 ? 'NOT_SUPPORTED' : status === 400 ? 'VALIDATION_FAILED' : 'OPERATION_FAILED',
      });
    });
  };
};

/**
 * Shows a message to the logged-in user(s). The service runs in session 0 and cannot display
 * anything itself, so the desktop app in each session receives the event and shows it.
 * Returns the number of desktop sessions it reached.
 */
export const notifyUser = (message: string, title = 'Cảnh báo phần mềm vi phạm'): number =>
  publish({ type: 'notification', title, message });
