"use client";

import { useRef } from "react";
import { cn } from "./cn";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

/** N single-digit boxes with paste, backspace and arrow-key support. Value is a plain digit string. */
export function OtpInput({ value, onChange, onComplete, length = 6, disabled, invalid, autoFocus }: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");
  // Keystrokes (or autofill) can arrive before React re-renders, so edit the latest value, not the rendered one.
  const latest = useRef(value);
  latest.current = value;

  function commit(next: string, focusIndex?: number) {
    const clean = next.replace(/\D/g, "").slice(0, length);
    latest.current = clean;
    onChange(clean);
    if (focusIndex !== undefined) refs.current[Math.min(focusIndex, length - 1)]?.focus();
    if (clean.length === length) onComplete?.(clean);
  }

  return (
    <div className="flex justify-center gap-2" role="group" aria-label="One-time code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, "");
            if (!typed) return;
            const cur = latest.current;
            commit(cur.slice(0, i) + typed + cur.slice(i + 1), i + typed.length);
          }}
          onPaste={(e) => {
            e.preventDefault();
            commit(e.clipboardData.getData("text"), length);
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const cur = latest.current;
              if (cur[i]) commit(cur.slice(0, i) + cur.slice(i + 1), i);
              else if (i > 0) commit(cur.slice(0, i - 1) + cur.slice(i), i - 1);
            } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
          }}
          className={cn(
            "size-11 rounded-lg border bg-card text-center text-lg font-semibold text-foreground sm:size-12",
            "transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
            invalid ? "border-destructive" : "border-border",
          )}
        />
      ))}
    </div>
  );
}
