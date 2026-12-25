# cells

A command line for [Blood](https://blood-lang.org/) packages, written in Blood. It searches the [Cells index](https://github.com/R3DIANCE/cells), shows what a package may do on your machine, and hands the work to `blood pkg`. Your project stays an ordinary Blood project: without `cells`, every `blood` command works as before.

## Install

Windows, in PowerShell:

```powershell
irm https://r3diance.github.io/cells/install.ps1 | iex
```

It needs no administrator rights: `cells.exe` goes to `%LOCALAPPDATA%\Programs\cells`, which is added to your PATH. The options are at the top of [the script](install.ps1).

Linux: unpack the archive for your machine from [the latest release](https://github.com/R3DIANCE/cells/releases/latest) and move `cells` to a folder on your PATH. On macOS, [build it from source](#build-from-source).

`cells` needs Blood and Git. From then on, `cells upgrade` keeps it current.

## Build from source

Only if you prefer it to the installer. You need Blood 0.0.23, clang 16 or newer for the linker step, and Git. In this folder:

```sh
blood build cells.main --release -o cells        # cells.exe on Windows
```

If clang is not on your PATH, name it in `BLOOD_CC`. Then put the program in any folder on your PATH.

```sh
blood check && blood test && blood lint          # before you change something
```

## Commands

| | |
|---|---|
| `cells init [name]` | create a project; `--lib`, `--workspace` |
| `cells add <pkg>...` | add packages; `-d` for tests only. Also `a` |
| `cells remove <pkg>...` | also `rm` |
| `cells install` | fetch what `package.blood` asks for; `--frozen` never changes `package.lock`. With names, the same as `add`. Also `i` |
| `cells update [pkg]...` | resolve again. Also `up` |
| `cells upgrade` | replace `cells` itself with the latest release, after checking its checksum. `--check` only compares versions, of Blood too |
| `cells outdated` | what the index has a newer version of |
| `cells search <word>...` | also `s` |
| `cells info <pkg>` | versions, access, size, dependencies |
| `cells list` | dependencies of this package or workspace; `-a` for all of them. Also `ls` |
| `cells why <pkg>` | what brought a package in |
| `cells run`, `test`, `build`, `check` | the `blood` command with the same arguments; `--watch` runs it again when a source changes |
| `cells publish` | checks that a package is ready and shows how to list it. It pushes nothing |

A package is `csv`, `@owner/name`, either with `@1.2.3`, or anything `blood pkg add` takes: `github:owner/repo@v1.0.0`, a Git URL, `./folder`.

`cells add` prints what the package can reach before it runs. If the package needs access you have not allowed, `blood` changes nothing and exits with 3, and you repeat the command with `--caps` or `--allow-ffi`. Blood's own packages always have the compiler's version, so `csv@0.0.20` in a 0.0.23 project is refused with an explanation.

`cells` exits with the status of `blood` when `blood` did the work, 1 when something failed, 2 for a wrong command line, 127 when `blood` or `git` is missing and 130 after Ctrl+C in watch mode.

With `--watch` the program runs in a process group of its own, so that all of it can be ended. On Linux and macOS such a program cannot read from the terminal.

## Environment

| | |
|---|---|
| `CELLS_INDEX` | a local `index` folder to use instead of the downloaded one |
| `CELLS_INDEX_REPO` | the repository to fetch the index from; default `https://github.com/R3DIANCE/cells.git` |
| `CELLS_CACHE_DIR` | where the index is kept; default `%LOCALAPPDATA%\cells`, `$XDG_CACHE_HOME/cells` or `~/.cache/cells` |
| `CELLS_NO_UPDATE_CHECK` | set to `1` to never look for a newer `cells`. It is looked for at most once a day, and not where `CI` is set |
| `CELLS_LOG` | diagnostics on standard error: `error`, `warn`, `info`, `debug`, `trace` or `off`. `--verbose` is `debug` |
| `NO_COLOR` | no colour. It is also off when the output is not a terminal |

The index is a shallow Git checkout of `index/packages`, fetched again when it is more than an hour old. Without a connection the last copy is used, with a notice. `--offline` never fetches.

## Release

Raise the version in `main.blood` and `package.blood`, commit, and push a tag such as `cli-v0.2.0`. The `cli release` workflow builds and tests all systems, tries the installer, and publishes.

## Packages used

All come with Blood 0.0.23.

- `diff`: the changed lines of `package.blood` after add, remove and update.
- `fuzzy`: ranking in search, and "did you mean" for packages and commands.
- `git`: reads the repository for `publish` (commit, changes, tags) and checks the cached index. Fetching is left to the `git` program.
- `log`: `--verbose` and `CELLS_LOG`.
- `semver`: checks and compares versions.
- `verify`: property tests, not part of the program.
- `walk`: finds the packages of a workspace or repository, without what `.gitignore` names.
- `watch`: `--watch`.
