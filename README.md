# دوري القاضي عياض — Backend API

Full Arabic RTL tournament website plus Express 4 + MongoDB/Mongoose REST API. The React/Vite frontend uses Framer Motion and Lucide icons. Public visitors can read teams, players, matches, and basic stats without accounts. Only the admin login issues a JWT; all `/api/admin/*` routes require `Authorization: Bearer <token>`.

## Models (start here)

- `Team`: Arabic name, unique slug, logo URL, populated player references, placeholder flag.
- `Player`: name, required team reference, goals and card counters.
- `Match`: round, leg type, optional two-leg tie key, teams, score, penalties, winner, status, date and venue.

All models use MongoDB ObjectIds and timestamps. Two-leg preliminary ties share `tieId`; each leg is stored separately. The match update endpoint waits for both legs to have scores, calculates the aggregate across both legs (regardless of team ordering), and sets `winnerId` on the deciding leg. If the aggregate is tied, it requires non-equal penalty scores on the deciding leg. Single-match rounds use the match score and, on a draw, penalties.

## Run locally

1. Install Node.js 20+ and run `npm install` at the project root (the frontend is an npm workspace).
2. Copy `.env.example` to `.env`; set a long random `JWT_SECRET`, MongoDB URI, and replace the starter admin password before deployment.
3. Start MongoDB, then run `npm run seed` and `npm run dev`.
4. Open the web app at `http://localhost:5173`; API defaults to `http://localhost:4000`.
5. For production, run `npm run build`, then `npm start`; Express serves `client/dist` alongside `/api`.

## GitHub Pages

The repository includes a GitHub Actions workflow at `.github/workflows/deploy.yml`. Push to `main` (or run the workflow manually) to build and publish the static frontend. The published page uses the bundled team/player roster as a read-only fallback. Admin login, live match data, and score updates require the Express API to be deployed separately and configured with `VITE_API_URL` during the Pages build.

### Publish the admin API

The repository includes a Render Blueprint at `render.yaml`. In Render, create a Blueprint from this GitHub repository and provide the prompted `MONGODB_URI` (from a MongoDB Atlas cluster) and a private `ADMIN_PASSWORD`. Render generates `JWT_SECRET` automatically. After the API deploys, set the GitHub repository variable `VITE_API_URL` to the API's base URL (for example, `https://al-qadi-iyad-api.onrender.com`), then rerun the Pages workflow. Finally, seed the database once with `MONGODB_URI` configured by running `pnpm seed` from the repository root. The login screen uses username `admin` and the private password entered during Render setup.

Set a private `ADMIN_PASSWORD` in `.env` for local use. For a stored password hash set `ADMIN_PASSWORD_HASH` to a bcrypt hash and omit `ADMIN_PASSWORD`. Never expose admin credentials in frontend code or commit `.env`; the example file intentionally contains no password.

## Routes

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Health check |
| GET | `/api/teams` | Public | Teams with players |
| GET | `/api/matches` | Public | All matches plus `rounds` grouped by round |
| GET | `/api/stats` | Public | Counts and top scorers |
| POST | `/api/admin/login` | Public, rate limited | Login; returns JWT |
| PUT | `/api/admin/match/:id` | Admin | Scores, penalties, date/status; derives winner |
| POST/PUT/DELETE | `/api/admin/teams[/:id]` | Admin | Team management |
| POST/PUT/DELETE | `/api/admin/players[/:id]` | Admin | Player management |
| POST | `/api/admin/matches` | Admin | Create a match fixture |

### Update match example

```http
PUT /api/admin/match/675a...
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{ "team1Score": 1, "team2Score": 1, "team1Penalties": 5, "team2Penalties": 4 }
```

For a tied score, both penalty values are required and must differ. Scores and penalty values can be `null` to clear them. A non-tied score determines the winner without penalties.

## Seed data and logos

`src/seed/data.js` contains all twelve supplied team names and their supplied player lists. The seed is safe to rerun and preserves manually entered logo URLs. Eight attached crests are included under `client/public/logos`; the site displays them for their matching teams. The remaining four teams use the built-in crest placeholder until their logos are added.

The tournament draw was not specified, so the seed creates teams and players only. Create matches after the draw is decided. For four preliminary ties, store two matches each with the same unique `tieId` and leg types `1st Leg` / `2nd Leg`; later-round bracket matches use `Single Match`. The bracket uses `bracketSlot` 1–4 in the preliminary and quarterfinals and 1–2 in the semifinals. The public bracket shows fixture slots; advancement destinations should follow the official draw.
