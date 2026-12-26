import { Command, Lockup, Out, SearchBox } from "@/components/bits";
import { SoundButton } from "@/components/sound";
import { useIndex } from "@/lib/api";
import { plural } from "@/lib/format";
import { to } from "@/lib/router";
import { INSTALL } from "@/shared/seo";

function Nav() {
  return (
    <nav aria-label="Main" className="nav [&_a:hover]:text-white">
      <a href={to("/packages")}>packages</a>
      <a href={to("/publish")}>publish</a>
      <a href="https://blood-lang.org/">blood-lang.org</a>
      <SoundButton />
    </nav>
  );
}

/** What this site is, below the logo. */
function Intro() {
  const { data: index } = useIndex();
  return (
    <div className="lines">
      <p><a className="stamp" href={to("/packages")}>{index ? plural(index.packages.length, "package") : "packages"}</a> for Blood.</p>
      <p>each version is a <a className="stamp" href={to("/publish")}>Git tag</a>.</p>
      <p>see <a className="stamp" href={to("/packages?cap=None")}>what they can access</a>.</p>
    </div>
  );
}

/** How to get Blood and add a package. */
function Install({ className }: { className: string }) {
  return (
    <section className={`lines ${className}`}>
      <p><strong className="stamp">install Blood</strong> in PowerShell.</p>
      <Command compact lines={[INSTALL]} />
      <p>or pick <a className="stamp" href="https://blood-lang.org/">other systems</a>.</p>
      <p className="mt-2.5">add a package, see <a className="stamp" href="https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md">all commands</a>.</p>
      <Command compact lines={["blood pkg add csv"]} />
    </section>
  );
}

/** For authors of packages. */
export function AddYourOwn() {
  return (
    <section className="lines">
      <p><strong className="stamp">add your own</strong> with a Git tag.</p>
      <Command compact lines={["git tag v0.1.0", "git push --tags"]} />
      <p>register it once, see <a className="stamp" href={to("/publish")}>how to</a>.</p>
      <p>new tags show up every hour.</p>
    </section>
  );
}

/** One line across the bottom of the window, always in view. */
export function Footer() {
  return (
    <footer className="footer">
      <div>
        <span>built by <Out href="https://github.com/R3DIANCE">R3DIANCE</Out><span className="max-md:hidden">. packages belong to their authors.</span></span>
        <span className="flex gap-3 sm:gap-5">
          <Out href="https://github.com/R3DIANCE/cells">index<span className="max-sm:hidden"> on GitHub</span></Out>
          <Out href="https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md"><span className="max-sm:hidden">package </span>docs</Out>
        </span>
      </div>
    </footer>
  );
}

/**
 * Every page: the logo and `side` on the left, the search box and the content in the middle down to the edge of the window,
 * and the menu, `aside` and how to install Blood on the right, above the footer. Small windows show these parts below each other, see `.shell`.
 */
export function Frame({ home = false, side, note, aside, below, children }: {
  /** Small windows show the install lines on the home page only. */
  home?: boolean;
  side: React.ReactNode;
  /** Below the search box. */
  note?: React.ReactNode;
  /** Above and below the install lines, in large windows only. */
  aside?: React.ReactNode;
  below?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="shell">
      <div className="column">
        <header className="order-2"><Lockup size={50} /></header>
        <div className="order-3"><Intro /></div>
        <div className="side order-7">{side}</div>
      </div>
      <div className="column">
        <div className="bar order-5"><SearchBox /></div>
        {note && <div className="order-6 -mt-1.5">{note}</div>}
        <main className="pane order-8">{children}</main>
      </div>
      <div className="column side">
        <div className="order-1"><Nav /></div>
        {aside && <aside className="hidden frame:block">{aside}</aside>}
        <Install className={home ? "order-4" : "hidden frame:block"} />
        {below && <div className="hidden frame:block">{below}</div>}
      </div>
    </div>
  );
}
