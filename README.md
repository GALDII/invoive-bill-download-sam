# GST invoices

Create GST invoices, track payments and export GSTR-1 figures. Each business registers an account, and everything it enters is stored in PostgreSQL.

The website is React (`src/`), the API is Express (`server/`) and the database is reached through Prisma (`prisma/`). See [FEATURES.md](FEATURES.md) for what it does.

## Run it on your computer

Needs Node.js 22.12 or newer. Use npm, not yarn: `yarn.lock` is out of date.

1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL`. Never commit `.env`.
3. For a new, empty database only: `npm run db:migrate` creates the tables.
4. `npm start`, then open http://localhost:3000. The API runs on port 4000.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Website and API, both reloading on changes |
| `npm test` | Website tests |
| `npm run test:server` | API tests. They use the database in `.env`, and create and delete their own accounts |
| `npm run build` | Builds the website into `build/` |
| `npm run serve` | Runs the API and the built website together |
| `npm run db:migrate` | Applies new files in `prisma/migrations` to the database |

## Put it online

**On Vercel:** add `DATABASE_URL` under Settings → Environment Variables, then deploy. `vercel.json` and `api/index.mjs` do the rest. Vercel limits a request to 4.5 MB, so a larger backup file can't be imported there.

**On another host:** it must run Node.js; a static host such as GitHub Pages can't run the API. Run `npm run build`, then `npm run serve`, over HTTPS, with these variables:

- `DATABASE_URL`
- `NODE_ENV=production`, which makes the login cookie HTTPS-only
- `PORT`, usually set by the host
- `TRUST_PROXY=1` when the app is behind one proxy, as on most hosts, so login limits apply per visitor

## Change the database

Edit `prisma/schema.prisma`, then run `npx prisma migrate dev --name what-changed` against a development database, not the live one. Commit the new migration, then run `npm run db:migrate` for the live database.
