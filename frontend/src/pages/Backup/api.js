import axios from 'axios';
import { API_BASE_URL } from '@/config/serverApiConfig';
export const backupApi = async (method, path, data, params, signal) => {
  const response = await axios.request({
    method,
    url: API_BASE_URL + 'backup/' + path,
    data,
    params,
    signal,
    withCredentials: true,
    headers: { token: window.localStorage.getItem('token') },
  });
  if (!response.data.success) throw new Error(response.data.message);
  return response.data;
};
export const errorText = (error) => error.response?.data?.message || error.message;
