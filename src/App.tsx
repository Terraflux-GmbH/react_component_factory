import './i18n';
import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import ComponentRegistry from './components/ComponentRegistry';
import { useRef } from 'react';

// App.tsx
function App() {
  const triggerRef = useRef<() => void>(() => {});

  const handleSnapshot = (data: Record<string, unknown>) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ux-snapshot.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ComponentRegistry triggerRef={triggerRef} onSnapshot={handleSnapshot}>
        <Routes>
          <Route path="/" element={<Home />} />
          {/* other routes */}
        </Routes>
      <button onClick={() => triggerRef.current()}>Capture UX Snapshot</button>
    </ComponentRegistry>
  );
}

export default App;

