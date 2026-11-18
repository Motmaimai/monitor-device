import { createContext, useContext } from 'react';
export const SettingsDraftContext = createContext({ setDirty: () => {} });
export const useSettingsDraft = () => useContext(SettingsDraftContext);
