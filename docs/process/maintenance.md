# Maintenance notes

Small, recurring jobs that no spec owns. Dependabot's own flow is in `CLAUDE.md` "Dependabot".

## The Playwright image of the CI shards (SPEC-058 AC 11)

The `test` job of `.github/workflows/tests.yml` runs in `mcr.microsoft.com/playwright:v<version>-noble`, pinned by digest, with the tag repeated in a comment. The image holds the browsers of exactly one Playwright
version, so the tag is the locked `@playwright/test` (`package-lock.json`).

Dependabot cannot update a `container:` image in a workflow, so **a Dependabot PR that bumps `@playwright/test` goes red** in `tests/core/ci-image.test.mjs` (a `core` job, so even a quick run shows it). Bump the image by hand
on that PR's branch before merging it:

1. `v=$(node -p 'require("@playwright/test/package.json").version')`
2. `curl -sI "https://mcr.microsoft.com/v2/playwright/manifests/v$v-noble" -H 'Accept: application/vnd.oci.image.index.v1+json' | grep -i docker-content-digest` gives the digest.
3. Put `image: mcr.microsoft.com/playwright:v<version>-noble@sha256:<digest> # v<version>-noble` into the `test` job.
4. `npm run prepush`, then check that the shards' step "Default sans is DejaVu Sans" is green on the full run.
