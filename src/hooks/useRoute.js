import { useCallback, useEffect, useState } from 'react';

const read = () => window.location.hash.replace(/^#\/?/, '');

/** The page name in the address, e.g. #/customers, so Back and refresh work. */
export const useRoute = () => {
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [route]);

  const navigate = useCallback((page) => {
    window.location.hash = `/${page}`;
    setRoute(page);
  }, []);

  return [route, navigate];
};
