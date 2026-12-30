import { createRoot } from 'react-dom/client';
import { App, setAdapter } from '@ove/editor-ui';
import { createDesktopAdapter } from '@ove/platform-adapters/desktop';
import './index.css';

setAdapter(createDesktopAdapter());
createRoot(document.getElementById('root')!).render(<App />);
