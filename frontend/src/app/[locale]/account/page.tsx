import { AuthPage, authMetadata } from "@/features/auth/page";
export const generateMetadata = () => authMetadata("account");
export default function Account() {
  return <AuthPage page="account" />;
}
