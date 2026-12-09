"use client";

import * as React from "react";
import { Download, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { clearSecurityLog, loadSecurityLog, type SecurityEntry } from "@/lib/security";
import { exportSecurityLog } from "@/lib/export";
import { fmtInt } from "@/lib/analytics/format";
import { ChartCard, SectionCaption } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export function SecurityLogSection() {
  const [entries, setEntries] = React.useState<SecurityEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [confirmClear, setConfirmClear] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      setEntries(await loadSecurityLog());
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleClear = async () => {
    await clearSecurityLog();
    setConfirmClear(false);
    await refresh();
  };

  return (
    <div className="space-y-4">
      <SectionCaption>
        Every failed PIN attempt, timestamped in <strong>Port Moresby time (UTC+10)</strong>. Stored
        locally on this device; clearing requires the dashboard to be unlocked (it is).
      </SectionCaption>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant={entries.length ? "danger" : "success"}>
          {fmtInt(entries.length)} failed attempt{entries.length === 1 ? "" : "s"} logged
        </Badge>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="size-4" /> Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportSecurityLog(entries)}
            disabled={entries.length === 0}
          >
            <Download className="size-4" /> Export
          </Button>
          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <Button variant="danger" size="sm" onClick={() => void handleClear()}>
                Confirm clear
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmClear(true)}
              disabled={entries.length === 0}
            >
              <Trash2 className="size-4" /> Clear log
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">Loading…</CardContent>
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
              <ShieldCheck className="size-7" />
            </div>
            <div>
              <h3 className="text-base font-bold">No failed attempts</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Incorrect PIN entries on the lock screen will appear here with their UTC+10 timestamp.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <ChartCard title="Failed PIN attempts" description="Most recent first">
          <Table>
            <THead>
              <TR>
                <TH className="w-16">#</TH>
                <TH>Date (UTC+10)</TH>
                <TH>Time (UTC+10)</TH>
                <TH className="text-right">Consecutive attempt #</TH>
              </TR>
            </THead>
            <TBody>
              {entries.map((e, i) => (
                <TR key={e.id ?? i}>
                  <TD className="text-muted-foreground">{entries.length - i}</TD>
                  <TD className="font-medium">{e.dateLabel}</TD>
                  <TD className="tabular-nums">{e.timeLabel}</TD>
                  <TD className="text-right">
                    <Badge variant={e.attemptNumber >= 5 ? "danger" : "warning"}>{e.attemptNumber}</Badge>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </ChartCard>
      )}
    </div>
  );
}
