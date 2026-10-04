import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AiLearner from './learner/AiLearner';
import '../styles.css';
import '../integration/styles.css';
createRoot(document.getElementById('root')!).render(<StrictMode><AiLearner /></StrictMode>);
