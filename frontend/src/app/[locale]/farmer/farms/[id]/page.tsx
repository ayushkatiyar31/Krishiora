import { FarmPage } from "@/features/farms/page";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <FarmPage mode="detail" id={(await params).id} />;
}
