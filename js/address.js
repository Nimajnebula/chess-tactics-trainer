// Where the site lives. HOME is the site's own web address once it has one ('https://example.com/',
// with the slash at the end); while it is empty, nothing here does anything.
//
// Once it is set, the addresses in OLD_HOMES only send people on to HOME (js/move.js). Keep them
// online: links people shared and icons on their phones lead there, and only a page opened there
// can read the puzzles a browser saved there.
//
// The same addresses belong in private.site_addresses() in supabase/connect.sql, or connecting
// Lichess is refused.
export const HOME = '';
export const OLD_HOMES = ['https://nimajnebula.github.io/chess-tactics-trainer/'];
