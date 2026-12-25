/** Titles of the pages, the same in the built files and after moving between pages. */
export const TITLES = {
  home: "Cells: packages and CLI for the Blood language",
  packages: "Browse Blood packages · Cells",
  cli: "cells cli, a package manager for Blood · Cells",
  publish: "Publish a Blood package · Cells",
  missing: "Not found · Cells",
} as const;
export const packageTitle = (id: string) => `${id}, a Blood package · Cells`;
