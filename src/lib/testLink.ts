import { useCloud } from './cloud';

/**
 * Where every "Test my page" button goes: one address field. Visitors get the one on the
 * landing page, people with an account get the one in the app.
 */
export const useTestLink = () => (useCloud((s) => !!s.session && !!s.account) ? '/deals/new' : '/#hero-page');
