import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AiReference from './reference/AiReference';
import '../styles.css';
import '../integration/styles.css';
createRoot(document.getElementById('root')!).render(<StrictMode><AiReference /></StrictMode>);
