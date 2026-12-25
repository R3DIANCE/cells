import { Command } from "@/components/bits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { to } from "@/lib/router";
import type { PackageDetail } from "@/shared/types";

const Dim = ({ children }: { children: React.ReactNode }) => <span className="text-faint">{children}</span>;
const Plus = ({ children }: { children: React.ReactNode }) => <span className="text-white"><span className="text-primary">+</span> {children}</span>;

/** Real output of the program, shortened. */
const SESSIONS: Record<string, { typed: string; output: React.ReactNode }> = {
  add: {
    typed: "cells add csv",
    output: <>
      <b>csv</b><Dim>@0.0.23</Dim> CSV and TSV reading and writing{"\n"}
      {"  "}<Dim>access</Dim>    nothing{"\n"}
      {"  "}<Dim>C code</Dim>    no{"\n\n"}
      package.lock{"\n"}
      {"  "}<Plus>csv@0.0.23</Plus>{"\n\n"}
      <Dim>[1.61s]</Dim> 1 package added
    </>,
  },
  search: {
    typed: "cells search sqlite",
    output: <>
      <b>sql.sqlite</b><Dim>@0.0.23</Dim>{"\n"}
      <b>bsqlite</b><Dim>@0.0.23</Dim>{"\n"}
      <b>bsqlite.cabi</b><Dim>@0.0.23</Dim>{"\n"}
      <b>sql</b><Dim>@0.0.23</Dim>{"\n\n"}
      <Dim>[7ms]</Dim> 4 packages
    </>,
  },
  ask: {
    typed: "cells add http",
    output: <>
      <b>http</b><Dim>@0.0.23</Dim>{"\n"}
      {"  "}<Dim>access</Dim>    Clock, Fs, Net, Process, Random, Scheduler{"\n"}
      {"  "}<Dim>C code</Dim>    no{"\n"}
      {"  "}<span className="text-warning">warning</span>   its cryptography has not been audited{"\n\n"}
      Nothing was changed. If you trust http, allow what it asks for:{"\n"}
      {"  "}cells add http --caps Clock,Fs,Net,...
    </>,
  },
};

export function Terminal() {
  return (
    <Tabs defaultValue="add" className="flex min-w-0 flex-col gap-0 border bg-background">
      <TabsList aria-label="Examples" className="m-0 px-5 pt-3">
        {Object.keys(SESSIONS).map((name) => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}
      </TabsList>
      {Object.entries(SESSIONS).map(([name, { typed, output }]) => (
        <TabsContent key={name} value={name} className="m-0 p-0">
          <pre className="min-h-[285px] overflow-x-auto px-5 py-4 font-sans text-[14px] leading-[1.75] whitespace-pre-wrap text-[#d0d0d0]">
            <span className="text-primary">&gt;</span> <span className="text-white">{typed}</span><span className="caret" aria-hidden="true" />{"\n\n"}
            {output}
          </pre>
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Home page box that recommends the command line. */
export function CliBox() {
  return (
    <section aria-labelledby="cli-box" className="cli-box">
      <div className="flex min-w-0 flex-col items-start">
        <h2 id="cli-box" className="font-head text-[26px] leading-tight text-balance text-white">use the cells cli</h2>
        <p className="mt-4 max-w-[46ch] text-muted-foreground">
          find and add packages without leaving your terminal. it shows what a package can access before anything changes, and your project stays an ordinary Blood project.
        </p>
        <p className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4 lg:mt-auto lg:pt-7">
          <a className="bg-primary px-5 py-2.5 font-bold text-[#0a0a0a] transition-colors hover:bg-[#f23652]" href={to("/cli")}>get the cli</a>
          <a className="text-primary hover:text-white" href={to("/cli#commands")}>all commands</a>
        </p>
      </div>
      <Terminal />
    </section>
  );
}

/** `cells add` for the version shown, or null when the command would refuse it. */
function cellsAdd({ record, current, summary }: PackageDetail): string | null {
  const newest = current.version === summary.version;
  // Blood's own packages always have the version of the compiler.
  if (record.official) return newest && !record.removedIn ? `cells add ${record.id}` : null;
  return `cells add ${record.id}${newest ? "" : `@${current.version}`}`;
}

export function CliInstall({ d }: { d: PackageDetail }) {
  const add = cellsAdd(d);
  if (!add) return null;
  return (
    <div className="mt-4">
      <p className="mb-2 text-muted-foreground">or with the <a className="text-primary hover:text-white" href={to("/cli")}>cells cli</a></p>
      <Command lines={[add]} />
    </div>
  );
}
