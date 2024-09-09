import { useMemo, useReducer, createContext, useContext } from 'react';
import { initialState, contextReducer } from './reducer';
import contextActions from './actions';
import contextSelectors from './selectors';

const MonitorContext = createContext();

function MonitorContextProvider({ children }) {
  const [state, dispatch] = useReducer(contextReducer, initialState);
  const value = useMemo(() => [state, dispatch], [state]);

  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}

function useMonitorContext() {
  const context = useContext(MonitorContext);
  if (context === undefined) {
    throw new Error('useMonitorContext must be used within a MonitorContextProvider');
  }
  const [state, dispatch] = context;
  const monitorContextAction = contextActions(dispatch);
  const monitorContextSelector = contextSelectors(state);
  return { state, monitorContextAction, monitorContextSelector };
}

export { MonitorContextProvider, useMonitorContext };
