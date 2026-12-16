import { SkipLink } from "@/features/home/public-link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/features/home/navigation";
import { publicContent } from "@/features/home/public-page";
export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const props = await publicContent();
  return (
    <div className="public-site" lang={props.locale}>
      <SkipLink label={props.content.skip} />
      <SiteHeader {...props} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter {...props} />
    </div>
  );
}
