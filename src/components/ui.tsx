import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return (
    <button
      {...props}
      className={cx(
        "h-12 rounded-2xl px-5 font-semibold transition active:scale-[0.98] disabled:opacity-50",
        variant === "primary" && "bg-button-gradient text-white shadow-[0_6px_16px_-6px_rgb(21_128_61/0.55)]",
        variant === "ghost" && "border border-line bg-surface text-text shadow-sm",
        variant === "danger" && "border border-danger/40 bg-transparent text-danger",
        className,
      )}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        "h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base text-text outline-none placeholder:text-muted/60 focus:border-you focus:ring-2 focus:ring-you/20",
        className,
      )}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

/**
 * White card with a soft shadow and a colored strip along the top. The strip follows the tab's accent
 * (see AccentScope); pass accent="you" or "partner" for a person's card, or accent={false} for none.
 */
export function Card({
  className,
  children,
  accent = true,
  flush = false,
}: {
  className?: string;
  children: ReactNode;
  accent?: boolean | "you" | "partner" | "flame";
  /** No inner padding, for cards with full-bleed content such as a hero header. */
  flush?: boolean;
}) {
  const strip =
    accent === "you" ? "bg-you-gradient" : accent === "partner" ? "bg-partner-gradient" : accent === "flame" ? "bg-flame-gradient" : accent ? "bg-accent-gradient" : null;
  return (
    <section
      className={cx(
        "relative overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_24px_-12px_rgb(16_24_40/0.12)]",
        !flush && !/(^|\s)p-\d/.test(className ?? "") && "p-5", // a padding class passed in wins
        className,
      )}
    >
      {strip && <span aria-hidden className={cx("absolute inset-x-0 top-0 h-1.5", strip)} />}
      {children}
    </section>
  );
}
