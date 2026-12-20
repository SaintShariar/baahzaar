import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/share-tech-mono/400.css';
import App from './App';
import { applyTheme, loadTheme, saveTheme } from './theme';
import './styles.css';
import './chart-pro.css';
import './motion.css';
import './theme-millennium.css';
import './tour.css';

// Carry browser-saved settings and drawings over from the old "baazar." prefix.
for (const key of Object.keys(localStorage)) {
  if (!key.startsWith('baazar.')) continue;
  const renamed = `baahzaar.${key.slice('baazar.'.length)}`;
  if (localStorage.getItem(renamed) === null) localStorage.setItem(renamed, localStorage.getItem(key)!);
  localStorage.removeItem(key);
}

const theme = loadTheme();
saveTheme(theme);
applyTheme(theme);

createRoot(document.getElementById('root')!).render(<App />);
