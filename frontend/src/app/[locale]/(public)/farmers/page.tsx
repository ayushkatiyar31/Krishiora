import { publicMetadata, publicContent } from "@/features/home/public-page";
import { Audience } from "@/features/home/audiences";
export function generateMetadata() {
  return publicMetadata("farmers");
}
export default async function Page() {
  return <Audience page="farmers" {...await publicContent()} />;
}
