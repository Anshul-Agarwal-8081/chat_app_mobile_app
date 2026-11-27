import { createContext, useContext, useMemo, useState } from 'react';

const lightColors = {
  background: '#F3F7FC',
  surface: '#FFFFFF',
  text: '#16243B',
  muted: '#7F8DA2',
  border: '#E5EBF3',
  primary: '#2878E5',
  primarySoft: '#E9F2FF',
  input: '#F5F8FC',
  success: '#28A879',
  bubble: '#EAF0F8',
};

const darkColors = {
  background: '#101927',
  surface: '#182538',
  text: '#F0F5FC',
  muted: '#A3B0C2',
  border: '#293A51',
  primary: '#6AA7FF',
  primarySoft: '#213A5B',
  input: '#202F44',
  success: '#61D0A7',
  bubble: '#23344C',
};

export const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(false);
  const colors = isDark ? darkColors : lightColors;
  const value = useMemo(() => ({ isDark, setIsDark, colors }), [isDark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
