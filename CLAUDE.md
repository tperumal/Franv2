# FRAN v2

Shared lists for two people (Todd and Fran). A clean rebuild of the original FRAN, which tried to do everything (tasks, meals, fitness, money, AI voice) and stopped getting used. This version does one thing well: shared lists that are quicker and more dependable than Apple Notes.

## Principles

- **Simple beats complete.** Add a feature only when you'd both miss it. Other modules from the original app come back one at a time, if ever.
- **No AI features.** They weren't used the first time.
- **Reliable first.** Changes show instantly, sync live between both phones, and work with no signal.
- **The look:** colorful list tiles on the home screen, and a clean white list view whose header matches the tile color. Font is Nunito Sans. Colors live in `src/lib/colors.js`.

## Stack

- React 19 + Vite, React Router. No TypeScript, no CSS framework: one stylesheet at `src/styles.css`.
- Supabase for auth, Postgres and Realtime. The schema and row-level security rules are in `supabase/migrations/`.
- Vercel hosting. The production URL is https://franv2.vercel.app, and every pull request gets a preview link.

## Where things are

- `src/pages/`: `SignIn`, `Setup` (start or join a household with a 6-character code), `Home` (tiles + Just added feed), `List` (items).
- `src/components/ListSheet.jsx`: the bottom sheet for creating and editing lists.
- `src/lib/useListItems.js`: items for one list, live via Realtime, with changes going through the outbox.
- `src/lib/outbox.js`: queues item changes in localStorage and sends them in order when there's signal.
- `src/lib/cache.js`: last-known data so the app opens offline.
- `public/sw.js`: service worker that caches the app's files. Bump `CACHE` when changing its caching rules.

## Database rules to keep in mind

- Everything is scoped to a household. A list with `shared = false` is visible only to the person who made it.
- Households are created and joined only through the `create_household` and `join_household` functions.
- Schema changes go in a new numbered file in `supabase/migrations/`. Todd runs it in the Supabase SQL editor before merging.

## Working on it

- `npm install`, copy `.env.example` to `.env.local`, then `npm run dev`.
- Before opening a PR, run `npm run build` and `npm run lint`.
- Work on a branch and open a pull request. Test on the Vercel preview link on your phone, then merge.
- Keep pull requests small, about one evening's work each.
