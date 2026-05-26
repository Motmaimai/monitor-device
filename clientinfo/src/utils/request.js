import axios from 'axios';
import errorHandler from './errorHandler';
import successHandler from './successHandler';

const BASE_URL = 'http://127.0.0.1:54321/'

const request = {
  post: async ({ entity, jsonData, options = {}}) => {
    try {
      const response = await axios.post(BASE_URL + entity, jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error);
    }
  },
  get: async ({ entity, options = {} }) => {
    try {
      let query = '?';
      for (var key in options) {
        query += key + '=' + options[key] + '&';
      }
      query = query.slice(0, -1);

      const response = await axios.get(BASE_URL + entity + query);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error);
    }
  },
 
};

export default request;