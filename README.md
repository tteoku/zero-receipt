# The $0 Receipt

Student design research prototype (The New School, Design Research 2).
An invitation to spend Black Friday together instead of shopping: pick a few moments, add a photo, get a $0 receipt, and choose to share it on the public gallery or keep it to yourself.

## Files
- `index.html` — landing (background video) + the 3-step app
- `gallery.html` — public gallery of shared receipts
- `config.js` — Supabase URL + **anon** key (never the service_role key)
- `supabase-setup.sql` — table, photo bucket, privacy rules and stats
- `assets/` — `hero.mp4`, `hero-poster.jpg`, `hero-2.mp4`, `hero-2-poster.jpg` (Pexels, compressed, no audio)

## Connect the gallery (10 min)
1. Create a free project at supabase.com.
2. SQL Editor → New query → paste `supabase-setup.sql` → Run.
3. Project Settings → API → copy the Project URL and the `anon` `public` key into `config.js`.
4. Commit. GitHub Pages: Settings → Pages → Deploy from branch `main` / root.

Without keys the site still works: people can make, download and share receipts; the gallery shows "not connected yet".

## Privacy
- "Keep it just for me" uploads nothing. If the person ticks the research box, only their answers and moments are sent (no name, note or photo).
- "Share on the public gallery" requires a consent checkbox.
- Visitors can't edit or delete. To hide a receipt: Supabase → Table Editor → `receipts` → set `hidden` to `true`.

## Video credits
Background footage from Pexels (free license). Credit the authors on the final presentation.
