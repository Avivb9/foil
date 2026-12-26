/**
 * Shared workspaces: invites, shared page tests and comments. Off until supabase/foil_teams.sql is
 * applied and VITE_TEAMS=on. While it is off, the site says Team comes later and asks the server nothing.
 */
export const TEAMS = import.meta.env.VITE_TEAMS === 'on';
/** What one team can hold. The database enforces the same numbers. */
export const TEAM_PEOPLE = 10;
export const TEAM_TESTS = 10;
