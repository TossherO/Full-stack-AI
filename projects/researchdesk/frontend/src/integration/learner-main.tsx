import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LearnerIntegration from './learner/LearnerIntegration';
import '../styles.css';
const root = document.getElementById('root');
if (!root) throw new Error('缺少 #root');
createRoot(root).render(<StrictMode><LearnerIntegration /></StrictMode>);
