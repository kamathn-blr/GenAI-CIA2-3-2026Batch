import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";

export default function Login() {
  return <AuthFrame eyebrow="WELCOME BACK" title="Sign in" description="Pick up where your research left off.">
    <AuthForm mode="login" />
    <p className="auth-foot">New to ResearchIQ? <Link href="/signup">Create an account</Link></p>
    <Link className="forgot" href="/forgot-password">Forgot your password?</Link>
  </AuthFrame>;
}
