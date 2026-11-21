"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Sets data-section from the current tab so cards and the nav pick up that tab's accent colors. */
export function AccentScope({ children }: { children: ReactNode }) {
  const path = usePathname();
  const section = path === "/" ? "today" : (path.split("/")[1] ?? "today");
  return (
    <div data-section={section} className="flex min-h-dvh flex-col">
      {children}
    </div>
  );
}
