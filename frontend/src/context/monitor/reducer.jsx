import * as actionTypes from './types';

export const initialState = {
  searchOption: {},
  create: {
    isOpen: false,
  },
  update: {
    isOpen: false,
  },
  read: {
    isOpen: false,
  },
  deleteModal: {
    isOpen: false,
  },
  confirmModal: {
    isOpen: false,
  },
  changeInfoModal: {
    isOpen: false,
  },
  softWareModal: {
    isOpen: false,
  },
  dataTableList: {
    isOpen: true,
  },
  last: null,
};

export function contextReducer(state, action) {
  const { keyState = null } = action;
  switch (action.type) {
    case actionTypes.OPEN_MODAL:
      return {
        ...state,
        deleteModal: { isOpen: true },
      };
    case actionTypes.CLOSE_MODAL:
      return {
        ...state,
        deleteModal: { isOpen: false },
      };
    case actionTypes.OPEN_MODAL_CONFIRM:
      return {
        ...state,
        confirmModal: { isOpen: true, action: action },
      };
    case actionTypes.CLOSE_MODAL_CONFIRM:
      return {
        ...state,
        confirmModal: { isOpen: false, action: action },
      };
    case actionTypes.OPEN_MODAL_CHANGE_INFO:
      return {
        ...state,
        changeInfoModal: { isOpen: true, action: action },
      };
    case actionTypes.CLOSE_MODAL_CHANGE_INFO:
      return {
        ...state,
        changeInfoModal: { isOpen: false, action: action },
      };
    case actionTypes.OPEN_MODAL_SOFT_WARE:
      return {
        ...state,
        softWareModal: { isOpen: true, action: action },
      };
    case actionTypes.CLOSE_MODAL_SOFT_WARE:
      return {
        ...state,
        softWareModal: { isOpen: false, action: action },
      };
    case actionTypes.SEARCH_OPTION:
      return {
        ...state,
        searchOption: action,
      };
    case actionTypes.OPEN_PANEL:
      return {
        ...initialState,
        dataTableList: {
          isOpen: false,
        },
        [keyState]: { isOpen: true },
      };
    case actionTypes.CLOSE_PANEL:
      return {
        ...initialState,
      };

    default: {
      throw new Error(`Unhandled action type: ${action.type}`);
    }
  }
}
