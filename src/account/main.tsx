import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './account.css';
import { AccountPage } from './AccountPage';

const root = document.getElementById('account');
if (root) createRoot(root).render(<StrictMode><AccountPage /></StrictMode>);
