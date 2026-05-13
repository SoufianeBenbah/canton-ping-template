# canton-ping-template

[![CI](https://github.com/REPLACE_OWNER/canton-ping-template/actions/workflows/ci.yml/badge.svg)](https://github.com/REPLACE_OWNER/canton-ping-template/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

A minimal, production-shaped [Canton Network](https://www.canton.network/) dApp
you can clone and extend. One Daml template (`Ping`), one TypeScript backend
(Express + native `fetch`), one multi-stage Dockerfile, and a docker-compose
for local development against a real Canton 3.x participant.

> **Status:** targets **Canton 3.4 / Daml SDK 3.4.x** and the [JSON Ledger API v2](https://docs.digitalasset.com/build/3.4/reference/json-api/openapi.html).

---

## What it does

A `Ping` contract has an `initiator` (signatory) and a `responder` (observer).
The `responder` can exercise the `Pong` choice, which archives the contract and
creates a new `Ping` with the parties swapped and the `count` incremented.
Self-pings (initiator == responder) are valid — useful for local testing on a
single participant.

The backend exposes a small HTTP API:

| Method & path                          | Description                                  |
| -------------------------------------- | -------------------------------------------- |
| `GET  /healthz`                        | Liveness/readiness probe.                    |
| `GET  /api/pings`                      | List active Ping contracts the operator sees.|
| `POST /api/pings`                      | Create a self-Ping (or pass `{"responder":"..."}`). |
| `POST /api/pings/:contractId/pong`     | Exercise the `Pong` choice.                  |

All ledger interaction goes through [`backend/src/ledger.ts`](backend/src/ledger.ts),
which talks to the participant's JSON Ledger API v2 with native `fetch`.

---

## Quickstart (local sandbox via docker-compose)

```bash
# 1. Bring up a single-node Canton 3.4 participant + the backend.
#    The sandbox image builds the DAR from ./daml and uploads it on startup.
docker compose up --build

# 2. In another terminal, talk to the backend.
curl http://localhost:8080/healthz
curl -X POST http://localhost:8080/api/pings | jq .
curl http://localhost:8080/api/pings | jq .

CID=$(curl -s http://localhost:8080/api/pings | jq -r '.[0].contractId')
curl -X POST "http://localhost:8080/api/pings/$CID/pong" | jq .
```

The sandbox runs with auth disabled and the backend uses a static unsigned JWT
shipped in `docker/canton-sandbox/dev-token.txt`. This is for local development
only — do not expose it.

For more realistic local stacks (multiple validators, Splice, observability),
see [`digital-asset/cn-quickstart`](https://github.com/digital-asset/cn-quickstart).

---

## Architecture

```
              HTTP / JSON
       client ─────────────►  canton-ping-backend (Node 22, Express)
                                      │
                                      │  POST /v2/commands/submit-and-wait
                                      │  POST /v2/state/active-contracts
                                      │  GET  /v2/state/ledger-end
                                      │  GET  /v2/parties
                                      ▼
                              Canton participant
                              (JSON Ledger API v2 on :7575)
```

Token modes are selected by env (see [`.env.example`](.env.example)):

- **Static** — set `LEDGER_API_TOKEN` to a verbatim bearer token. Use this for
  local sandboxes or any participant with `unsafe` JWT auth.
- **Auth0 M2M** — set `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`,
  `AUTH0_AUDIENCE`. The backend mints a JWT via the `client_credentials` flow
  and caches it until ~30 s before expiry.

---

## Repo layout

```
.
├── daml.yaml                          Daml project descriptor (SDK 3.4)
├── daml/Ping.daml                     The smart contract
├── backend/
│   ├── package.json                   Express + uuid; TS strict
│   ├── tsconfig.json
│   └── src/{index,ledger,auth}.ts     Express server / JSON API client / token manager
├── Dockerfile                         multi-stage; final image is distroless nodejs22:nonroot
├── docker-compose.yml                 local sandbox + backend
├── docker/canton-sandbox/             one-node Canton 3.4 image used by compose
└── .github/workflows/                 CI + docker-publish (ghcr.io on tag)
```

---

## Build the DAR

You need the [Daml SDK 3.4.x](https://docs.digitalasset.com/build/3.4/) installed.

```bash
daml build
# → .daml/dist/canton-ping-1.0.0.dar
```

The docker-compose sandbox does this for you automatically; only run it
yourself when targeting an external participant.

## Upload the DAR to a participant

```bash
# 1. Point at your participant's JSON API.
HOST=http://localhost:7575
TOKEN=...  # your JWT (Auth0 M2M, or unsigned dev token)

# 2. Upload (Canton 3.4 endpoint).
curl -X POST $HOST/v2/dars \
  --data-binary @.daml/dist/canton-ping-1.0.0.dar \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/octet-stream"

# 3. Verify it landed.
curl -X POST $HOST/v2/packages \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{}' | jq .
```

## Run the backend against an existing participant

```bash
cp .env.example .env       # then edit
cd backend
npm install
npm run dev
```

---

## Deploying it somewhere

This repo ships the application itself — Daml contract, backend, and a
container image. **Bring your own deployment.** The image works fine on any
container runtime that can reach a Canton 3.x participant:

- **Plain Docker host:** `docker run` with `LEDGER_API_URL` + auth env vars.
- **Kubernetes:** write your own `Deployment` + `Service`, or use a Helm chart
  / Kustomize overlay. Pass config via `envFrom: { secretRef: ... }`.
- **Serverless container runtimes** (Cloud Run, Fargate, Fly.io): set the
  env vars in your service config and point at a reachable participant URL.

The container image only needs:

| Env var               | Required | Notes                                                   |
| --------------------- | -------- | ------------------------------------------------------- |
| `LEDGER_API_URL`      | yes      | e.g. `http://participant.example.com:7575`              |
| `LEDGER_API_TOKEN`    | choose-1 | Static bearer token (sandbox / unsafe-JWT participants) |
| `AUTH0_DOMAIN`        | choose-1 | Auth0 tenant, e.g. `tenant.eu.auth0.com`                |
| `AUTH0_CLIENT_ID`     |          | Required with the AUTH0_* set                           |
| `AUTH0_CLIENT_SECRET` |          | Required with the AUTH0_* set                           |
| `AUTH0_AUDIENCE`      |          | Required with the AUTH0_* set                           |
| `APPLICATION_ID`      | no       | Default `canton-ping`                                   |
| `PORT`                | no       | Default `8080`                                          |

---

## Extending the contract

1. Edit `daml/Ping.daml` (add fields, choices, new templates).
2. `daml build` to rebuild the DAR.
3. Upload the new DAR — Canton vets it automatically.
4. Update `backend/src/ledger.ts` to call the new choices.

The `templateId` reference form is `#<package-name>:<Module>:<Template>`, where
`<package-name>` is whatever `daml.yaml` declares. Canton resolves the package
ID for you from its vetted DARs.

---

## Container image

CI publishes a multi-arch image (`linux/amd64`, `linux/arm64`) to GHCR on every
git tag matching `v*`:

```
ghcr.io/<owner>/canton-ping-backend:vX.Y.Z
ghcr.io/<owner>/canton-ping-backend:latest   # also tracks the latest release
```

To run it ad-hoc:

```bash
docker run --rm -p 8080:8080 \
  -e LEDGER_API_URL=http://host.docker.internal:7575 \
  -e LEDGER_API_TOKEN=... \
  ghcr.io/<owner>/canton-ping-backend:latest
```

---

## License

Apache License 2.0 — see [LICENSE](LICENSE).

This project is unaffiliated with Digital Asset; "Canton", "Canton Network",
and "Daml" are trademarks of their respective owners.
