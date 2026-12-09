"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Inbox, Upload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/lib/store/uiStore";
import { cn } from "@/lib/utils";

/** Big headline metric tile. */
export function KpiCard({
  label,
  value,
  sub,
  delta,
  accent = "navy",
  icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  delta?: { value: string; direction: "up" | "down" | "flat" } | null;
  accent?: "brand" | "navy" | "success" | "danger" | "warning" | "neutral";
  icon?: React.ReactNode;
}) {
  const accentBar: Record<string, string> = {
    brand: "bg-brand",
    navy: "bg-navy",
    success: "bg-success",
    danger: "bg-danger",
    warning: "bg-warning",
    neutral: "bg-muted-foreground",
  };
  return (
    <Card className="relative overflow-hidden">
      <span className={cn("absolute inset-y-0 left-0 w-1", accentBar[accent])} />
      <CardContent className="p-4 pl-5 pt-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {icon && <span className="text-muted-foreground">{icon}</span>}
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-extrabold tracking-tight tabular-nums">{value}</span>
          {delta && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-xs font-semibold",
                delta.direction === "up" && "text-success",
                delta.direction === "down" && "text-danger",
                delta.direction === "flat" && "text-muted-foreground",
              )}
            >
              {delta.direction === "up" && <ArrowUpRight className="size-3.5" />}
              {delta.direction === "down" && <ArrowDownRight className="size-3.5" />}
              {delta.value}
            </span>
          )}
        </div>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

/** Card wrapper for a chart with a title, optional right-hand controls and caption. */
export function ChartCard({
  title,
  description,
  actions,
  children,
  caption,
  className,
  bodyClassName,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  caption?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={className}>
      <div className="flex flex-col gap-2 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold tracking-tight">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
      {caption && (
        <div className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          {caption}
        </div>
      )}
    </Card>
  );
}

/** A labelled card section title with a one-line plain-English caption. */
export function SectionCaption({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground shadow-card">
      {children}
    </p>
  );
}

export function EmptyState({
  title = "No data yet",
  message = "Upload a streak-campaign export to populate this section.",
  icon,
}: {
  title?: string;
  message?: string;
  icon?: React.ReactNode;
}) {
  const setActive = useUiStore((s) => s.setActive);
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand">
          {icon ?? <Inbox className="size-7" />}
        </div>
        <div>
          <h3 className="text-base font-bold">{title}</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
        </div>
        <Button variant="brand" onClick={() => setActive("upload")} className="mt-1">
          <Upload className="size-4" />
          Upload a file
        </Button>
      </CardContent>
    </Card>
  );
}

/** Small panel used across sections to show a selected day's / item's detail. */
export function DetailPanel({
  title,
  onClose,
  children,
}: {
  title: React.ReactNode;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-brand">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h4 className="text-sm font-bold">{title}</h4>
        {onClose && (
          <button
            onClick={onClose}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>
      <div className="p-4">{children}</div>
    </Card>
  );
}

export function StatRow({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export function PageGrid({ children }: { children: React.ReactNode }) {
  return <div className="space-y-5">{children}</div>;
}
