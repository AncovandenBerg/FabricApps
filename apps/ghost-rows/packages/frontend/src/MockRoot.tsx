import App from './App';
import { ThemeContext } from './hooks/theme.context';
import { useAppTheme } from './hooks/use-theme';

/** Dev-only root for `?mock=1`: theme and app, no auth gate. */
export function MockRoot() {
  const { isDark, toggleTheme } = useAppTheme();
  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme }}>
      <App />
    </ThemeContext.Provider>
  );
}
