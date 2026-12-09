"use client";

import { CalendarRange, Database, Lock, Menu } from "lucide-react";
import { SECTION_MAP } from "@/lib/sections";
import { useUiStore } from "@/lib/store/uiStore";
import { useDataStore } from "@/lib/store/dataStore";
import { fmtInt } from "@/lib/analytics/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";

export function TopBar() {
  const active = useUiStore((s) => s.active);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const lock = useUiStore((s) => s.lock);
  const dateRange = useDataStore((s) => s.analytics.totals.dateRange);
  const records = useDataStore((s) => s.analytics.totals.records);

  const section = SECTION_MAP[active];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <button
          className="rounded-md p-2 text-foreground hover:bg-subtle lg:hidden"
          onClick={toggleSidebar}
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-extrabold tracking-tight sm:text-xl">
            {section.label}
          </h2>
          <p className="hidden truncate text-xs text-muted-foreground sm:block">
            {section.caption}
          </p>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          {dateRange && (
            <Badge variant="navy" className="h-7 px-3 text-xs">
              <CalendarRange className="size-3.5" />
              {dateRange.startLabel} – {dateRange.endLabel}
            </Badge>
          )}
          <Badge variant="default" className="h-7 px-3 text-xs">
            <Database className="size-3.5" />
            {fmtInt(records)} records
          </Badge>
        </div>

        <ThemeToggle />

        <Button variant="outline" size="sm" onClick={lock} className="gap-1.5">
          <Lock className="size-4" />
          <span className="hidden sm:inline">Lock</span>
        </Button>
      </div>
    </header>
  );
}
