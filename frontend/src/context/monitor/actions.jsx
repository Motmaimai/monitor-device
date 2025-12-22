import * as actionTypes from './types';

const contextActions = (dispatch) => {
  return {
    modal: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_MODAL });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_MODAL });
      },
    },
    modalConfirm: {
      open: (action = 'ACTION') => {
        dispatch({ type: actionTypes.OPEN_MODAL_CONFIRM, action });
      },
      close: (action = 'ACTION') => {
        dispatch({ type: actionTypes.CLOSE_MODAL_CONFIRM, action });
      },
    },
    modalChangeInfo: {
      open: (data = {}) => {
        dispatch({ type: actionTypes.OPEN_MODAL_CHANGE_INFO, data });
      },
      close: (action = 'ACTION') => {
        dispatch({ type: actionTypes.CLOSE_MODAL_CHANGE_INFO, action });
      },
    },
    modalSoftWare: {
      open: (data = {}) => {
        dispatch({ type: actionTypes.OPEN_MODAL_SOFT_WARE, data });
      },
      close: (action = 'ACTION') => {
        dispatch({ type: actionTypes.CLOSE_MODAL_SOFT_WARE, action });
      },
    },
    optionSearch: {
      set: (data = {}) => {
        dispatch({ type: actionTypes.SEARCH_OPTION, data });
      },
    },
    readPanel: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_PANEL, keyState: 'read' });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_PANEL });
      },
    },
    updatePanel: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_PANEL, keyState: 'update' });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_PANEL });
      },
    },
    createPanel: {
      open: () => {
        dispatch({ type: actionTypes.OPEN_PANEL, keyState: 'create' });
      },
      close: () => {
        dispatch({ type: actionTypes.CLOSE_PANEL });
      },
    },
  };
};

export default contextActions;
