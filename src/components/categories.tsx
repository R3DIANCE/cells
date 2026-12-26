import { CheckIcon } from "lucide-react";
import { useMemo } from "react";
import { useIndex } from "@/lib/api";
import { to } from "@/lib/router";
import { parseQuery, search } from "@/shared/search";

/** A line of the lists beside each page: a box, a name and a number of packages. */
export const OPTION = "group flex cursor-pointer items-center gap-2 py-[3px] text-[12px] leading-[18px] whitespace-nowrap text-[#c8c8c8] transition-colors hover:text-white";

/** Every category, looking like the filters of the package list and leading there. `id` ticks that package's category. */
export function CategoryRail({ id }: { id?: string }) {
  const { data: index } = useIndex();
  const categories = useMemo(() => (index ? search(index.packages, parseQuery(new URLSearchParams())).facets.category : []), [index]);
  const own = index?.packages.find((p) => p.id === id?.toLowerCase());
  const current = own && (own.category ?? "Other");
  const list = (
    <ul>
      {categories.map(({ value, count }) => {
        const on = value === current;
        return (
          <li key={value}>
            <a className={`${OPTION} ${on ? "text-white" : ""}`} aria-current={on ? "true" : undefined} href={to(`/packages?category=${encodeURIComponent(value)}`)}>
              <span aria-hidden="true" className={`grid size-3.5 shrink-0 place-content-center border transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-input/30 group-hover:border-primary"}`}>
                {on && <CheckIcon className="size-3" />}
              </span>
              <span className="min-w-0 flex-1 truncate">{value}</span>
              <span className="text-faint">{count}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
  return (
    <nav aria-label="Categories" className="side">
      <details className="lg:hidden">
        <summary className="cursor-pointer text-primary">categories{current && <span className="text-faint"> · {current}</span>}</summary>
        <div className="mt-2 max-w-md">{list}</div>
      </details>
      <div className="hidden lg:block">
        <h2 className="mb-1 text-[12px] text-faint">category</h2>
        {list}
      </div>
    </nav>
  );
}
