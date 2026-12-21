/** The public Teaching Board (/teaching): teach from a PDF or PPT and write on it. No login; files stay on the device. */
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackOrHome } from '../lib/goBack';
import Teaching from '../admin/tabs/Teaching';
import { UiProvider } from '../admin/ui';
import '../admin/admin.css';
import './TeachingPage.css';

export default function TeachingPage() {
  const navigate = useNavigate();
  useEffect(() => {
    document.title = 'Teaching Board | PREMium Mind';
    window.scrollTo(0, 0);
  }, []);

  return (
    <UiProvider>
      <div className="adm-app tch-public">
        <header className="tch-top">
          <button type="button" className="tch-btn" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
            <ion-icon name="arrow-back-outline"></ion-icon>
          </button>
          <div>
            <h1>Teaching Board</h1>
            <p>Teach from a PDF or PPT and write on it</p>
          </div>
        </header>
        <main className="tch-main">
          <Teaching />
          <p className="tch-privacy">
            Your files and writing stay on this device. Only the neat handwriting tool (T) sends what you write with it to Google, to read it.
          </p>
        </main>
      </div>
    </UiProvider>
  );
}
