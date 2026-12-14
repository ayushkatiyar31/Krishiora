import { notFound } from "next/navigation";
import { BookOpen, Leaf, Palette, Type } from "lucide-react";
import { messages } from "@/config/messages";
import { KrishioraLogo, BrandWordmark } from "@/components/brand";
import {
  PageContainer,
  SectionHeading,
  FeatureCard,
  LanguageSwitcher,
  VoiceActionButton,
  ResponsiveHeader,
  MobileBottomNavigation,
} from "@/components/shared";
import {
  Card,
  InformationCard,
  StatisticCard,
  Badge,
  StatusBadge,
  Separator,
  Avatar,
  Spinner,
  Skeleton,
  EmptyState,
  Alert,
  OfflineWarning,
} from "@/components/ui/display";
import {
  PasswordInput,
  PhoneInput,
  SearchInput,
  Textarea,
  Select,
  RadioGroup,
  Checkbox,
  Switch,
  TextInput,
} from "@/components/ui/forms";
import { Tabs } from "@/components/ui/interactive";
import {
  ButtonExamples,
  NameExample,
  OverlayExamples,
  RetryExample,
  ToastExample,
} from "./examples";

const { en, hi } = messages;
const t = en.ui,
  h = hi.ui;
const swatches = [
  "bg-primary",
  "bg-leaf",
  "bg-earth",
  "bg-background",
  "bg-card",
  "bg-ink",
  "bg-secondary-text",
  "bg-border",
  "bg-success",
  "bg-warning",
  "bg-error",
];
const types = [
  "page-title",
  "section-title",
  "card-title",
  "body-copy",
  "secondary-copy",
  "field-label",
  "caption",
  "font-semibold leading-relaxed",
];
const items = [Leaf, Palette, Type].map((icon, i) => ({
  icon,
  label: t.sections[i],
  href: "#part-" + i,
  active: i === 0,
}));

export default function DesignSystem() {
  if (process.env.NODE_ENV !== "development") notFound();

  const demos = [
    <div key="brand" className="tiles">
      <div className="grid justify-items-start gap-4">
        <KrishioraLogo />
        <p>{en.brand.tagline}</p>
      </div>
      <div lang="hi" className="grid justify-items-start gap-4">
        <KrishioraLogo locale="hi" />
        <p>{hi.brand.tagline}</p>
      </div>
      <div className="cluster">
        <KrishioraLogo compact />
        <BrandWordmark />
      </div>
    </div>,
    <div
      key="palette"
      className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6"
    >
      {swatches.map((color, i) => (
        <div key={color}>
          <div
            className={`mb-2 h-16 rounded-control border border-border ${color}`}
          />
          <p className="font-semibold">{t.colours[i]}</p>
          <p className="caption">{color.slice(3)}</p>
        </div>
      ))}
    </div>,
    <Tabs
      key="type"
      label={t.sections[2]}
      items={[
        {
          value: "hi",
          label: h.languages[0],
          content: <TypeSamples lang="hi" />,
        },
        {
          value: "en",
          label: t.languages[1],
          content: <TypeSamples lang="en" />,
        },
      ]}
    />,
    <div className="tiles" key="spacing">
      {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
        <div key={n} className="cluster">
          <span className="w-16">{n * 4} px</span>
          <span
            className="h-4 rounded bg-primary"
            style={{ width: n / 4 + "rem" }}
          />
        </div>
      ))}
    </div>,
    <ButtonExamples key="buttons" />,
    <div key="forms" className="tiles items-start" lang="hi">
      <NameExample />
      <PhoneInput label={h.phone} />
      <PasswordInput
        autoComplete="off"
        label={h.password}
        showLabel={h.show}
        hideLabel={h.hide}
      />
      <SearchInput label={h.search} placeholder={h.search} />
      <Select label={h.language} placeholder={h.choice}>
        {h.languages.map((l) => (
          <option key={l}>{l}</option>
        ))}
      </Select>
      <TextInput disabled label={h.disabled} />
      <Textarea label={h.notes} />
      <div className="grid gap-3">
        <Checkbox label={h.check} />
        <Switch label={h.switch} />
      </div>
      <RadioGroup
        label={h.radio}
        options={h.sizes.map((value) => ({ value, label: value }))}
      />
    </div>,
    <div key="cards" className="tiles">
      <Card>
        <div className="cluster">
          <Avatar name={en.brand.name} />
          <BrandWordmark />
        </div>
        <div className="my-4">
          <Separator />
        </div>
        <p>{en.brand.tagline}</p>
      </Card>
      <InformationCard title={t.info}>{t.intro}</InformationCard>
      <StatisticCard label={t.sections[1]} value={swatches.length} />
      <FeatureCard icon={BookOpen} title={t.feature}>
        {t.tip}
      </FeatureCard>
    </div>,
    <div key="badges" className="cluster">
      <Badge>{t.example}</Badge>
      <StatusBadge tone="info">{t.info}</StatusBadge>
      <StatusBadge tone="success">{t.success}</StatusBadge>
      <StatusBadge tone="warning">{t.warning}</StatusBadge>
      <StatusBadge tone="error">{t.error}</StatusBadge>
      <StatusBadge tone="offline">{t.offline}</StatusBadge>
    </div>,
    <div key="load" className="tiles">
      <Spinner label={t.loading} />
      <div lang="hi">
        <Skeleton label={h.loading} />
      </div>
    </div>,
    <div key="empty" className="tiles" lang="hi">
      <EmptyState>{h.empty}</EmptyState>
      <RetryExample />
    </div>,
    <OverlayExamples key="dialogs" />,
    <div key="alerts" className="grid gap-4">
      <div className="tiles">
        <Alert>{t.info}</Alert>
        <Alert tone="success">{t.success}</Alert>
        <Alert tone="warning">{t.warning}</Alert>
        <Alert tone="error">{t.error}</Alert>
        <OfflineWarning>{t.offline}</OfflineWarning>
      </div>
      <div>
        <ToastExample />
      </div>
    </div>,
    <div key="navigation" className="grid gap-6">
      <ResponsiveHeader items={items} label={t.nav} />
      <div className="mx-auto w-full max-w-sm">
        <p className="caption mb-2">{t.bottom}</p>
        <MobileBottomNavigation label={t.bottom} items={items} />
      </div>
    </div>,
    <div key="voice" className="grid gap-4">
      <p>{t.preview}</p>
      <LanguageSwitcher
        value="hi"
        label={t.language}
        labels={{ hi: h.languages[0], en: t.languages[1] }}
      />
      <div className="cluster" lang="hi">
        {(
          ["idle", "listening", "processing", "disabled", "error"] as const
        ).map((state, i) => (
          <VoiceActionButton key={state} state={state} label={h.voice[i]} />
        ))}
      </div>
    </div>,
  ];
  return (
    <main lang="en">
      <PageContainer>
        <div className="cluster justify-between">
          <KrishioraLogo />
          <Badge>{t.intro}</Badge>
        </div>
        <div className="mt-10 mb-8">
          <h1 className="page-title">{t.title}</h1>
          <p className="body-copy text-primary" lang="hi">
            {h.title}
          </p>
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label={t.title}
            className="hidden lg:sticky lg:top-4 lg:grid lg:max-h-[95dvh] lg:overflow-auto lg:p-2"
          >
            {t.sections.map((title, i) => (
              <a
                key={title}
                href={"#part-" + i}
                className="justify-start rounded-control px-2 text-sm font-medium hover:bg-secondary"
              >
                {title}
              </a>
            ))}
          </nav>
          <div className="grid min-w-0 gap-10">
            {demos.map((demo, i) => (
              <section className="min-w-0" key={demo.key} id={"part-" + i}>
                <div className="cluster mb-4">
                  <span className="font-semibold text-primary">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <SectionHeading>{t.sections[i]}</SectionHeading>
                </div>
                <Card>{demo}</Card>
              </section>
            ))}
          </div>
        </div>
      </PageContainer>
    </main>
  );
}

function TypeSamples({ lang }: { lang: "hi" | "en" }) {
  return (
    <div lang={lang} className="grid gap-3">
      {types.map((style, i) => (
        <p key={style} className={style}>
          {messages[lang].ui.type[i]}
        </p>
      ))}
    </div>
  );
}
