import axios, { AxiosResponse } from 'axios';
import { Request, Response, NextFunction, RequestHandler } from 'express';
import notifier from 'node-notifier';
import path from 'path';
import { readConfig } from '../config/agentConfig';

export const apiGet = async <T = any>(url: string): Promise<AxiosResponse<T>> => {
  const config = readConfig();
  return axios.get<T>(`${config?.server}/${url}`);
};

export const apiPost = async <T = any>(url: string, data?: any): Promise<AxiosResponse<T>> => {
  const config = readConfig();
  return axios.post<T>(`${config?.server}/${url}`, data);
};

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any> | void
): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch((err: any) => {
      console.error(`[API Error] ${req.url}:`, err.message);
      res.status(500).json({
        success: false,
        result: null,
        message: err.message || "Internal Server Error",
        error: err.toString()
      });
    });
  };
};

export const showWinNotification = (message: string): void => {
  notifier.notify({
    title: 'Cảnh báo phần mềm vi phạm',
    message,
    icon: path.join(__dirname, '../logo192.png'), // Điều chỉnh lại đường dẫn icon nếu cần thiết tùy theo cấu trúc thư mục dist
    sound: true,
    timeout: 5
  });
};