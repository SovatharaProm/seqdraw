import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { hideBootSkeleton } from './lib/boot';
import { restoreDraft, startDraftAutosave } from './state/draft';
import { openSharedLink } from './ui/fileActions';
import { initAppearance } from './state/appearance';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles.css';

initAppearance();
restoreDraft();
startDraftAutosave();
void openSharedLink();
window.addEventListener('hashchange', () => void openSharedLink());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
hideBootSkeleton();
