import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@bellframe/ui/styles.css';
import './styles.css';
import { App } from './App';
const root = document.getElementById('root');

if (!root) {
  throw new Error('Bellframe admin root element was not found.');
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
