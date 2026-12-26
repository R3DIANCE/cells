import { useIndex } from "@/lib/api";
import { to } from "@/lib/router";
import type { PackageSummary } from "@/shared/types";

/** Categories with their number of packages, the largest first and "Other" last. */
export function countCategories(packages: Pick<PackageSummary, "category">[]): [name: string, count: number][] {
  return [...Map.groupBy(packages, (p) => p.category ?? "Other")]
    .map(([name, items]): [string, number] => [name, items.length])
    .sort((a, b) => Number(a[0] === "Other") - Number(b[0] === "Other") || b[1] - a[1]);
}

export const categoryHref = (name: string) => to(`/packages?category=${encodeURIComponent(name)}`);

/** The categories beside a page, where the package list has its filters. `id` marks that package's category. */
export function CategoryRail({ id }: { id?: string }) {
  const { data: index } = useIndex();
  const packages = index?.packages ?? [];
  const own = packages.find((p) => p.id === id?.toLowerCase());
  const current = own && (own.category ?? "Other");
  const list = (
    <ul>
      {countCategories(packages).map(([name, count]) => (
        <li key={name}>
          <a
            className={`flex justify-between gap-3 py-0.5 transition-colors hover:text-destructive ${name === current ? "font-bold text-white" : "text-[#c8c8c8]"}`}
            aria-current={name === current ? "true" : undefined}
            href={categoryHref(name)}
          >
            <span>{name}</span><span className="font-normal text-faint">{count}</span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <nav aria-label="Categories" className="min-w-0 pt-5 xl:sticky xl:top-0 xl:max-h-svh xl:overflow-y-auto xl:pb-5">
      <details className="xl:hidden">
        <summary className="cursor-pointer text-primary">categories{current && <span className="text-faint"> · {current}</span>}</summary>
        <div className="mt-2 max-w-md">{list}</div>
      </details>
      <div className="hidden xl:block">
        <h2 className="mb-1 text-faint">category</h2>
        {list}
      </div>
    </nav>
  );
}
