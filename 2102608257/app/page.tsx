import { NoirAgenticLanding } from "@/components/landing/noir-agentic-landing";

export default function HomePage() {
  return <NoirAgenticLanding isAuthenticated={false} userEmail={null} />;
}
