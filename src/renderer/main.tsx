import React from 'react'
import ReactDOM from 'react-dom/client'
import './styles/index.css'
import { Layout } from './components/Layout'

import { useUIStore } from './stores/useUIStore'
import { useTabStore } from './stores/useTabStore'
import { useConnectionStore } from './stores/useConnectionStore'

if (typeof window !== 'undefined') {
  (window as any).useUIStore = useUIStore;
  (window as any).useTabStore = useTabStore;
  (window as any).useConnectionStore = useConnectionStore;

  window.prompt = (message?: string, defaultValue?: string): string | null => {
    if ((window as any).__test_prompt_value !== undefined) {
      return (window as any).__test_prompt_value;
    }
    console.warn('window.prompt() called in Electron: returning default value or test override. Message:', message);
    return defaultValue !== undefined ? defaultValue : '';
  };
}

function App() {
  return <Layout />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
