/**
 * Shared workspaces: invites, shared page tests and comments. Off until supabase/foil_teams.sql is
 * applied and VITE_TEAMS=on. While it is off, the site says Team comes later and asks the server nothing.
 */
export const TEAMS = import.meta.env.VITE_TEAMS === 'on';
/** What one team can hold. The database enforces the same numbers. */
export const TEAM_PEOPLE = 10;
export const TEAM_TESTS = 10;

/**
 * supabase/foil_charge.sql is applied, and VITE_CHARGE=on. Then the server holds the number of page tests
 * to the plan, and deleting a test deletes its copies and runs too.
 */
export const CHARGE = import.meta.env.VITE_CHARGE === 'on';
/**
 * The Gemini key belongs to a project that pays (VITE_AI_PAID=on). On Google's free service, Google may use
 * the text to improve its products, so until this is on the site says so.
 */
export const AI_PAID = import.meta.env.VITE_AI_PAID === 'on';
