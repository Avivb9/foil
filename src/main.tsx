import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { configureSync, initCloud } from './lib/cloud';
import { startTeam, teamUnreachable } from './lib/team';
import { mergeWorkspace, useApp } from './store/app';
import { mergeDeals, useDeals } from './store/deals';
import { useOnboarding } from './store/onboarding';

configureSync(
  [
    { key: 'foil-workspace-v1', store: useApp, merge: mergeWorkspace },
    { key: 'foil-deals-v1', store: useDeals, merge: mergeDeals },
    { key: 'foil-onboarding-v1', store: useOnboarding },
  ],
  (account, email) => {
    useApp.getState().adoptAccount({ name: account.name, email });
    startTeam();
  },
  teamUnreachable,
);
initCloud();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
