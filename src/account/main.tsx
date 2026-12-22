import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './account.css';
import { AccountPage } from './AccountPage';
import { linkHost } from './host';

const root = document.getElementById('account');
if (root && window.parent !== window) {
  createRoot(root).render(<StrictMode><AccountPage /></StrictMode>);
  linkHost(root);
}
