-- Clear the shared puzzles (Move of the day, Other players and Survival). Run it in the Supabase
-- SQL editor: the site's public key can add and read these rows but never delete them.
-- The Masters games are files on the site, not rows here, so they are not touched.
--
-- Step 1: look first. Rows don't record who sent them, only the two players in the game, so
-- check that these are all games you imported.
select white, black, site, count(*) as puzzles, min(created_at) as first, max(created_at) as last
from public.shared_puzzles
group by white, black, site
order by puzzles desc;

-- Step 2: delete them. This can't be undone. Remove the two dashes, then run this line alone.
-- delete from public.shared_puzzles where created_at < '2026-12-22 05:00:00+00';
