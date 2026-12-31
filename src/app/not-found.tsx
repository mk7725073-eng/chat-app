import Link from "next/link";
import { StatusScreen } from "@/components/brand/status-screen";

export default function NotFound() {
  return (
    <StatusScreen
      title="Page not found"
      text="Yeh page yahan nahi hai. Games home par milenge."
    >
      <Link href="/" className="btn btn-gold">
        Go to games
      </Link>
    </StatusScreen>
  );
}
