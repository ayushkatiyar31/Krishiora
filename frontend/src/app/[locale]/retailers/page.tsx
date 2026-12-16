import { publicMetadata, PublicView } from "@/features/home/public-page";
export function generateMetadata() {
  return publicMetadata("retailers");
}
export default async function Page() {
  return <PublicView page="retailers" />;
}
