# InsightForge Data Analyst Platform

InsightForge is a web application for exploring and understanding tabular data. Upload a spreadsheet, inspect its quality, run statistical and machine-learning analyses, and save the findings as reports.

## What it does

- Register and sign in to a personal workspace.
- Upload CSV, TSV, and XLSX datasets and preview their rows.
- Profile columns and inspect missing values, duplicates, outliers, and other data-quality indicators.
- Clean data while keeping derived dataset versions.
- Explore descriptive statistics, correlations, and generated insights.
- Run regression, clustering, classification, and forecasting analyses.
- Save analysis runs and create reports.
- Manage users and roles with the admin pages.

The analysis algorithms and file parsers are implemented in the application; uploaded data is stored in PostgreSQL. The project documentation in the app describes the supported upload limits and analysis details.

## Technology

- **Next.js 16**, **React 19**, and **TypeScript**
- **PostgreSQL** for persistent application and dataset data
- **Drizzle ORM / Drizzle Kit** for database access and schema management
- **Tailwind CSS** for styling and **Recharts** for charts

## How the application fits together

1. The browser loads pages from the Next.js App Router.
2. Pages and UI components call the app's API routes under `src/app/api`.
3. API routes use services in `src/lib` for authentication, dataset operations, parsing, and analysis.
4. The database client in `src/db/index.ts` connects to PostgreSQL using `DATABASE_URL`.
5. The database structure is defined in `src/db/schema.ts`; Drizzle Kit applies that structure to the database.

## Database design

This project uses **PostgreSQL**. The Drizzle schema in `src/db/schema.ts` is the source of truth for the tables. The app expects the database to exist before it runs; pushing the schema creates its tables and indexes.

### Tables

| Table | What it stores |
| --- | --- |
| `users` | User accounts, password hashes and salts, roles, profile information, and login timestamps. |
| `session_revocations` | Server-side revocation records for logged-out sessions; expired records are pruned during logout. |
| `datasets` | Dataset metadata, ownership, file details, row/column counts, status, and version information. |
| `dataset_columns` | Column names, positions, detected types, missing/unique counts, and profile information. |
| `dataset_rows` | Dataset row values as JSONB, along with their row indexes. |
| `analysis_runs` | Analysis pipeline status, rows processed, timing data, and results. |
| `insights` | Generated findings, category, severity, confidence, and related metrics. |
| `model_runs` | Regression, clustering, classification, forecasting, or correlation run configuration and results. |
| `reports` | Saved report titles, summaries, sections, and owners. |
| `activity_logs` | User actions and optional details for activity history. |

### Main relationships

- A user can own many datasets. Deleting a user cascades to their datasets and reports.
- A dataset can have many columns, rows, analysis runs, insights, model runs, and reports. Deleting a dataset cascades to these related records.
- `datasets.parent_id` records a parent dataset for version/cleaning lineage.
- Dataset rows and flexible analysis results use PostgreSQL `JSONB`, while frequently queried metadata is stored in typed columns.

The schema does not include demo seed data. Register an account in the app to create your first user.

## Run locally from scratch (Windows / PowerShell)

### 1. Install prerequisites

Install:

- **Node.js 22 or later** (includes npm).
- **PostgreSQL** and its command-line tools (`psql`).
- **Git**.

### 2. Clone the repository and install packages

```powershell
git clone https://github.com/GoDDlx/automated-data-analysis-platform.git
cd automated-data-analysis-platform
npm ci
```

### 3. Create a PostgreSQL database

Start the PostgreSQL service, then connect to its default local port (`5432`):

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

At the `postgres=#` prompt, create the app database and exit:

```sql
CREATE DATABASE app_db;
\q
```

If your PostgreSQL username or port is different, use those values in the connection URL in the next step. PostgreSQL may prompt for the password of the `postgres` user.

### 4. Configure local environment variables

Copy the example file:

```powershell
Copy-Item .env.example .env.local
```

Edit `.env.local` and set `DATABASE_URL` to match your PostgreSQL credentials. For example:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_POSTGRES_PASSWORD@127.0.0.1:5432/app_db
SESSION_SECRET=replace-with-a-long-random-secret
```

Replace the example password and secret with your own values. You can generate a random secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the generated value as `SESSION_SECRET`. Keep `.env.local` private; it is excluded from Git.

### 5. Create the tables

From the project directory, apply the schema to your database:

```powershell
node node_modules\drizzle-kit\bin.cjs push --config drizzle.config.ts
```

Drizzle Kit reads `DATABASE_URL` from `.env.local` and creates or updates the tables defined in `src/db/schema.ts`.

### 6. Start the development server

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then register an account and sign in. The development server uses Webpack for compatibility with environments where Next.js's native Turbopack binding is unavailable. Stop it with **Ctrl+C**.

### Run the production app with Docker Compose

Install Docker Desktop, then create a private Docker environment file:

```powershell
Copy-Item .env.docker.example .env.docker
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Generate two different values and replace the example values for `POSTGRES_PASSWORD` and `SESSION_SECRET` in `.env.docker`. Keep this file private; it is excluded from Git and Docker build contexts.

Build and start the app and PostgreSQL:

```powershell
docker compose --env-file .env.docker up --build -d
```

Create the database tables once the services are healthy:

```powershell
docker compose --env-file .env.docker exec app node node_modules/drizzle-kit/bin.cjs push --config drizzle.config.ts
```

Open [http://localhost:3000](http://localhost:3000). The database is stored in a Docker volume and is not exposed outside the Compose network. Stop the services with `docker compose --env-file .env.docker down`; this keeps the database volume. Do not use `down --volumes` unless you intend to delete the database data.

## Useful commands

```powershell
npm run dev       # Start the development server
npm run typecheck # Check TypeScript types
npm run lint      # Run ESLint
npm run build     # Create a production build
npm run start     # Serve a production build
```

For production, set `DATABASE_URL` and a strong, unique `SESSION_SECRET` of at least 32 characters in the hosting environment. The app refuses to create or validate sessions in production if the secret is missing or too short. Create the PostgreSQL database and apply the Drizzle schema before starting the application. Do not use the example secret in production.

When deploying schema changes to an existing database, apply the current Drizzle schema before starting the updated app. Logout revokes the current session on the server as well as clearing its HttpOnly cookie; tokens issued before server-side revocation was added must be reissued by signing in again.

## Project layout

```text
src/
  app/          Next.js pages and API routes
  components/   Shared UI and application views
  db/           PostgreSQL client and Drizzle schema
  lib/          Authentication, data services, parsers, and analysis algorithms
drizzle.config.ts
```

## License

No license file is currently included. All rights remain with the project author unless a license is added.
