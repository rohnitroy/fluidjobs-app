# Local demo environment

These files rebuild a working copy of the database on your own machine. They are for local development and demos only. Never run them against production.

The numbered migrations alone cannot rebuild the database, because production was created before they were written. The files here supply what is missing, reconstructed from how the backend code reads and writes each table.

| File | What it adds |
|---|---|
| `00_base_tables.sql` | Core tables the migrations assume already exist |
| `90_code_only_tables.sql` | Tables the code uses that no migration creates |
| `95_align_with_code.sql` | Columns the code uses that no migration adds |

## Set up from scratch

You need PostgreSQL running locally, and `backend/.env` set to `NODE_ENV=development` with a `localhost` `DB_HOST` and the right `DB_PASSWORD`. The frontend needs `FluidJobs.ai/.env.development.local` containing `REACT_APP_BACKEND_URL=http://localhost:8000`.

```
cd backend
node scripts/setup-local-db.js --reset
npm start
```

With the backend running, open a second terminal:

```
cd backend
node scripts/create-test-users.js
node scripts/seed-demo-data.js
```

`create-test-users.js` prints one login per staff role. Set `TEST_USER_PASSWORD` first to choose the password.

`seed-demo-data.js` creates the demo data through the API, the same way the screens do. It adds one client account, four jobs, twelve candidates spread across the hiring pipeline, and two items waiting for approval.

The demo candidates have no CV, so they are never scored by AI. To fill in sample match scores, skills and summaries, run this from the project root:

```
psql -h localhost -U postgres -d fluidjobs -f database/local-dev/demo-scores.sql
```

Every script refuses to run unless the database or backend is on your own machine.

## Features that need outside services

These features stay unavailable until you add the matching keys to `backend/.env`.

| Feature | Keys |
|---|---|
| Emails: invites, password reset codes, job notifications | `RESEND_API_KEY` or the `BREVO_*` / `EMAIL_*` settings |
| Interview scheduling and Google Calendar | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| AI mentor, job description generation, resume scoring | `SARVAM_API_KEY` |
| Careers page applications with a CV, image uploads | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Job cover image search | `UNSPLASH_ACCESS_KEY` |

Without email, new users can still be added. The Create User response includes the invite link, which you can open directly.
