import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import App from './App.tsx';

// În fundal, animațiile stau pe loc (baterie, și nimic nu se mișcă degeaba).
document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('bg', document.hidden));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
