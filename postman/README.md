# Postman

| File | What it is |
|---|---|
| `franchisees-reports.postman_collection.json` | The website's API (`/api/...`): log in, the 4 reports, users |
| `local-demo.postman_environment.json` | `npm run demo` on your computer (demo admin login filled in) |
| `local-dev.postman_environment.json` | `npm run dev` on your computer (fill in your own email and password) |
| `production.postman_environment.json` | The Docker app on the office server: set `baseUrl` to `http://SERVER-IP:8080` |

## Import

Postman → **Import** → drop all the files in this folder. Pick an environment at the top right.

## Use the website API

1. Start the app (`npm run demo` or `npm run dev`), or pick **Office server (Docker)**.
2. Send **Auth → Log in**. Postman keeps the `fr_session` cookie and sends it with the next requests.
3. Send any report. Change `from` and `to` (YYYY-MM-DD, up to 35 days) in the environment.
4. **Admin** requests need an admin login; a franchisee gets 403. **Add user** saves the new id for
   **Change user** and **Turn user off**.
5. **Log out** is last on purpose.

Run everything at once: right-click the collection → **Run collection**, or from a terminal:

```bash
npx newman run postman/franchisees-reports.postman_collection.json -e postman/local-demo.postman_environment.json
```

## What each answer means

| Code | Meaning |
|---|---|
| 200 | OK |
| 400 | A date or a field is wrong; the message says which |
| 401 | Not logged in: send **Auth → Log in** first |
| 403 | Logged in, but only admins may do this |
| 409 | That email already has an account |
| 429 | Too many wrong logins; wait 15 minutes |
| 502 | SQL Server cannot be reached, or answered with an error (see `docker compose logs app`) |
| 503 | SQL Server is not set up yet (`MSSQL_*` missing) |
