import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import DataReference from './reference/DataReference';
import '../styles.css';
import '../integration/styles.css';
const root = document.getElementById('root'); if (!root) throw new Error('缺少 #root');
createRoot(root).render(<StrictMode><DataReference /></StrictMode>);
