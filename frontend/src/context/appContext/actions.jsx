import * as actionTypes from './types';

const contextActions = (dispatch) => {
  return {
    navMenu: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_NAV_MENU });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_NAV_MENU });
      },
      collapse: () => {
        dispatch({ type: actionTypes.COLLAPSE_NAV_MENU });
      },
    },
    deviceMenu: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_DEVICE_MENU });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_DEVICE_MENU });
      },
      collapse: () => {
        dispatch({ type: actionTypes.COLLAPSE_DEVICE_MENU });
      },
    },
    theme: {
      dark: () => {
        dispatch({ type: actionTypes.THEME_DARK });
      },
      light: () => {
        dispatch({ type: actionTypes.THEME_LIGHT });
      },
    },
  };
};

export default contextActions;
