import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Yazı tipleri pakete gömülü: oyun internetsiz de aynı görünür
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-ext-600.css';
import '@fontsource/cinzel/latin-800.css';
import '@fontsource/cinzel/latin-ext-800.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/inter/latin-ext-800.css';
import './index.css';
import App from './App';
import { initNative } from './utils/native';
import { initDirection } from './utils/direction';

initNative();
initDirection();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
