import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('connectx.theme').then((saved) => {
      if (!active || !saved) return;
      try { setIsDark(Boolean(JSON.parse(saved).isDark)); } catch { setIsDark(false); }
    }).catch(() => {}).finally(() => { if (active) setIsReady(true); });
    return () => { active = false; };
  }, []);
  const updateDarkMode = useCallback(async (value) => {
    const next = Boolean(value);
    setIsDark(next);
    try { await AsyncStorage.setItem('connectx.theme', JSON.stringify({ isDark: next })); } catch {}
  }, []);
  const colors = isDark ? darkColors : lightColors;
  const value = useMemo(() => ({ isDark, setIsDark: updateDarkMode, colors, isReady }), [isDark, updateDarkMode, isReady]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
