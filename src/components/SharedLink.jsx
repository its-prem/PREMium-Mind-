/**
 * A shared product link (/p/<id>): a loading screen stays while the store arrives, the page is scrolled to the
 * product's card behind it, and only then it fades away. So the student sees no blank page and no jumping.
 */
import React, { useEffect, useRef, useState } from 'react';
import { loadCatalog } from '../lib/catalog';

const GIVE_UP_MS = 25000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function SharedLink({ id, catalog, onCategory }) {
  const [step, setStep] = useState('loading'); // loading | done | gone | missing | failed
  const started = useRef(false);
  const alive = useRef(true);
  const product = catalog.source === 'server' ? catalog.products.find((p) => p.id === id) : null;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!product || started.current) return;
    started.current = true;
    (async () => {
      onCategory(product.category);
      let card = null;
      for (let i = 0; i < 40 && !card; i += 1) {
        await wait(50);
        card = document.getElementById(`pm-product-${product.id}`);
      }
      // 'instant': the page itself has smooth scrolling, which would be seen as a jump
      // the card in the middle; a card taller than the screen starts just under the top bar
      const jump = () => {
        if (!card) return;
        const box = card.getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + box.top - Math.max(80, (window.innerHeight - box.height) / 2), behavior: 'instant' });
      };
      jump();
      await wait(600); // notices and pictures above the card can still push it down
      jump();
      if (!alive.current) return;
      setStep('done');
      card?.classList.add('hs-found');
      await wait(450);
      if (alive.current) setStep('gone');
      await wait(2500);
      card?.classList.remove('hs-found');
    })();
  }, [product, onCategory]);

  // the store is there but this product is not, or the store did not come at all
  useEffect(() => {
    if (step !== 'loading' || product) return undefined;
    if (catalog.status === 'ready') setStep('missing');
    if (catalog.status === 'error') setStep('failed');
    const t = setTimeout(() => setStep('failed'), GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [step, product, catalog.status]);

  if (step === 'gone') return null;
  return (
    <div className={`pm-splash ${step === 'done' ? 'is-done' : ''}`} role="status">
      <img src="/small-logo.png" alt="" />
      {step === 'missing' ? (
        <>
          <p>This product is no longer available.</p>
          <button type="button" onClick={() => setStep('gone')}>See the store</button>
        </>
      ) : step === 'failed' ? (
        <>
          <p>Could not load. Check your internet.</p>
          <button
            type="button"
            onClick={() => {
              setStep('loading');
              loadCatalog(true);
            }}
          >
            Try again
          </button>
        </>
      ) : (
        <>
          <i aria-hidden="true" />
          <p>Opening product...</p>
        </>
      )}
    </div>
  );
}
