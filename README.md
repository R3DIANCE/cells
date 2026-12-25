# Cells

A searchable index of packages for the [Blood](https://blood-lang.org/) language.

**https://r3diance.github.io/cells/**

Blood has no central registry: `blood pkg add` fetches packages from Git, by tag. Cells reads those tags, stores what it finds in this repository, and publishes a static site from it.

## Run it

With [Node.js](https://nodejs.org/) 22.18 or newer:

```sh
npm install
npm run metrics  # usage and download numbers, needs `gh auth login` or GITHUB_TOKEN
npm run dev      # http://localhost:3000
npm test
```

Or with [Bun](https://bun.com/):

```sh
bun install
bun run --bun metrics
bun run --bun dev
bun test
```

`--bun` runs the script on Bun itself; without it, `bun run` uses Node when it is installed. The rest of this page writes `npm run`, and either works.

`SITE_URL=https://you.github.io/cells npm run build` writes the site to `dist/`. The `site` workflow does all of this every hour and on each push, and deploys to GitHub Pages. There is no server or database: search runs in the browser, over JSON files written by the build.

## Command line

[`cli/`](cli/README.md) holds `cells`, a command line written in Blood that searches this index and adds packages through `blood pkg`:

```sh
cells search http
cells add csv
cells upgrade    # cells itself
```

Install it on Windows, in PowerShell:

```powershell
irm https://r3diance.github.io/cells/install.ps1 | iex
```

Linux archives are in [the latest release](https://github.com/R3DIANCE/cells/releases/latest). On macOS, or if you prefer, [build it from source](cli/README.md#build-from-source).

## Add a package

Tag a version (`v0.1.0`), then add the repository to [`index/sources.json`](index/sources.json) in a pull request. That is all an author has to do.

Maintainers can do the same from a checkout, which also reads the tags right away:

```sh
npm run index add owner/repo          # every package.blood in the repository
npm run index add owner/repo pkg      # only those under pkg/
```

It is listed as `@owner/name`. Bare names belong to Blood's own packages. If two repositories of one owner use the same package name, the first one registered keeps it and the indexer warns about the other.

## The index

| Path | |
|---|---|
| `index/sources.json` | registered repositories, edited by hand |
| `index/packages/<id>.json` | one package with every version: commit, date, capabilities, dependencies, size |
| `index/readmes/<sha>.md` | READMEs by Git blob hash, so versions that share one store it once |
| `index/state.json` | tags already read, and the commit each pointed to |

`npm run index` reads only new tags. The `site` workflow runs it every hour and commits the result.

- An indexed version is never rewritten. If a tag moves later, the indexer warns and keeps the original commit.
- Each version has a digest of its files. When it equals the previous one, the version is shown as "same as before" and does not count as an update. Blood's own packages get a new version with every compiler release, changed or not.
- Categories, descriptions and the *early* and *unaudited* marks of Blood's own packages come from its [`pkg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/README.md).

## Where the numbers come from

- **Used by** is how many public repositories have the package in a `package.lock` at their root, directly or through another package. The list of repositories comes from [Blood Watch](https://github.com/anomalyco/blood-watch). The package's own repository is not counted.
- **Downloads** are GitHub's own counts for the archives in this repository's [releases](https://github.com/R3DIANCE/cells/releases). `blood pkg add` goes straight to Git, so it is not included. Archives contain the license of the repository they come from; packages without a license GitHub recognises get none.

GitHub does not say how often a page is visited, so visits are not shown.

## Data

The site's own files can be used as an API: `data/index.json`, `data/p/<id>.json` for the latest version and `data/p/<id>/<version>.json` for others.

## Licenses

The fonts in `src/fonts` are under the SIL Open Font License; the texts are beside them. READMEs in `index/readmes` and the archives in releases belong to the authors of their packages.
