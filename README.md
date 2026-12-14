# Krishiora · कृषिओरा

Intelligence for Every Acre.  
सही फसल। सही फैसला। बेहतर कमाई।

Krishiora is a Hindi-first agricultural platform for India. Phase 1 Step 1 provides a responsive brand page and a REST health endpoint. See [product context](docs/PROJECT_CONTEXT.md), [architecture](docs/ARCHITECTURE.md) and [progress](docs/DEVELOPMENT_PROGRESS.md).

## Local setup

Use Node.js 24.11+ on the 24.x line and npm 11. Run commands from the repository root. On Windows with PowerShell script restrictions, use `npm.cmd` in place of `npm`.

```sh
npm ci --prefix frontend
npm ci --prefix backend
```

For first-time setup in PowerShell, run `Copy-Item backend/.env.example backend/.env`. On macOS or Linux use `cp backend/.env.example backend/.env`. Keep existing local settings if already configured. The API reads these values from the process environment or backend/.env.

| Required backend variable | Local value | Meaning |
| --- | --- | --- |
| PORT | 4000 | Integer from 1 to 65535 |
| FRONTEND_ORIGIN | http://localhost:3000 | Single HTTP(S) origin without a trailing slash or path |

The frontend requires no variables. Keep local environment files out of Git.

## Development

Start one command in each terminal.

```sh
npm run dev --prefix frontend
npm run dev --prefix backend
```

Visit [the page](http://localhost:3000) and [the health endpoint](http://localhost:4000/api/v1/health). Expect HTTP 200 and `{"status":"ok"}`. From PowerShell run `Invoke-RestMethod http://localhost:4000/api/v1/health` or use `curl http://localhost:4000/api/v1/health` in a POSIX shell.

## Checks and production

```sh
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm run lint --prefix backend
npm run typecheck --prefix backend
npm test --prefix backend
npm run build --prefix frontend
npm run build --prefix backend
```

The automated test covers the API. Check the page manually at 320px and desktop widths for readable Hindi and English and no horizontal scrolling.

Stop development servers before using the same ports. Run each built application in a separate terminal.

```sh
npm start --prefix frontend
npm start --prefix backend
```
