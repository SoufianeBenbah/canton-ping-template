# canton-sandbox (local Canton 3.4 participant)

This image bundles the open-source Daml SDK and runs `daml sandbox` — an
in-memory Canton 3.x participant + synchronizer with the JSON Ledger API
exposed on `:7575`. It's used by the top-level `docker-compose.yml` for local
development. **Not for production.**

## How auth works here

The sandbox is started with `--auth-jwt-hs256-unsafe canton-ping-dev-secret`.
That means any JWT signed with HMAC-SHA256 using the secret
`canton-ping-dev-secret` is accepted — fine for local dev, catastrophic
anywhere reachable from the outside world.

`dev-token.txt` contains a long-lived (year-9999) HS256-signed JWT compatible
with this setup. The compose file injects it into the backend via
`dev-token.env`.

Decoded payload:

```json
{
  "sub": "canton-ping",
  "aud": "https://canton.network.global",
  "scope": "daml_ledger_api",
  "exp": 9999999999
}
```

### Regenerating the dev token

```bash
SECRET="canton-ping-dev-secret"
HEADER='{"alg":"HS256","typ":"JWT"}'
PAYLOAD='{"sub":"canton-ping","aud":"https://canton.network.global","scope":"daml_ledger_api","exp":9999999999}'

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
HB=$(printf '%s' "$HEADER"  | b64url)
PB=$(printf '%s' "$PAYLOAD" | b64url)
SIG=$(printf '%s' "$HB.$PB" | openssl dgst -sha256 -hmac "$SECRET" -binary | b64url)
echo -n "$HB.$PB.$SIG" > dev-token.txt
printf 'LEDGER_API_TOKEN=%s\n' "$HB.$PB.$SIG" > dev-token.env
```

### Pointing the backend at a different participant

If you don't need the sandbox at all (e.g. you're developing against a Splice
devnet), unset `LEDGER_API_TOKEN`, set `AUTH0_*` instead, and override
`LEDGER_API_URL`:

```bash
docker compose run --rm \
  -e AUTH0_DOMAIN=... -e AUTH0_CLIENT_ID=... -e AUTH0_CLIENT_SECRET=... \
  -e AUTH0_AUDIENCE=https://canton.network.global \
  -e LEDGER_API_URL=https://your-participant.example.com \
  canton-ping-backend
```

## Troubleshooting

- **`daml sandbox` flags vary by SDK patch version.** This Dockerfile pins
  Daml SDK `3.4.11`. If you change it, double-check the flags by running
  `docker compose run --rm canton-sandbox daml sandbox --help`.
- **JSON API rejects the token with 401.** Decode the JWT at jwt.io and verify
  (a) it's HS256-signed with `canton-ping-dev-secret`, (b) `aud` matches what
  your sandbox config expects, (c) `exp` is in the future.
- **Health check stays unhealthy.** The participant takes ~15–30 s to start.
  If it stays down longer, run `docker compose logs canton-sandbox` and look
  for `Canton 3.4` startup errors.
- **You want a more realistic stack.** Use
  [`digital-asset/cn-quickstart`](https://github.com/digital-asset/cn-quickstart)
  — multi-validator, postgres-backed, full Splice. Heavy but accurate.
