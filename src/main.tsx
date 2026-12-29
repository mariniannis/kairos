import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import App from './App.tsx';

// În fundal, animațiile stau pe loc (baterie, și nimic nu se mișcă degeaba).
document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('bg', document.hidden));

// Tema se pune înainte de prima imagine, ca aplicația să nu clipească din întunecat în luminos.
document.documentElement.dataset.theme = localStorage.getItem('kairos.theme') === 'light' ? 'light' : 'dark';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
