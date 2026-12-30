import { createRoot } from 'react-dom/client';
import { App, setAdapter } from '@ove/editor-ui';
import { createWebAdapter } from '@ove/platform-adapters/web';
import './index.css';

setAdapter(createWebAdapter());
createRoot(document.getElementById('root')!).render(<App />);
