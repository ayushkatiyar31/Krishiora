import { notFound } from "next/navigation";

// No privileged authentication or admin grant exists. Never consult SMS session hints here.
export default function AdminPage() {
  notFound();
}
