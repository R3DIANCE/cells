import { useEffect } from "react";
import { Command, Out } from "@/components/bits";
import { Terminal } from "@/components/cli";
import { Step } from "@/pages/Publish";

const COMMANDS = [
  ["init [name]", "create a project"],
  ["add <pkg>...", "add packages, -d for tests only"],
  ["remove <pkg>...", "remove packages"],
  ["install", "fetch what package.blood asks for"],
  ["update [pkg]...", "resolve versions again"],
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
      <Step title="1. what you need" note="there is no ready-made download yet, so you build it once.">
        <p>
          <Out href="https://blood-lang.org/">Blood 0.0.23</Out>, Git, and clang for linking. if clang is not on your PATH, name it in <code>BLOOD_CC</code>.
        </p>
        <p className="mt-3 text-muted-foreground">tested on Windows and Linux. it has not been tried on macOS.</p>
      </Step>
      <Step title="2. build it" note={<>on Windows, end the last line with <code>cells.exe</code>.</>}>
        <Command lines={["git clone https://github.com/R3DIANCE/cells", "cd cells/cli", "blood build cells.main --release -o cells"]} />
      </Step>
      <Step title="3. use it" note="first move the program to a folder on your PATH.">
        <Command lines={["cells add csv"]} />
      </Step>
      <div id="commands" className="scroll-mt-4">
        <Step title="commands" note={<Out href="https://github.com/R3DIANCE/cells/tree/main/cli">source and full manual</Out>}>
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
