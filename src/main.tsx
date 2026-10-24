import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { CatalogProvider } from './context/CatalogContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CatalogProvider>
          <App />
          <Toaster
            position="bottom-center"
            toastOptions={{
              duration: 3500,
              style: { fontFamily: 'Mukta, system-ui, sans-serif', borderRadius: 12, background: '#12142B', color: '#fff', fontSize: 15 },
              success: { iconTheme: { primary: '#F5A524', secondary: '#12142B' } },
            }}
          />
        </CatalogProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
