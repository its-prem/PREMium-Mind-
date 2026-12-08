/**
 * Should the menu show "Admin Panel"? Only the server knows: it compares the signed login with ADMIN_EMAILS in its .env,
 * so no admin email is written in the website. This only shows or hides a link; every admin request is checked again.
 */
import { useEffect, useState } from 'react';
import { SITE_API } from './api';
import { getPdfSession } from './session';

let known = { token: '', admin: false }; // memory only: asked once per login, gone on reload

export function useIsAdmin(active) {
  const token = getPdfSession() || '';
  const [answer, setAnswer] = useState(known);

  useEffect(() => {
    if (!active || !token) return undefined;
    if (known.token === token) {
      setAnswer(known);
      return undefined;
    }
    let alive = true;
    fetch(`${SITE_API}/my_courses.php`, { headers: { 'X-PM-Session': token }, cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.status !== 'success') return;
        known = { token, admin: data.is_admin === true };
        if (alive) setAnswer(known);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [active, token]);

  return token !== '' && answer.token === token && answer.admin;
}
