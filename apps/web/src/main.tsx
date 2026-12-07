import React from 'react';
import ReactDOM from 'react-dom/client';
import '@mehtama1234/signal-desk-ui/tokens.css';
import './styles/semantic-aliases.css';
import '@mehtama1234/signal-desk-ui/css/core.css';
import '@mehtama1234/signal-desk-ui/css/vision.css';
import '@mehtama1234/signal-desk-ui/css/inputs.css';
import './styles/components.css';
import './styles/app.css';
import { App } from './App';
import { setAccessTokenProvider } from './api/client';

declare global {
  interface Window {
    lumenSession?: { getAccessToken: () => string | null | Promise<string | null> };
  }
}

setAccessTokenProvider(() => window.lumenSession?.getAccessToken() ?? null);

document.documentElement.dataset.theme = 'research-light';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
