import { useEffect } from "react";
import { Command, Out } from "@/components/bits";
import { INSTALL, Terminal } from "@/components/cli";
import { Step } from "@/pages/Publish";

const REPO = "https://github.com/R3DIANCE/cells";
const ARCHIVES = [
  ["Linux x64", "cells-linux-x86_64.tar.gz"],
  ["Linux arm64", "cells-linux-arm64.tar.gz"],
] as const;

const COMMANDS = [
  ["init [name]", "create a project"],
  ["add <pkg>...", "add packages, -d for tests only"],
  ["remove <pkg>...", "remove packages"],
  ["install", "fetch what package.blood asks for"],
  ["update [pkg]...", "resolve versions again"],
  ["upgrade", "replace cells itself with the latest release"],
  ["outdated", "list what has a newer version"],
  ["search <word>...", "search this index"],
  ["info <pkg>", "versions, access, size and dependencies"],
  ["list", "dependencies of the project, -a for all of them"],
  ["why <pkg>", "what brought a package in"],
  ["run, test, build, check", "the blood command, --watch repeats it when a source changes"],
  ["publish", "check that a package is ready to be listed"],
] as const;

export function Cli() {
  useEffect(() => {
    document.title = "Command line · Cells";
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div className="pt-12">
      <h1 className="font-head text-[32px] leading-tight">cells cli</h1>
      <p className="mt-2 mb-9 max-w-[68ch] text-muted-foreground">
        a package manager for Blood, written in Blood. it searches this index and hands the work to <code>blood pkg</code>, so your project works the same without it.
      </p>
      <div className="max-w-[810px]"><Terminal /></div>
      <div id="install" className="scroll-mt-4">
      <Step title="1. install it" note={<>needs <Out href="https://blood-lang.org/">Blood</Out> and Git.</>}>
        <h3 className="mb-2 text-muted-foreground">Windows, in PowerShell</h3>
        <Command lines={[INSTALL]} />
        <p className="mt-3 text-muted-foreground">
          checks the download, needs no administrator rights, and adds cells to your PATH. <Out href={`${REPO}/blob/main/cli/install.ps1`}>read the script</Out>
        </p>
        <h3 className="mt-8 mb-2 text-muted-foreground">Linux</h3>
        <p>download an archive, unpack it, and move <code>cells</code> to a folder on your PATH.</p>
        <p className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
          {ARCHIVES.map(([label, file]) => (
            <a key={file} className="text-primary hover:text-white" href={`${REPO}/releases/latest/download/${file}`}>{label}</a>
          ))}
          <Out href={`${REPO}/releases/latest`}>all files</Out>
        </p>
        <details className="group mt-8 border">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 text-muted-foreground hover:text-white [&::-webkit-details-marker]:hidden">
            <span className="text-primary group-open:rotate-90" aria-hidden="true">&gt;</span>build it from source, on macOS too
          </summary>
          <div className="px-5 pt-1 pb-5">
            <p className="mb-3 text-muted-foreground">
              needs Blood 0.0.23, Git, and clang 16 or newer. if clang is not on your PATH, name it in <code>BLOOD_CC</code>. on Windows, end the last line with <code>cells.exe</code>.
            </p>
            <Command lines={["git clone https://github.com/R3DIANCE/cells", "cd cells/cli", "blood build cells.main --release -o cells"]} />
          </div>
        </details>
      </Step>
      </div>
      <Step title="2. use it" note="in any Blood project.">
        <Command lines={["cells add csv"]} />
      </Step>
      <Step title="3. keep it current" note="cells tells you when a newer version is out.">
        <Command lines={["cells upgrade"]} />
        <p className="mt-3 text-muted-foreground">
          <code>cells upgrade --check</code> only compares: your cells, your Blood, and the version your project asks for.
        </p>
      </Step>
      <div id="commands" className="scroll-mt-4">
        <Step title="commands" note={<Out href={`${REPO}/tree/main/cli`}>manual and source</Out>}>
          <dl>
            {COMMANDS.map(([name, does]) => (
              <div key={name} className="grid gap-x-8 border-b py-2.5 sm:grid-cols-[15rem_minmax(0,1fr)]">
                <dt className="text-white">{name}</dt>
                <dd className="text-muted-foreground">{does}</dd>
              </div>
            ))}
          </dl>
        </Step>
      </div>
    </div>
  );
}
