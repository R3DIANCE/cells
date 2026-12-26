import { useEffect } from "react";
import { Command, Out } from "@/components/bits";
import { CategoryRail } from "@/components/categories";
import { Frame } from "@/components/frame";
import { TITLES } from "@/shared/seo";

export function Step({ id, title, note, children }: { id?: string; title: string; note: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="band scroll-mt-2">
      <div className="rail">
        <h2 className="head">{title}</h2>
        <p className="text-muted-foreground">{note}</p>
      </div>
      <div className="max-w-[810px] min-w-0">{children}</div>
    </section>
  );
}

const pre = "overflow-x-auto bg-secondary px-4 py-2.5 text-[13px] leading-[1.65]";

export function Publish() {
  useEffect(() => { document.title = TITLES.publish; }, []);
  return (
    <Frame side={<CategoryRail />}>
      <div className="scroller">
      <h1 className="font-head text-[26px] leading-tight">publish a package</h1>
      <p className="mt-1 mb-3 max-w-[68ch] text-muted-foreground">
        Blood fetches packages straight from Git. Cells doesn't host your code: it reads your tags and makes them searchable.
      </p>
      <Step title="1. describe it" note={<>the comment above <code>Package</code> becomes the description. <code>caps: []</code> shows that it needs no host access.</>}>
        <pre className={pre}>
          <i className="tk-c not-italic">/// Fast slugs from any Unicode text.</i>{"\n"}
          Package {"{\n"}
          {"    name: "}<i className="tk-s not-italic">"slug"</i>{"\n"}
          {"    caps: []\n}"}
        </pre>
      </Step>
      <Step title="2. tag a version" note="tags look like v0.1.0. an indexed version never changes, even if its tag moves later.">
        <Command lines={["git tag v0.1.0 && git push --tags"]} />
      </Step>
      <Step title="3. register once" note="open a pull request that adds your repository. it is listed as @you/name.">
        <pre className={pre}>
          <i className="tk-c not-italic">// index/sources.json</i>{"\n"}
          {"{ "}<i className="tk-s not-italic">"repo"</i>: <i className="tk-s not-italic">"you/slug"</i>, <i className="tk-s not-italic">"category"</i>: <i className="tk-s not-italic">"Text and search"</i>{" }"}
        </pre>
        <p className="mt-2 text-muted-foreground">
          for packages in a subfolder, add <code className="text-white">"roots": ["pkg"]</code>. without a category it is listed under Other. later tags are picked up every hour.
        </p>
        <p className="mt-2"><Out href="https://github.com/R3DIANCE/cells/edit/main/index/sources.json">edit sources.json</Out></p>
      </Step>
      </div>
    </Frame>
  );
}
