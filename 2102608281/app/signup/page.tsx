import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";

export default function Signup() {
  return <AuthFrame eyebrow="START YOUR WORKSPACE" title="Create your account" description="A calmer way to work through the papers that matter.">
    <AuthForm mode="signup" />
    <p className="auth-foot">Already have an account? <Link href="/login">Sign in</Link></p>
  </AuthFrame>;
}
