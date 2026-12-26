import type { ReactNode } from "react";

export default function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  // Only the arriving heading moves. Fixed controls and deep links keep their positions.
  return <div className={`site-view ${className ?? ''}`}>{children}</div>;
}
