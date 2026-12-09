"use client";

/*
 * ⚠️  SECURITY CAVEAT — READ ME
 * -----------------------------------------------------------------------------
 * The PIN below is checked ENTIRELY IN THE BROWSER. A value hard-coded in
 * client-side code is NOT real security: anyone can read it in the JS bundle or
 * via dev tools. This is a deliberate *soft gate* to stop casual / over-the-
 * shoulder access to an internal tool — nothing more.
 *
 * For genuine protection, move the check server-side: replace `verifyPin` below
 * with a call to a Next.js route handler that compares against
 * `process.env.DASHBOARD_PIN`, or put the whole deployment behind Vercel
 * password protection / SSO. `verifyPin` is intentionally async and isolated so
 * that swap is a one-line change here.
 * -----------------------------------------------------------------------------
 */

import * as React from "react";
import { Lock, ShieldAlert } from "lucide-react";
import { DASHBOARD_PIN, PIN_COOLDOWN_MS, PIN_MAX_ATTEMPTS } from "@/lib/analytics/constants";
import { logFailedPin } from "@/lib/security";
import { useUiStore } from "@/lib/store/uiStore";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

const PIN_LENGTH = DASHBOARD_PIN.length;

/** Soft, client-side PIN check. Swap this for a server call for real security. */
async function verifyPin(pin: string): Promise<boolean> {
  // return fetch('/api/verify-pin', { method:'POST', body: JSON.stringify({ pin }) })
  //   .then(r => r.ok);
  return pin === DASHBOARD_PIN;
}

export function PinWall() {
  const unlock = useUiStore((s) => s.unlock);
  const [digits, setDigits] = React.useState<string[]>(Array(PIN_LENGTH).fill(""));
  const [error, setError] = React.useState<string | null>(null);
  const [failCount, setFailCount] = React.useState(0);
  const [cooldownUntil, setCooldownUntil] = React.useState(0);
  const [now, setNow] = React.useState(Date.now());
  const inputsRef = React.useRef<Array<HTMLInputElement | null>>([]);
  const checking = React.useRef(false);

  const cooling = cooldownUntil > now;
  const remaining = cooling ? Math.ceil((cooldownUntil - now) / 1000) : 0;

  React.useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  React.useEffect(() => {
    if (!cooling) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [cooling]);

  const reset = () => {
    setDigits(Array(PIN_LENGTH).fill(""));
    inputsRef.current[0]?.focus();
  };

  const submit = React.useCallback(
    async (pin: string) => {
      if (checking.current || cooling) return;
      checking.current = true;
      try {
        const ok = await verifyPin(pin);
        if (ok) {
          setError(null);
          setFailCount(0);
          unlock();
          return;
        }
        const next = failCount + 1;
        setFailCount(next);
        await logFailedPin(next).catch(() => {});
        if (next % PIN_MAX_ATTEMPTS === 0) {
          setCooldownUntil(Date.now() + PIN_COOLDOWN_MS);
          setError(
            `Too many incorrect attempts. Locked for ${Math.round(PIN_COOLDOWN_MS / 1000)}s.`,
          );
        } else {
          const left = PIN_MAX_ATTEMPTS - (next % PIN_MAX_ATTEMPTS);
          setError(`Incorrect PIN. ${left} attempt${left === 1 ? "" : "s"} left before a short lockout.`);
        }
        reset();
      } finally {
        checking.current = false;
      }
    },
    [cooling, failCount, unlock],
  );

  const handleChange = (index: number, value: string) => {
    const v = value.replace(/\D/g, "");
    if (!v) {
      setDigits((d) => {
        const n = [...d];
        n[index] = "";
        return n;
      });
      return;
    }
    setDigits((d) => {
      const n = [...d];
      // support pasting multiple digits
      const chars = v.split("");
      let i = index;
      for (const c of chars) {
        if (i >= PIN_LENGTH) break;
        n[i] = c;
        i += 1;
      }
      const nextFocus = Math.min(i, PIN_LENGTH - 1);
      inputsRef.current[nextFocus]?.focus();
      const joined = n.join("");
      if (joined.length === PIN_LENGTH && !n.includes("")) {
        void submit(joined);
      }
      return n;
    });
    setError(null);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < PIN_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    } else if (e.key === "Enter") {
      const joined = digits.join("");
      if (joined.length === PIN_LENGTH) void submit(joined);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex min-h-dvh flex-col items-center justify-center bg-background px-4">
      <div className="absolute right-4 top-4 no-print">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm animate-fade-in rounded-2xl border border-border bg-card p-8 shadow-card-hover">
        <div className="mb-6 flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/Digicel_PNG_Red_Logo.png"
            alt="Digicel PNG"
            className="mb-5 h-10 w-auto"
          />
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Lock className="size-5" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">Digicel Streaks</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            CVM Loyalty Streak Campaign — enter your access PIN
          </p>
        </div>

        <div className="flex justify-center gap-3" role="group" aria-label="PIN entry">
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <input
              key={i}
              ref={(el) => {
                inputsRef.current[i] = el;
              }}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label={`PIN digit ${i + 1}`}
              maxLength={PIN_LENGTH}
              disabled={cooling}
              value={digits[i]}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className={cn(
                "h-14 w-12 rounded-xl border bg-background text-center text-2xl font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                error ? "border-danger" : "border-input",
              )}
            />
          ))}
        </div>

        <div className="mt-4 min-h-[2.5rem] text-center">
          {error ? (
            <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-danger">
              <ShieldAlert className="size-4" />
              {cooling ? `Locked — try again in ${remaining}s.` : error}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Internal tool — authorised Mass Market / CVM users only.
            </p>
          )}
        </div>
      </div>

      <p className="mt-6 max-w-sm text-center text-[11px] leading-relaxed text-muted-foreground">
        This PIN is a soft gate checked in the browser and is <strong>not</strong> strong
        security. All data stays on this device.
      </p>
    </div>
  );
}
