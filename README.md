# Franchisee Reports (Docker)

The franchisee sales reports website and its API in **one Docker container**, with **Postgres** for users,
logins and stores, reading the sales **straight from SQL Server** on the office network.

```
Browser ──► app container (website + API, port 8080)
               ├── db container: Postgres (users, logins, stores)
               └── SQL Server on the office network (PaymentEntries, TransactionRegisters, SalesEntries, tenderTypeNames)
```

Pages: Daily summary, Sales types, Transactions, Items (all with Excel export), and for admins Users and Stores.
Franchisees only see the stores they are given.

## Run it on the office server

Needs Docker with Docker Compose, on a computer that can reach SQL Server and stays on.

```bash
git clone https://github.com/cheaphearom/franchisees-reports-docker.git
cd franchisees-reports-docker
cp .env.example .env
```

Fill in `.env` (it is never committed):

| Setting | What to put |
|---|---|
| `POSTGRES_PASSWORD` | any long random string (`openssl rand -hex 24`) |
| `SESSION_SECRET` | a long random string, 32+ characters (`openssl rand -hex 32`) |
| `APP_PORT` | the port people open, default `8080` |
| `COOKIE_SECURE` | `false` for plain `http://` on the office network; `true` behind https (tunnel or proxy) |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | the first admin |
| `MSSQL_SERVER` | SQL Server's office address, e.g. `192.168.101.181` |
| `MSSQL_PORT`, `MSSQL_DATABASE`, `MSSQL_USER`, `MSSQL_PASSWORD` | the SQL Server login (read-only, see below) |

Start it, then create the first admin:

```bash
docker compose up -d --build
```

```bash
docker compose exec app npx tsx scripts/create-admin.ts
```

Open `http://SERVER-IP:8080`, log in, add your stores on **Stores** (the code must be `Store_No` in SQL Server),
then add franchisees on **Users** and pick their stores. Remove `ADMIN_PASSWORD` from `.env` afterwards.

The database tables are created and updated by the app on every start. Postgres data lives in the `pgdata` volume,
so it survives restarts and rebuilds.

### Everyday commands

| Do | Command |
|---|---|
| See if it runs | `docker compose ps` |
| Logs | `docker compose logs -f app` |
| Update to the newest code | `git pull && docker compose up -d --build` |
| Restart after changing `.env` | `docker compose up -d` |
| Back up Postgres | `docker compose exec db pg_dump -U franchisees franchisees > backup.sql` |
| Stop | `docker compose down` (keeps the data; `down -v` deletes it) |

### Open it from outside the office

Only the website needs to be reachable; SQL Server and Postgres stay private. Either:

- **Cloudflare Tunnel** (no router change): `cloudflared tunnel` pointing to `http://localhost:8080`, then set `COOKIE_SECURE=true`.
- **Reverse proxy with HTTPS** (Caddy, nginx) on port 443 in front of port 8080, then set `COOKIE_SECURE=true`.

Don't publish plain `http` to the internet: logins would travel unencrypted.

## SQL Server

The app reads four tables, as they are named in your POS database. A **read-only login** is strongly recommended:

```sql
CREATE LOGIN reports_reader WITH PASSWORD = 'a-long-random-password';
USE YourDatabase;
CREATE USER reports_reader FOR LOGIN reports_reader;
GRANT SELECT ON dbo.PaymentEntries TO reports_reader;
GRANT SELECT ON dbo.TransactionRegisters TO reports_reader;
GRANT SELECT ON dbo.SalesEntries TO reports_reader;
GRANT SELECT ON dbo.tenderTypeNames TO reports_reader;
```

How the reports are made (`server/billing/sql.ts`, `server/billing/sqlServer.ts`):

- **Daily summary and Sales types:** SQL Server reads the day's payments and register rows (only the columns needed);
  the app adds them up and sends only the totals to the browser. Tender names come from `Tender_Type_Name`, or, when
  that is empty, from `tenderTypeNames` by the `Tender_Type` code (`01` and `1` both match).
- **Transactions and Items:** read one page at a time, with search.
- Every value goes to SQL Server as a parameter; the whole last day is included; stores are filtered in SQL.

Column names are in `DEFAULT_COLUMNS` in `server/billing/sql.ts`. If yours differ, put only the ones that differ in
`MSSQL_COLUMNS` in `.env`, as JSON. A column can be `null` (not in your table: shown as "–") or a list (added together):

```
MSSQL_COLUMNS={"payments":{"receipt":"Receipt No_"},"items":{"category":"Item_Category","total":["Net_Amount","VAT_Amount"]}}
```

Speed: if a report is slow, add indexes on the date columns (needs admin rights, changes no data):

```sql
CREATE INDEX IX_PaymentEntries_Date ON dbo.PaymentEntries ([Date]) INCLUDE ([Store_No], [Receipt_No], [Tender_Type], [Tender_Type_Name], [Amount_Tendered]);
CREATE INDEX IX_TransactionRegisters_Date ON dbo.TransactionRegisters ([Date]) INCLUDE ([Store_No], [Receipt_No], [Sales_Type], [Transaction_Type]);
CREATE INDEX IX_SalesEntries_Date ON dbo.SalesEntries ([Date], [Time], [Receipt_No]);
```

Billing rules (Company / Individual lists, VAT ÷ 11, Brown Point, top-ups, sales type names) are in `shared/billing.ts`.

## Develop on your computer

Needs Node.js 22+.

```bash
npm install
```

Try it with made-up data, no database needed (`admin@demo.local` / `demo-admin-1`, `franchisee@demo.local` / `demo-franchisee-1`):

```bash
npm run demo
```

With your own Postgres and SQL Server, put `DATABASE_URL` (e.g. `postgresql://user:pass@localhost:5432/franchisees`)
and the other settings in `.env`, then:

```bash
npm run db:migrate
```

```bash
npm run dev
```

Website on http://localhost:5173, API on http://localhost:8787. Checks: `npm run typecheck`, `npm test`, `npm run build`.
The Postman collection and environments are in `postman/`.

## Move users and stores from the old (Vercel/Neon) app

Export from Neon, then load into the container's Postgres (the tables are the same):

```bash
pg_dump --data-only --table=users --table=stores --table=user_stores "NEON_DATABASE_URL" > old-data.sql
```

```bash
docker compose exec -T db psql -U franchisees franchisees < old-data.sql
```

Do this on a fresh install, before adding users by hand.
