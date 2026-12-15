import { AuthPage, authMetadata } from "@/features/auth/page";
export const generateMetadata = () => authMetadata("login");
export default function Login() {
  return <AuthPage page="login" />;
}
