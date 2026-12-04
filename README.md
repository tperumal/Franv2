# FRAN v2

Shared lists for two people: groceries, to-dos, home projects, anything. A clean rebuild of the original FRAN, focused on doing one thing well.

## Run it

```sh
npm install
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev
```

## Database

Supabase holds accounts, households and lists. Apply the migrations in `supabase/migrations` in order, either by pasting each file into the Supabase SQL editor or with `supabase db push`.

- `households` and `household_members`: one household per couple, joined with a 6-character invite code.
- `lists` and `list_items`: every list belongs to a household. A list marked not shared is visible only to its creator.
- Row-level security limits every table to the signed-in person's household.

## Deploy

Vercel, with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set as environment variables.
