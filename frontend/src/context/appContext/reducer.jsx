import * as actionTypes from './types';

export const initialState = {
  isDeviceMenuClose: window.localStorage.getItem('isDeviceMenuClose') === 'true',
  isNavMenuClose: window.localStorage.getItem('isNavMenuClose') === 'true',
  theme: window.localStorage.getItem('theme') ? window.localStorage.getItem('theme') : 'DARK',
};

export function contextReducer(state, action) {
  switch (action.type) {
    case actionTypes.OPEN_NAV_MENU:
      window.localStorage.setItem('isNavMenuClose', 'false');
      return {
        ...state,
        isNavMenuClose: false,
      };
    case actionTypes.CLOSE_NAV_MENU:
      window.localStorage.setItem('isNavMenuClose', 'true');
      return {
        ...state,
        isNavMenuClose: true,
      };
    case actionTypes.COLLAPSE_NAV_MENU:
      // eslint-disable-next-line no-case-declarations
      const newNavState = !state.isNavMenuClose;    
      window.localStorage.setItem('isNavMenuClose', newNavState.toString());
      return {
        ...state,
        isNavMenuClose: newNavState,
      };
    case actionTypes.OPEN_DEVICE_MENU:
      window.localStorage.setItem('isDeviceMenuClose', 'false');
      return {
        ...state,
        isDeviceMenuClose: false,
      };
    case actionTypes.CLOSE_DEVICE_MENU:
      window.localStorage.setItem('isDeviceMenuClose', 'true');
      return {
        ...state,
        isDeviceMenuClose: true,
      };
    case actionTypes.COLLAPSE_DEVICE_MENU:
      // eslint-disable-next-line no-case-declarations
      const newDeviceState = !state.isDeviceMenuClose;      
      window.localStorage.setItem('isDeviceMenuClose', newDeviceState.toString());
      return {
        ...state,
        isDeviceMenuClose: newDeviceState,
      };
    case actionTypes.THEME_DARK:
      window.localStorage.setItem('theme', 'DARK');
      return {
        ...state,
        theme: 'DARK',
      };
    case actionTypes.THEME_LIGHT:
      window.localStorage.setItem('theme', 'LIGHT');
      return {
        ...state,
        theme: 'LIGHT',
      };

    default: {
      throw new Error(`Unhandled action type: ${action.type}`);
    }
  }
}
