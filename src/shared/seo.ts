/** Blood's own installer for Windows. It also puts blood.exe on PATH. */
export const INSTALL = "irm https://raw.githubusercontent.com/anomalyco/blood/HEAD/tools/install/install.ps1 | iex";

/** Titles of the pages, the same in the built files and after moving between pages. */
export const TITLES = {
  home: "Cells: packages for the Blood language",
  packages: "Browse Blood packages · Cells",
  publish: "Publish a Blood package · Cells",
  missing: "Not found · Cells",
} as const;
export const packageTitle = (id: string) => `${id}, a Blood package · Cells`;
