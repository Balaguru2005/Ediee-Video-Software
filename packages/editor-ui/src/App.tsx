import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router';
import { MotionConfig } from 'framer-motion';
import { Dashboard } from './dashboard/Dashboard';
import { Editor } from './editor/Editor';
import { closeProject, openProject } from './state/session';
import { errorText, useEditor } from './state/store';
import { Toasts } from './ui/Toasts';
import { Button } from './ui/controls';

/** Hash routes work the same from a web server and from the desktop app's local files. */
export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <HashRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/project/:id" element={<EditorRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
      <Toasts />
    </MotionConfig>
  );
}

function EditorRoute() {
  const { id = '' } = useParams();
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const open = useEditor((s) => s.history?.present.id === id);
  useEffect(() => {
    let live = true;
    setReady(false);
    openProject(id).then(() => live && setReady(true), (e) => live && setError(errorText(e)));
    return () => { live = false; void closeProject(); };
  }, [id]);
  if (error) return (
    <main className="grid h-full place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">This project could not be opened</h1>
      <p className="max-w-md text-dim">{error} You can restore an earlier version from the project's menu.</p>
      <Button onClick={() => { location.hash = '/'; }}>Back to projects</Button>
    </main>
  );
  return ready && open ? <Editor /> : <div className="grid h-full place-content-center text-dim" role="status">Opening project…</div>;
}
