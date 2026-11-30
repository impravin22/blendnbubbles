import { useEffect } from 'react';
import { SITE_URL } from '../config';

/**
 * Sets the title, description, canonical link and indexing of a route.
 *
 * @param {{title: string, description: string, path: string, isIndexed: (boolean|undefined)}} meta Search engines
 *     are asked to skip the route when isIndexed is false, as for a dead link served with a 200.
 */
function usePageMeta({ title, description, path, isIndexed = true }) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[name="robots"]')?.setAttribute('content', isIndexed ? 'index, follow' : 'noindex');
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${SITE_URL}${path}`);
  }, [title, description, path, isIndexed]);
}

export default usePageMeta;
