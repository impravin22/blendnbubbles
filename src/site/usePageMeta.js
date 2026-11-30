import { useEffect } from 'react';
import { SITE_URL } from '../config';

/**
 * Sets the title, description and canonical link for a route.
 *
 * @param {{title: string, description: string, path: string}} meta
 */
function usePageMeta({ title, description, path }) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${SITE_URL}${path}`);
  }, [title, description, path]);
}

export default usePageMeta;
