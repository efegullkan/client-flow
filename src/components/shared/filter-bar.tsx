"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

export interface FilterDef {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}
export interface DateRangeDef {
  fromKey: string;
  toKey: string;
}

/** URL-driven search + filters. State lives in the query string so pages stay server-rendered. */
export function FilterBar({
  placeholder,
  filters = [],
  dateRange,
}: {
  placeholder: string;
  filters?: FilterDef[];
  dateRange?: DateRangeDef;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function update(next: Record<string, string>) {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    params.delete("page");
    const s = params.toString();
    router.replace(s ? `${pathname}?${s}` : pathname);
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function onSearch(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => update({ q: value.trim() }), 300);
  }

  const hasFilters = !!(sp.get("q") || filters.some((f) => sp.get(f.key)) || (dateRange && (sp.get(dateRange.fromKey) || sp.get(dateRange.toKey))));

  return (
    <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative min-w-52 flex-1">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} className="pl-8" aria-label="Search" />
      </div>
      {filters.map((f) => (
        <div key={f.key} className="sm:w-44">
          <Select aria-label={f.label} value={sp.get(f.key) ?? ""} onChange={(e) => update({ [f.key]: e.target.value })}>
            <option value="">{f.label}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      ))}
      {dateRange && (
        <div className="flex items-center gap-2">
          <Input type="date" aria-label="From date" className="w-36" value={sp.get(dateRange.fromKey) ?? ""} onChange={(e) => update({ [dateRange.fromKey]: e.target.value })} />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" aria-label="To date" className="w-36" value={sp.get(dateRange.toKey) ?? ""} onChange={(e) => update({ [dateRange.toKey]: e.target.value })} />
        </div>
      )}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            router.replace(pathname);
          }}
        >
          <X /> Clear
        </Button>
      )}
    </div>
  );
}
