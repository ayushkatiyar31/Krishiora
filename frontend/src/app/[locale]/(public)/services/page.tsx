import { publicMetadata, publicContent } from "@/features/home/public-page";
import { PageContainer } from "@/components/shared";
import { ServiceGuide } from "@/features/home/service-guide";
import { paths } from "@/features/home/routes";
export function generateMetadata() {
  return publicMetadata("services");
}
export default async function Page({
  searchParams,
}: PageProps<"/[locale]/services">) {
  const { locale, content: t } = await publicContent();
  const { topic } = await searchParams;
  const initialTopic =
    topic === "plan" ||
    topic === "trade" ||
    topic === "care" ||
    topic === "manage"
      ? topic
      : "all";
  return (
    <section id="services" tabIndex={-1}>
      <PageContainer>
        <h1 className="page-title">{t.services}</h1>
        <h2 className="card-title mt-5">{t.title}</h2>
        <p className="secondary-copy mt-2">{t.status}</p>
        <ServiceGuide
          path={paths.services}
          locale={locale}
          initialTopic={initialTopic}
          filters={t.filters}
          filter={t.filter}
          modules={t.modules}
          count={t.count}
          upcoming={t.upcoming}
          saathiDiscovery={t.saathiDiscovery}
        />
      </PageContainer>
    </section>
  );
}
