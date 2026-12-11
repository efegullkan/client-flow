import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const disabled = "pointer-events-none opacity-50";
  return (
    <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-2">
        <Link aria-label="Previous page" href={href(page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), page <= 1 && disabled)} aria-disabled={page <= 1}>
          <ChevronLeft /> Prev
        </Link>
        <span className="tabular-nums">
          {page} / {pages}
        </span>
        <Link aria-label="Next page" href={href(page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), page >= pages && disabled)} aria-disabled={page >= pages}>
          Next <ChevronRight />
        </Link>
      </div>
    </div>
  );
}
