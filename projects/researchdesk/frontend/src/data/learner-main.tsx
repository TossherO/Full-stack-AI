import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import DataLearner from './learner/DataLearner';
import '../styles.css';
const root = document.getElementById('root'); if (!root) throw new Error('缺少 #root');
createRoot(root).render(<StrictMode><DataLearner /></StrictMode>);
