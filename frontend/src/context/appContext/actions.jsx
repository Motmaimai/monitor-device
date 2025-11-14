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
