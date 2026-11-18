import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyKbachConfig } from '@kbach/react';
import config from '../kbach.config.js';
import App from './App';
import './kbach.css';
import './motion.css';
import './editor.css';
import './khmer.css';

// The build already compiled kbach.css from this config. Applying it here
// too gives the runtime engine (live previews, the playground) the same
// theme, and puts the dark-mode class on <html> for the 'class' strategy.
applyKbachConfig(config);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
