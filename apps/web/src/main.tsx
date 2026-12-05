import React from 'react';
import ReactDOM from 'react-dom/client';
import '@mehtama1234/signal-desk-ui/tokens.css';
import './styles/semantic-aliases.css';
import '@mehtama1234/signal-desk-ui/css/core.css';
import '@mehtama1234/signal-desk-ui/css/vision.css';
import './styles/components.css';
import './styles/app.css';
import { App } from './App';

document.documentElement.dataset.theme = 'research-light';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
