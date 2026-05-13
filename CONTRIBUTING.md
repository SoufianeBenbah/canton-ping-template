# Contributing

Thanks for your interest in `canton-ping-template`! This is a minimal Canton
Network dApp meant as a starting point for new applications.

## Ground rules

- **Keep it small.** The goal of this template is to be the simplest possible
  Canton 3.x dApp that still does something real. PRs that add new features
  belong as separate examples, not in the core template.
- **No vendor coupling.** This template must work against any Canton 3.x
  participant (local sandbox, Splice devnet, Avicenne validator, etc.). Don't
  bake in references to a specific tenant, registry, or hostname.
- **All API calls go through `backend/src/ledger.ts`.** No raw `fetch` from
  `index.ts` or anywhere else.

## Development

```bash
# install
cd backend && npm install

# typecheck
npm run build

# run against the local sandbox
docker compose up canton-sandbox
LEDGER_API_TOKEN="$(cat docker/canton-sandbox/dev-token.txt)" \
  LEDGER_API_URL=http://localhost:7575 \
  npm run dev
```

## Submitting changes

1. Open an issue first for non-trivial changes — let's agree on direction
   before you spend time.
2. One logical change per PR.
3. The CI must be green. CI runs TypeScript compile + Docker build.
4. Update `README.md` if you change behavior visible to users.

## Releasing

Tag a commit `vX.Y.Z` on `main`. The `docker-publish` workflow builds a
multi-arch image and pushes it to `ghcr.io/<owner>/canton-ping-backend:vX.Y.Z`.

## License

By contributing, you agree that your contributions will be licensed under the
Apache License 2.0 (see [LICENSE](LICENSE)).
