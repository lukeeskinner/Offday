# Offday

Offday turns a request into an editable watch or a one-time event search. The local application uses Next.js, FastAPI, PostgreSQL and a separate Python worker. It has a single development user per mode and no authentication. Keep both servers on loopback.

## Local setup

Install Node.js 22+, Docker Compose v2 and uv. From the repository root, initialize the local environment and migrate PostgreSQL.

```sh
cp -n .env.example .env
npm ci
docker compose up -d --wait postgres
cd backend
uv sync --frozen --python 3.12
uv run alembic upgrade head
```

Start these three commands in separate terminals from the repository root.

```sh
cd backend && uv run uvicorn api:app --host 127.0.0.1 --port 8000
```

```sh
cd backend && uv run python worker.py
```

```sh
npm run dev -- --hostname 127.0.0.1
```

Open [Today](http://127.0.0.1:3000). The API schema is at [FastAPI docs](http://127.0.0.1:8000/docs). Next proxies /api to FastAPI. Mutations require the X-Offday header set to 1.

### Try a watch

1. Leave OFFDAY_MODE=mock for a simulation without external calls. Enter “Find me live music in Salt Lake City this weekend for under $50.”
2. Choose **Keep looking**, review the dates and criteria, fill any missing fields and create the watch. Use a future weekend if today's listings have passed.
3. In **Watches**, select **Run now**. Check **Activity** for progress and **Today** for results. Save a plan and reload **Saved**. If a run stays queued, check that the worker is running with the same mode and database.
4. Try **Find now** in **Explore** for a one-time search. Comedy in Salt Lake City without a budget demonstrates a missing price.

Frequency is stored for future scheduling. Execution is manual. Dates are fixed when confirmed. One optional confirmed window on Today limits all results until cleared. Requiring confirmed availability also requires a known event end time. The initial profile and event times assume Mountain Time. Use Mountain Time cities for this version.

PostgreSQL uses a named volume. Stop the servers with Ctrl+C and use `docker compose down` to stop PostgreSQL while preserving the data. The former browser demo is separate.

## Live discovery

In the ignored root .env file set OFFDAY_MODE=live, SERPAPI_API_KEY, AWS_REGION=us-east-2 and BEDROCK_MODEL_ID=mistral.ministral-3-8b-instruct. Keep DATABASE_URL pointed at the migrated database. Use the standard AWS credential chain with permission to invoke the model in the selected Region. For a named profile, run `export AWS_PROFILE=offday` in both Python terminals before starting them. Restart both processes after any changes. Never put credentials in browser variables. Live calls can consume Bedrock usage and SerpApi credits. Mock and live records have separate owners.

- The API uses Strands and Bedrock to interpret text. Pydantic checks the reviewed criteria before storage. Dates span at most 91 inclusive days.
- The API queues a snapshot of the criteria. The worker claims one queued run using a PostgreSQL row lock. Only one run per watch can be in flight. A run has a 90-second execution timeout. Workers mark interrupted runs older than three minutes as failed. Retry manually.
- The worker requests the first page of [SerpApi Google Events](https://serpapi.com/google-events-api) with one retry on transport or server errors. It exposes preferences, confirmed availability, results and details to the agent. Strands selects indices into the provider records with bounded model and tool calls.
- Python checks city, dates, budget and schedule before upserting matches by user, title, city and start time. Listings need a parseable start time. If a match lacks a booking link, Offday makes up to six SerpApi Event Details requests per run. When a matching ticket link is unavailable, Offday can show the official Utah Jazz ticket page for home games or a venue website supplied by the provider. A missing year is inferred from a unique month and day within the requested interval. Missing prices are excluded under a budget cap. Without a cap they appear as unverified. Listed prices do not guarantee fees, availability or checkout totals.
- The UI polls /state for status, run history, activity and saved plans. Deleting a watch keeps past runs. The local queue can later be replaced by a message service that delivers run IDs to the execution logic.

## Checks

```sh
npm run lint
npm run build
npx --no-install tsc --noEmit
cd backend
uv run pytest -q
uv run ruff check --isolated --select E9,F,I .
uv run ruff format --check .
uv run alembic check
```

Pytest uses temporary SQLite databases and stubbed providers. Alembic checks the configured database. Before public deployment add authentication, per-user access controls, scheduling and location-aware time zones. Calendar sync, notifications and purchases are outside this milestone.
