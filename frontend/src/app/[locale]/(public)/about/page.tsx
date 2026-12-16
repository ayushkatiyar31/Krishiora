import { publicMetadata, publicContent } from "@/features/home/public-page";
import { PageContainer, SectionHeading } from "@/components/shared";
import {
  FileText,
  Wheat,
  Users,
  ClipboardList,
  Scale,
  UserCheck,
  ShieldCheck,
  Handshake,
  ChevronDown,
} from "lucide-react";
const stepIcons = [FileText, Wheat, Users, ClipboardList];
const principleIcons = [Scale, UserCheck, ShieldCheck, Handshake];
export function generateMetadata() {
  return publicMetadata("about");
}
export default async function Page() {
  const { content: t } = await publicContent();
  return (
    <>
      <section id="about" tabIndex={-1}>
        <PageContainer>
          <div className="max-w-3xl">
            <h1 className="page-title">{t.about}</h1>
            <p className="body-copy mt-3">{t.description}</p>
          </div>
          <h2 className="card-title mt-8">{t.work}</h2>
          <p className="secondary-copy">{t.proposal}</p>
          <ol className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {t.steps.map(([title, body], i) => {
              const Icon = stepIcons[i];
              return (
                <li key={title} className="flex items-start gap-3 lg:block">
                  <span className="mb-3 inline-flex items-center gap-2 rounded-control bg-primary px-3 py-2 font-semibold text-card">
                    {i + 1}
                    <Icon aria-hidden size={20} />
                  </span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="secondary-copy mt-1">{body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </PageContainer>
      </section>
      <section id="principles" className="bg-secondary">
        <PageContainer>
          <SectionHeading>{t.trust}</SectionHeading>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {t.principleList.map(([title, body], i) => {
              const Icon = principleIcons[i];
              return (
                <div key={title}>
                  <Icon aria-hidden className="mb-2 text-primary" size={28} />
                  <h3 className="card-title">{title}</h3>
                  <p className="mt-1">{body}</p>
                </div>
              );
            })}
          </div>
        </PageContainer>
      </section>
      <section id="faq" className="bg-card">
        <PageContainer>
          <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
            <SectionHeading>{t.faq}</SectionHeading>
            <div className="divide-y divide-border">
              {t.questions.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex min-h-12 hover:text-primary cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {question}
                    <ChevronDown
                      aria-hidden
                      className="shrink-0 text-primary group-open:rotate-180"
                    />
                  </summary>
                  <p className="secondary-copy pb-5 scroll-mt-28">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </PageContainer>
      </section>
    </>
  );
}
