import { publicMetadata, publicContent } from "@/features/home/public-page";
import { Homepage } from "@/features/home/homepage";
export function generateMetadata() {
  return publicMetadata("top");
}
export default async function Page() {
  return <Homepage {...await publicContent()} />;
}
