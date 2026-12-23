import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CalculatorView from '../tools/calc/CalculatorView';
import { goBack } from '../lib/goBack';

/* The Scientific Calculator, a page of its own (/calculator), opened from Free Tools. Everything on it is in src/tools/calc/. */
export default function Calculator() {
  const navigate = useNavigate();
  useEffect(() => {
    document.title = 'Scientific Calculator | PREMium Mind';
    window.scrollTo(0, 0);
    // Free Tools opens this page full screen on a phone: give the bars back when leaving
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  return <CalculatorView onExit={() => goBack(navigate, '/tools')} />;
}
