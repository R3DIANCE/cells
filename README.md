# Cells

A searchable index of packages for the [Blood](https://blood-lang.org/) language.

Blood has no central registry: `blood pkg add` fetches packages from Git, by tag. Cells reads those tags, stores what it finds in this repository, and serves a site on top.

## Run it

```sh
bun install
bun dev          # http://localhost:3000
bun start        # production build and server
bun test
```

| Variable | Default | |
|---|---|---|
| `PORT` | `3000` | |
| `CELLS_DATA` | `./data` | download and visit counts (SQLite) and built archives. Keep it on a persistent disk |
| `CELLS_INDEX` | `./index` | the index to serve. Changes are picked up within 30 seconds, so a scheduled `git pull` is enough |
| `TRUST_PROXY` | | set to `1` behind a reverse proxy that sets `X-Forwarded-For` |
| `GITHUB_TOKEN` | `gh auth token` | raises GitHub's limit from 60 requests an hour, for indexing and archives |

## Add a package

Tag a version (`v0.1.0`), then add the repository to [`index/sources.json`](index/sources.json) in a pull request, or run:

```sh
bun run index add owner/repo          # every package.blood in the repository
bun run index add owner/repo pkg      # only those under pkg/
```

It is listed as `@owner/name`. Bare names belong to Blood's own packages. If two repositories of one owner use the same package name, the first one registered keeps it and the indexer warns about the other.

## The index

| Path | |
|---|---|
| `index/sources.json` | registered repositories, edited by hand |
| `index/packages/<id>.json` | one package with every version: commit, date, capabilities, dependencies, size |
| `index/readmes/<sha>.md` | READMEs by Git blob hash, so versions that share one store it once |
| `index/state.json` | tags already read, and the commit each pointed to |

`bun run index` reads only new tags. The `index` workflow runs it every hour and commits the result.

- An indexed version is never rewritten. If a tag moves later, the indexer warns and keeps the original commit.
- Each version has a digest of its files. When it equals the previous one, the version is shown as "same as before" and does not count as an update. Blood's own packages get a new version with every compiler release, changed or not.
- Categories, descriptions and the *early* and *unaudited* marks of Blood's own packages come from its [`pkg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/README.md).

## What the counts mean

- **Downloads** are `.tar.gz` archives fetched from Cells. `blood pkg add` goes straight to Git, so it is not included.
- **Visits** are package page views in a browser.

Both count a visitor once per package (and version, for downloads) a day. Visitors are recognised by a salted hash that is kept in memory and changes daily; no addresses are stored.

## API

| | |
|---|---|
| `GET /api/packages` | `q`, `category`, `cap`, `status`, `source` (repeatable), `sort`, `page` |
| `GET /api/packages/<id>` | details, README and links; `version` |
| `GET /api/download/<id>` | `.tar.gz` of the package folder; `version` |
| `GET /api/stats` | totals and categories |

`sort` is one of `popular`, `downloads`, `visits`, `newest`, `updated`, `dependents`, `name`, `relevance`.

## Licenses

The fonts in `src/fonts` are under the SIL Open Font License; the texts are beside them. READMEs in `index/readmes` belong to the authors of their packages.
