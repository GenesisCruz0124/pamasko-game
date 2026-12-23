# Pamasko Game

A free Christmas gift-picking game. A host sets the prizes and sends each person a private link. The app never holds or sends money.

- Web: Vite, React, TypeScript, Tailwind
- Backend: Supabase project `pamasko-game` (Singapore)

## Run
`npm install`, then `npm run dev`

## Deploy on Vercel
Import the repo and press Deploy. Vercel detects Vite, and `.env` already holds the public Supabase values. Never add the service role key to this repo.

## Release
Bump `version` in `package.json`, add `release-notes/vX.Y.Z.md`, then push the tag `vX.Y.Z`.

## Test
`tests/db-test.sh` checks the prize and access rules on a local Postgres loaded with `tests/local-shim.sql` and the first migration. `tests/e2e.py` runs the full flow in a browser against `tests/mock-api.mjs`.
