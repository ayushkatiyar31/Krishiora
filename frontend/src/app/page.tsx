import { defaultLocale, messages } from "@/config/messages";
import { Homepage } from "@/features/home/homepage";

type Props = {
  searchParams: Promise<{
    lang?: string | string[];
    topic?: string | string[];
  }>;
};

async function getLocale({ searchParams }: Props) {
  return (await searchParams).lang === "en" ? "en" : defaultLocale;
}

export async function generateMetadata(props: Props) {
  const { brand } = messages[await getLocale(props)];
  return { title: brand.name, description: brand.tagline };
}

export default async function HomePage(props: Props) {
  const { topic } = await props.searchParams;
  const initialTopic =
    topic === "plan" ||
    topic === "care" ||
    topic === "trade" ||
    topic === "manage"
      ? topic
      : "all";
  return (
    <Homepage locale={await getLocale(props)} initialTopic={initialTopic} />
  );
}
