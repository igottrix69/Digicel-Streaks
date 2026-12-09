"use client";

import * as React from "react";
import { X } from "lucide-react";
import { SECTIONS } from "@/lib/sections";
import { useUiStore } from "@/lib/store/uiStore";
import { useDataStore } from "@/lib/store/dataStore";
import { fmtInt } from "@/lib/analytics/format";
import { cn } from "@/lib/utils";
import { SectionIcon } from "./icons";

function NavItem({
  id,
  label,
  icon,
  active,
  onClick,
  variant = "normal",
}: {
  id: string;
  label: string;
  icon: string;
  active: boolean;
  onClick: () => void;
  variant?: "normal" | "action";
}) {
  if (variant === "action") {
    return (
      <button
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
          "bg-brand text-brand-fg shadow-sm hover:bg-brand-dark",
          active && "ring-2 ring-white/40",
        )}
      >
        <SectionIcon name={icon} className="size-5" />
        {label}
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
        "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground",
        active && "bg-sidebar-active font-semibold text-white",
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-6 -translate-y-1/2 rounded-r bg-brand" style={{ width: 3 }} />
      )}
      <SectionIcon name={icon} className="size-[18px] shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function Sidebar() {
  const active = useUiStore((s) => s.active);
  const setActive = useUiStore((s) => s.setActive);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebar = useUiStore((s) => s.setSidebar);
  const total = useDataStore((s) => s.analytics.totals.records);

  const action = SECTIONS.filter((s) => s.group === "action");
  const analysis = SECTIONS.filter((s) => s.group === "analysis");
  const data = SECTIONS.filter((s) => s.group === "data");

  return (
    <>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebar(false)}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Digicel_PNG_Red_Logo.png" alt="Digicel PNG" className="h-7 w-auto" />
          </div>
          <button
            className="rounded-md p-1 text-sidebar-foreground hover:bg-sidebar-hover lg:hidden"
            onClick={() => setSidebar(false)}
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="px-3 pb-2">
          <p className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-sidebar-muted">
            Streaks Dashboard
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {action.map((s) => (
            <div key={s.id} className="pb-2">
              <NavItem
                id={s.id}
                label={s.label}
                icon={s.icon}
                active={active === s.id}
                onClick={() => setActive(s.id)}
                variant="action"
              />
            </div>
          ))}

          <p className="px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-sidebar-muted">
            Analysis
          </p>
          {analysis.map((s) => (
            <NavItem
              key={s.id}
              id={s.id}
              label={s.label}
              icon={s.icon}
              active={active === s.id}
              onClick={() => setActive(s.id)}
            />
          ))}

          <p className="px-2 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-sidebar-muted">
            Data
          </p>
          {data.map((s) => (
            <NavItem
              key={s.id}
              id={s.id}
              label={s.label}
              icon={s.icon}
              active={active === s.id}
              onClick={() => setActive(s.id)}
            />
          ))}
        </nav>

        <div className="border-t border-sidebar-border px-5 py-3 text-[11px] text-sidebar-muted">
          <div className="flex items-center justify-between">
            <span>{fmtInt(total)} records</span>
            <span>v1.0</span>
          </div>
        </div>
      </aside>
    </>
  );
}
