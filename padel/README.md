# Torsdags Padel 0.8.2

Install: npm install. Run: npm run dev. Build: npm run build.

Copy .env.example to .env.local and set the public Supabase key. On Vercel set both NEXT_PUBLIC variables in project settings. Never commit secrets. Existing v0.8 database setup required. MobilePay private transfer link is experimental and payments are manually recorded.

The new round-rest display and per-round regeneration require the reviewed
shared-database rotation migration in the PadelVeninder repository. Apply that
migration to the existing Supabase project once, after review, before deploying
this app version.
