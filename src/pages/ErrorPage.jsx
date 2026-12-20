/** The /403 and /500 addresses: the website can send a visitor here (e.g. window.location = '/403'). Never listed by Google. */
import React, { useEffect } from 'react';
import ErrorScreen from '../components/ErrorScreen';

export default function ErrorPage({ code }) {
  useEffect(() => {
    document.title = `${code === 403 ? 'Access denied' : 'Server error'} | PREMium Mind`;
  }, [code]);
  return <ErrorScreen code={code} retry={code === 500} login={code === 403} />;
}
