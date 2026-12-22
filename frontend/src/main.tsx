import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/legacy/main.css';
import './styles/legacy/sidebar.css';
import './styles/legacy/topbar.css';
import './styles/legacy/map.css';
import './styles/legacy/panels.css';
import './styles/legacy/mobile.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
