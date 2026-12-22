import type { ReactNode } from "react";

/** The last word on a reading page: where it came from and what it is not. */
export default function SiteFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="site-footer">
      <div>{children}</div>
    </footer>
  );
}
