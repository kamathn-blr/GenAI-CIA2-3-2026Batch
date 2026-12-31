import { AuthPortalShell } from "@/components/AuthPortalShell";
import { isClerkServerConfigured } from "@/lib/auth/clerk-config";

export default function SignUpPage() {
  return (
    <AuthPortalShell
      mode="sign-up"
      clerkConfigured={isClerkServerConfigured()}
    />
  );
}
