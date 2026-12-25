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

/** Compact recommendation beside the logo. The full examples are on the command line's own page. */
export function CliBox() {
  return (
    <section aria-labelledby="cli-box" className="cli-box">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
        <h2 id="cli-box" className="font-head text-[17px] leading-tight text-white sm:text-[19px]">use the cells cli</h2>
        <p className="flex items-center gap-5 text-[14px]">
          <a className="hidden text-primary hover:text-white sm:inline lg:hidden xl:inline" href={to("/cli#commands")}>commands</a>
          <a className="bg-primary px-2.5 py-1 font-bold text-[#0a0a0a] transition-colors hover:bg-[#f23652]" href={to("/cli")}>get the cli</a>
        </p>
      </div>
      <pre className="mt-4 border bg-background px-4 py-3 font-sans text-[14px] leading-[1.65] whitespace-pre-wrap text-[#d0d0d0]">
        <span className="text-primary">&gt;</span> <span className="text-white">cells add csv</span><span className="caret" aria-hidden="true" />
        <span className="hidden sm:block">
          <b>csv</b><Dim>@0.0.23</Dim> CSV and TSV reading and writing{"\n"}
          {"  "}<Dim>access</Dim>    nothing{"\n"}
          <Dim>[1.61s]</Dim> 1 package added
        </span>
      </pre>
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
