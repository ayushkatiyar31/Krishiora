import { publicMetadata, PublicView } from "@/features/home/public-page";
export function generateMetadata() {
  return publicMetadata("about");
}
export default async function Page() {
  return <PublicView page="about" />;
}
