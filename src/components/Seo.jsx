/** Keeps the description / canonical / robots tags of the page right while the student moves around (see lib/seo.js). */
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applySeo } from '../lib/seo';

export default function Seo() {
  const { pathname } = useLocation();
  useEffect(() => {
    applySeo(pathname);
  }, [pathname]);
  return null;
}
