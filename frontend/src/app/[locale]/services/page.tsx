import { publicMetadata, PublicView } from "@/features/home/public-page";
export function generateMetadata() {
  return publicMetadata("services");
}
export default async function Page({
  searchParams,
}: PageProps<"/[locale]/services">) {
  return <PublicView page="services" topic={(await searchParams).topic} />;
}
