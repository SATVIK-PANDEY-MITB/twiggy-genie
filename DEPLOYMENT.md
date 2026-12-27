# Deployment

**Status: live at https://twiggy-genie-sesh.onrender.com since 26 December 2026.** Its database has been a free Neon project in Singapore since 27 December, which does not expire. The production build was started locally in production mode against a real Postgres server and checked. CI builds the Docker image, starts it on Postgres and checks its health on every push.

## What the host must support

One always-running Node 22 process, long HTTP responses (SSE) and outbound HTTPS. Serverless functions do not fit: the order clock and live streams need a process that stays up.

## Recommended: Render with Neon

| Part | Plan | Limit that matters |
|---|---|---|
| Render web service | Free | 750 hours a month. Sleeps after 15 minutes without requests, then needs about a minute to wake |
| Neon Postgres | Free | 100 compute hours a month, sleeps after 5 idle minutes, data does not expire |

Limits were read from the providers' documentation on 23 December 2026, so check them again.

**Staying awake.** On Render the app visits its own `/api/live` every 10 minutes (`KEEP_AWAKE`, `server/src/awake.ts`). On 27 December the site answered in 0.25 seconds after 18 minutes without visitors. This is a workaround: it does not prevent restarts by Render, and it uses up to 744 of the 750 free hours, so run no other free service in the same workspace. In a 31-day month only 6 hours are left for others, and when the hours run out Render stops every free service until the next month. A paid instance (`plan: 0.5c-512mb` in `render.yaml`) is the dependable option.

### Steps

1. **Database.** Create a Neon project in Singapore and copy its pooled connection string, which ends in `sslmode=require`. It contains a password, so paste it only into Render.
2. **Service.** In Render choose New, Blueprint, and select the repository. Paste the connection string when asked for `DATABASE_URL`.
3. **First start.** Tables are created and the catalogue is loaded automatically. The app reads its own address from Render.
4. **Gemini key.** On the service's Environment page add `LLM_API_KEY`. Until then the offline engine answers.
5. **Check it.** Run the smoke test below, then place one order in the browser.

**Changing the database later:** edit `DATABASE_URL` on the Environment page and deploy. A new database starts without the old accounts and orders. If the address is wrong, the deploy fails and the running version stays up.

**Optional Groq backup.** In the service's Environment page set `LLM_FALLBACK_PROVIDER` to `openai`, `LLM_FALLBACK_MODEL` to `openai/gpt-oss-120b`, `LLM_FALLBACK_BASE_URL` to `https://api.groq.com/openai/v1` and `LLM_FALLBACK_API_KEY` to your key.

For another provider change `LLM_MODEL` and `LLM_BASE_URL`. `.env.example` explains every variable.

### Smoke test

```powershell
$u = "https://YOUR-SERVICE.onrender.com"
```
```powershell
Invoke-RestMethod "$u/api/health"
```
```powershell
npm run eval -- --url=$u --only=1,2,3
```

`/api/health` must report `database: ok` and the engine you configured. If it says `rules`, no LLM is in use. The eval command uses your LLM key and costs a little.

## Anywhere else

```powershell
docker build -t twiggy-genie .
```
```powershell
docker run -p 8787:8787 --env-file .env.production twiggy-genie
```

Put HTTPS in front of it. Session cookies are `Secure` in production, so plain HTTP logins fail. The app expects exactly one proxy in front (`trust proxy` in `app.ts`). With more, set `CLIENT_IP_HEADER` to the header your edge overwrites with the visitor's address, or all visitors share one rate limit. On Render this is automatic.

## Running it

- **Releasing:** a push to `main` runs CI but does not deploy. In Render choose Manual Deploy, then Deploy latest commit.
- **Logs** contain error messages only, never chat text, tokens or SQL parameters.
- **Restarting** is safe at any time. Active orders continue from their placing time.
- **One instance only**, because live events are in memory.
- **Rollback:** redeploy the previous commit. There are two migrations. The second only adds tables and columns, so the older version keeps working with it.
- **App updates:** the service worker always asks the network for pages first, so users get a new version on their next visit.
- **Leaked key:** replace it at the provider and in Render. A leaked MCP token is revoked on the Connect screen.
