import { AuthPortalShell } from "@/components/AuthPortalShell";
import { isClerkServerConfigured } from "@/lib/auth/clerk-config";

export default function SignInPage() {
  return (
    <AuthPortalShell
      mode="sign-in"
      clerkConfigured={isClerkServerConfigured()}
    />
  );
}
