import { publicMetadata, PublicView } from "@/features/home/public-page";
export function generateMetadata() {
  return publicMetadata("top");
}
export default async function Page({ searchParams }: PageProps<"/[locale]">) {
  return <PublicView page="top" topic={(await searchParams).topic} />;
}
