import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles.css';
import App from './App';
import { initializeTextMetrics } from './features/design/textMetrics';

const root = document.getElementById('root');
if (!root) throw new Error('The application root is missing.');
// Load bundled faces before measuring new text or content-driven layouts.
// The measurer has a system-font fallback, so the editor remains usable offline.
void initializeTextMetrics().then(() => createRoot(root).render(<App />));
