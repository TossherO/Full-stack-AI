import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LearnerApp from './learner/App';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('缺少 #root 挂载点');
createRoot(container).render(<StrictMode><LearnerApp /></StrictMode>);
