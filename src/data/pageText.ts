import { AI_PAID } from '../logic/flags';

/** What happens to the words Foil reads. One place, so every page says the same. */
export const PAGE_TEXT = `Foil saves the text of each page in your account, so every run reads the same words. When the buyers read it, the text goes to an AI model provider, today Google Gemini. ${
  AI_PAID
    ? 'Foil pays for that service, and Google’s terms say it does not use the text to improve its products.'
    : 'Google may use that text to improve its products, and people there may read it. So test public pages, and leave out anything secret.'
}`;

/** Under the boxes where someone may type words that are not public yet. Null when there is nothing to warn about. */
export const TYPED_TEXT = AI_PAID ? null : 'This text goes to Google’s AI, and Google may use it to improve its products. Leave out anything secret.';
