import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { CookiesProvider } from 'react-cookie';
import { UserProvider } from './context/UserContext.jsx';
import { LanguageProvider } from './i18n/LanguageContext.jsx';
import './index.css';
import App from './App.jsx';
import './dark-theme.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CookiesProvider>
      <UserProvider>
        <LanguageProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </LanguageProvider>
      </UserProvider>
    </CookiesProvider>
  </StrictMode>
);