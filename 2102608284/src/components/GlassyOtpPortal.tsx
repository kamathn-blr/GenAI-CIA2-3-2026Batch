"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AuthenticateWithRedirectCallback,
  useAuth,
  useSignIn,
  useSignUp,
} from "@clerk/nextjs";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  RotateCw,
  ShieldCheck,
} from "lucide-react";

type AuthMode = "sign-in" | "sign-up";
type OtpPhase =
  | "email"
  | "otp"
  | "verifying"
  | "connecting"
  | "merging"
  | "verified";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

// 3x2 balanced geometric constellation offsets (for 6-digit Clerk OTP)
const CONSTELLATION_OFFSETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: -78, y: -46 },
  { x: 0, y: -64 },
  { x: 78, y: -46 },
  { x: -78, y: 46 },
  { x: 0, y: 64 },
  { x: 78, y: 46 },
];

// Subtle celebratory sparks radiating once behind the verified checkmark
const VERIFIED_SPARKS: ReadonlyArray<{ tx: number; ty: number; color: string }> = [
  { tx: 0, ty: -46, color: "#6ee7b7" },
  { tx: 34, ty: -32, color: "#22d3ee" },
  { tx: 48, ty: 0, color: "#34d399" },
  { tx: 34, ty: 32, color: "#a7f3d0" },
  { tx: 0, ty: 46, color: "#34d399" },
  { tx: -34, ty: 32, color: "#22d3ee" },
  { tx: -48, ty: 0, color: "#6ee7b7" },
  { tx: -34, ty: -32, color: "#a7f3d0" },
];

// Horizontal rest positions (centered around 0)
function getRowOffset(index: number): { x: number; y: number } {
  const step = 46; // 40px tile + 6px gap (fits cleanly down to 360px mobile)
  const center = (CODE_LENGTH - 1) / 2;
  return { x: (index - center) * step, y: 0 };
}

function getSafeRedirectUrl(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/";
}

function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 1) return trimmed || "your inbox";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  return `${local.slice(0, 2)}${"•".repeat(Math.min(Math.max(local.length - 2, 3), 5))}${domain}`;
}

function extractClerkError(err: unknown): string {
  if (!err || typeof err !== "object") {
    return "Something went wrong. Please try again.";
  }
  const maybe = err as {
    longMessage?: string;
    message?: string;
    errors?: Array<{ longMessage?: string; message?: string }>;
  };
  return (
    maybe.longMessage ||
    maybe.errors?.[0]?.longMessage ||
    maybe.errors?.[0]?.message ||
    maybe.message ||
    "Authentication request failed. Please try again."
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.3-2.05 3.01l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.18-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.76 0 5.08-.91 6.77-2.48l-3.31-2.57c-.92.62-2.09.99-3.46.99-2.66 0-4.92-1.8-5.73-4.22H2.85v2.65C4.53 19.72 8 22 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.27 13.72a5.98 5.98 0 0 1 0-3.84V7.23H2.85a9.99 9.99 0 0 0 0 9.14l3.42-2.65z"
      />
      <path
        fill="#4285F4"
        d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 3.01 14.76 2 12 2 8 2 4.53 4.28 2.85 7.23l3.42 2.65c.81-2.42 3.07-3.82 5.73-3.82z"
      />
    </svg>
  );
}

interface GlassyOtpPortalProps {
  mode: AuthMode;
}

export function GlassyOtpPortal({ mode }: GlassyOtpPortalProps) {
  const isSignUp = mode === "sign-up";
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeRedirect = getSafeRedirectUrl(searchParams.get("redirect_url"));

  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { signIn, fetchStatus: signInFetchStatus } = useSignIn();
  const { signUp, fetchStatus: signUpFetchStatus } = useSignUp();

  const [phase, setPhase] = useState<OtpPhase>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [needsSignUpPassword, setNeedsSignUpPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [verifiedAt, setVerifiedAt] = useState("");
  const [isMfaEmailCode, setIsMfaEmailCode] = useState(false);

  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const verifyingRef = useRef(false);

  // Clear pending animation timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Redirect already signed-in visitors only while idle on the entry screen
  useEffect(() => {
    if (
      authLoaded &&
      isSignedIn &&
      phase === "email" &&
      !pathname.includes("sso-callback")
    ) {
      router.replace(safeRedirect);
    }
  }, [authLoaded, isSignedIn, phase, pathname, router, safeRedirect]);

  // Countdown for Resend code
  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setTimeout(
      () => setResendTimer((t) => Math.max(0, t - 1)),
      1000
    );
    return () => window.clearTimeout(id);
  }, [resendTimer]);

  // Auto-focus OTP input when entering OTP step
  useEffect(() => {
    if (phase === "otp") {
      const id = window.setTimeout(() => otpInputRef.current?.focus(), 120);
      return () => window.clearTimeout(id);
    }
  }, [phase]);

  // Handle Google OAuth callback route cleanly
  if (pathname.includes("sso-callback")) {
    return (
      <div className="glassy-otp-card flex min-h-[360px] w-full max-w-[436px] flex-col items-center justify-center gap-4 rounded-[28px] p-8 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-cyan-300" />
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white">Completing sign-in…</h2>
          <p className="text-xs text-slate-300">
            Verifying your Google account with Clerk
          </p>
        </div>
        <AuthenticateWithRedirectCallback
          signInFallbackRedirectUrl={safeRedirect}
          signUpFallbackRedirectUrl={safeRedirect}
        />
      </div>
    );
  }

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const triggerErrorShake = (msg: string) => {
    setError(msg);
    setShakeKey((k) => k + 1);
  };

  const runSuccessChoreography = () => {
    clearTimers();
    setNotice("");
    setVerifiedAt(
      new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    );
    setPhase("connecting");
    timersRef.current.push(
      window.setTimeout(() => setPhase("merging"), 1150),
      window.setTimeout(() => setPhase("verified"), 2050)
    );
  };

  const handleGoogleOAuth = async () => {
    if (!authLoaded) return;
    setError("");
    setNotice("");
    setOauthBusy(true);
    try {
      window.sessionStorage.setItem("mizan_boot_pending", "1");
    } catch {
      // Ignore storage errors
    }
    try {
      const redirectUrl = safeRedirect;
      const redirectCallbackUrl = isSignUp
        ? "/sign-up/sso-callback"
        : "/sign-in/sso-callback";

      const result = isSignUp
        ? await signUp.sso({
            strategy: "oauth_google",
            redirectUrl,
            redirectCallbackUrl,
          })
        : await signIn.sso({
            strategy: "oauth_google",
            redirectUrl,
            redirectCallbackUrl,
          });

      if (result.error) {
        setError(extractClerkError(result.error));
        setOauthBusy(false);
      }
    } catch (err) {
      setError(extractClerkError(err));
      setOauthBusy(false);
    }
  };

  const handleSendEmailOrSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!authLoaded) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }

    setError("");
    setNotice("");
    setSubmitting(true);
    setIsMfaEmailCode(false);

    try {
      if (isSignUp) {
        if (needsSignUpPassword && !password) {
          setError("Please choose a password to create your account.");
          setSubmitting(false);
          return;
        }

        // Reset stale partial sign-up attempt if email changed
        if (
          signUp.emailAddress &&
          signUp.emailAddress.toLowerCase() !== cleanEmail
        ) {
          await signUp.reset();
        }

        const createRes = await signUp.create(
          password
            ? { emailAddress: cleanEmail, password }
            : { emailAddress: cleanEmail }
        );
        if (createRes.error) {
          const msg = extractClerkError(createRes.error);
          if (/password/i.test(msg)) {
            setNeedsSignUpPassword(true);
            setNotice("Add a password below to finish creating your account.");
          }
          setError(msg);
          setSubmitting(false);
          return;
        }

        if (signUp.missingFields.includes("password") && !password) {
          setNeedsSignUpPassword(true);
          setNotice("Choose a password to finish creating your account.");
          setSubmitting(false);
          return;
        }

        if (signUp.status === "complete") {
          setPhase("verifying");
          runSuccessChoreography();
          return;
        }

        const sendRes = await signUp.verifications.sendEmailCode();
        if (sendRes.error) {
          setError(extractClerkError(sendRes.error));
          setSubmitting(false);
          return;
        }

        setCode("");
        setResendTimer(RESEND_SECONDS);
        setPhase("otp");
      } else {
        // Sign-In mode
        if (usePassword) {
          if (!password) {
            setError("Please enter your password.");
            setSubmitting(false);
            return;
          }

          if (
            signIn.identifier &&
            signIn.identifier.toLowerCase() !== cleanEmail
          ) {
            await signIn.reset();
          }

          const pwRes = await signIn.password({
            emailAddress: cleanEmail,
            password,
          });
          if (pwRes.error) {
            setError(extractClerkError(pwRes.error));
            setSubmitting(false);
            return;
          }

          if (signIn.status === "complete") {
            setPhase("verifying");
            runSuccessChoreography();
            return;
          }

          if (
            signIn.status === "needs_second_factor" ||
            signIn.status === "needs_client_trust"
          ) {
            const mfaRes = await signIn.mfa.sendEmailCode();
            if (mfaRes.error) {
              setError(extractClerkError(mfaRes.error));
              setSubmitting(false);
              return;
            }
            setIsMfaEmailCode(true);
            setCode("");
            setResendTimer(RESEND_SECONDS);
            setPhase("otp");
            return;
          }

          setError("Additional verification is required to finish sign-in.");
        } else {
          // Reset stale sign-in attempt before creating a fresh email OTP request
          if (
            signIn.identifier &&
            signIn.identifier.toLowerCase() !== cleanEmail
          ) {
            await signIn.reset();
          }

          const createRes = await signIn.create({ identifier: cleanEmail });
          if (createRes.error) {
            setError(extractClerkError(createRes.error));
            setSubmitting(false);
            return;
          }

          // Inspect supported first factors so Google-only or password-only accounts get exact guidance
          const factors = signIn.supportedFirstFactors ?? [];
          const hasEmailCode = factors.some((f) => f.strategy === "email_code");
          const hasPassword = factors.some((f) => f.strategy === "password");
          const hasGoogle = factors.some((f) => f.strategy === "oauth_google");

          if (factors.length > 0 && !hasEmailCode) {
            if (hasPassword) {
              setUsePassword(true);
              setNotice("This account uses a password — enter it below to sign in.");
              setSubmitting(false);
              return;
            }
            if (hasGoogle) {
              setError(
                "This account was created with Google. Click Continue with Google above."
              );
              setSubmitting(false);
              return;
            }
          }

          const sendRes = await signIn.emailCode.sendCode();
          if (sendRes.error) {
            const msg = extractClerkError(sendRes.error);
            if (/google|oauth/i.test(msg)) {
              setError(
                "This account uses Google Sign-In. Click Continue with Google above."
              );
            } else if (/strategy|not enabled|not allowed|first factor|password/i.test(msg)) {
              setUsePassword(true);
              setNotice("Email OTP is unavailable for this account — use your password below.");
              setError("");
            } else {
              setError(msg);
            }
            setSubmitting(false);
            return;
          }

          setCode("");
          setResendTimer(RESEND_SECONDS);
          setPhase("otp");
        }
      }
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = isSignUp
        ? await signUp.verifications.sendEmailCode()
        : isMfaEmailCode
          ? await signIn.mfa.sendEmailCode()
          : await signIn.emailCode.sendCode();
      if (res.error) {
        triggerErrorShake(extractClerkError(res.error));
      } else {
        setCode("");
        setNotice("Fresh verification code sent to your inbox.");
        setResendTimer(RESEND_SECONDS);
        otpInputRef.current?.focus();
      }
    } catch (err) {
      triggerErrorShake(extractClerkError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const verifyOtpCode = async (rawCode: string) => {
    const cleanCode = rawCode.replace(/\D/g, "").slice(0, CODE_LENGTH);
    if (cleanCode.length !== CODE_LENGTH || verifyingRef.current) {
      if (cleanCode.length < CODE_LENGTH) {
        triggerErrorShake(`Enter all ${CODE_LENGTH} digits.`);
      }
      return;
    }

    verifyingRef.current = true;
    setError("");
    setNotice("");
    setPhase("verifying");

    const startedAt = Date.now();
    const minDwellMs = 920;

    try {
      const res = isSignUp
        ? await signUp.verifications.verifyEmailCode({ code: cleanCode })
        : isMfaEmailCode
          ? await signIn.mfa.verifyEmailCode({ code: cleanCode })
          : await signIn.emailCode.verifyCode({ code: cleanCode });

      const elapsed = Date.now() - startedAt;
      if (elapsed < minDwellMs) {
        await new Promise((r) => window.setTimeout(r, minDwellMs - elapsed));
      }

      if (res.error) {
        setPhase("otp");
        setCode("");
        triggerErrorShake(extractClerkError(res.error));
        window.setTimeout(() => otpInputRef.current?.focus(), 140);
        return;
      }

      if (isSignUp) {
        if (signUp.status === "complete") {
          runSuccessChoreography();
          return;
        }
        if (signUp.missingFields.includes("password")) {
          setPhase("email");
          setNeedsSignUpPassword(true);
          setNotice("Email verified! Choose a password below to finish sign-up.");
          return;
        }
        const remaining = signUp.missingFields.join(", ");
        setPhase("otp");
        triggerErrorShake(
          remaining
            ? `Additional fields required: ${remaining}`
            : "Additional verification step required."
        );
      } else {
        if (signIn.status === "complete") {
          runSuccessChoreography();
          return;
        }
        if (
          signIn.status === "needs_second_factor" ||
          signIn.status === "needs_client_trust"
        ) {
          const mfaRes = await signIn.mfa.sendEmailCode();
          if (mfaRes.error) {
            setPhase("otp");
            triggerErrorShake(extractClerkError(mfaRes.error));
            return;
          }
          setIsMfaEmailCode(true);
          setCode("");
          setResendTimer(RESEND_SECONDS);
          setPhase("otp");
          setNotice("Second verification code sent — check your inbox.");
          return;
        }
        setPhase("otp");
        triggerErrorShake("Verification could not be completed. Please retry.");
      }
    } catch (err) {
      setPhase("otp");
      setCode("");
      triggerErrorShake(extractClerkError(err));
    } finally {
      verifyingRef.current = false;
    }
  };

  const handleOtpChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (error) setError("");
    if (notice) setNotice("");
    if (digits.length === CODE_LENGTH && phase === "otp") {
      void verifyOtpCode(digits);
    }
  };

  const handleContinue = async () => {
    setFinalizing(true);
    setError("");
    try {
      const res = isSignUp
        ? await signUp.finalize()
        : await signIn.finalize();
      if (res.error) {
        setError(extractClerkError(res.error));
        setFinalizing(false);
        return;
      }
      try {
        window.sessionStorage.setItem("mizan_boot_pending", "1");
      } catch {
        // Ignore storage errors
      }
      router.replace(safeRedirect);
      router.refresh();
    } catch (err) {
      setError(extractClerkError(err));
      setFinalizing(false);
    }
  };

  const handleResetToEmail = async () => {
    clearTimers();
    setError("");
    setNotice("");
    setCode("");
    setIsMfaEmailCode(false);
    setPhase("email");
    try {
      if (isSignUp) await signUp.reset();
      else await signIn.reset();
    } catch {
      // Safe local reset
    }
  };

  const isBusy =
    !authLoaded ||
    submitting ||
    oauthBusy ||
    signInFetchStatus === "fetching" ||
    signUpFetchStatus === "fetching";

  const showMorphStage =
    phase === "otp" ||
    phase === "verifying" ||
    phase === "connecting" ||
    phase === "merging";

  const isConstellation = phase === "verifying" || phase === "connecting";
  const isEmerald = phase === "connecting" || phase === "merging";
  const progressPct = isEmerald
    ? 100
    : Math.round((code.length / CODE_LENGTH) * 100);

  const formatTimer = (sec: number) =>
    `0:${sec.toString().padStart(2, "0")}`;

  return (
    <div
      className={`glassy-otp-card relative w-full max-w-[436px] rounded-[28px] p-5 sm:p-8 text-center ${
        isEmerald
          ? "glassy-otp-card--connecting"
          : phase === "verified"
            ? "glassy-otp-card--verified"
            : ""
      }`}
    >
      {/* Top specular highlight beam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/75 to-transparent"
      />

      {/* Clerk Bot Check mount target (stays 0px when unused; visible if Clerk renders a check) */}
      <div id="clerk-captcha" className="empty:hidden mb-3 flex justify-center" />

      {/* Top floating circular badge (morphs to emerald checkmark + sparks on verified!) */}
      <div className="relative mb-5 flex justify-center">
        {phase === "verified" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0"
          >
            {VERIFIED_SPARKS.map((sp, i) => (
              <span
                key={i}
                style={
                  {
                    "--sx": `${sp.tx}px`,
                    "--sy": `${sp.ty}px`,
                    backgroundColor: sp.color,
                  } as React.CSSProperties
                }
                className="glassy-spark absolute -left-1 -top-1 h-2 w-2 rounded-full"
              />
            ))}
          </div>
        )}
        <div
          className={`relative flex h-16 w-16 items-center justify-center rounded-full border transition-all duration-500 ${
            phase === "verified"
              ? "glassy-hero-check border-emerald-200/80 bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 text-white shadow-[0_0_46px_rgba(52,211,153,0.7)]"
              : isEmerald
                ? "border-emerald-300/60 bg-emerald-500/20 text-emerald-200 shadow-[0_0_28px_rgba(52,211,153,0.35)]"
                : "border-cyan-300/35 bg-gradient-to-br from-cyan-500/18 via-indigo-500/14 to-violet-500/20 text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_28px_rgba(2,6,23,0.5)]"
          }`}
        >
          {phase === "verified" ? (
            <Check className="h-8 w-8 stroke-[3]" />
          ) : phase === "email" ? (
            <ShieldCheck className="h-7 w-7 text-cyan-200" />
          ) : (
            <Mail className="h-7 w-7" />
          )}
        </div>
      </div>

      {/* ========================= PHASE 1: EMAIL / OAUTH ========================= */}
      {phase === "email" && (
        <div className="space-y-5 glassy-fade-in">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {isSignUp ? "Create account" : "Welcome back"}
            </h2>
            <p className="text-sm text-white/65">
              {isSignUp
                ? "Sign up to launch your Mizan AI workspace"
                : usePassword
                  ? "Sign in with your email and password"
                  : "Sign in with Google or a 6-digit email code"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleOAuth}
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-white/20 bg-white/[0.08] px-4 py-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-white/[0.14] hover:border-cyan-300/55 transition-all disabled:opacity-60 cursor-pointer"
          >
            {oauthBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
            ) : (
              <GoogleMark />
            )}
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-widest text-white/40">
            <span className="h-px flex-1 bg-white/15" />
            <span>or</span>
            <span className="h-px flex-1 bg-white/15" />
          </div>

          <form onSubmit={handleSendEmailOrSignIn} className="space-y-3.5 text-left">
            <div className="space-y-1.5">
              <label
                htmlFor="glassy-email"
                className="block text-xs font-medium text-cyan-100/85 pl-1"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-300/60" />
                <input
                  id="glassy-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError("");
                    if (notice) setNotice("");
                  }}
                  placeholder="you@example.com"
                  className="glassy-input w-full rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/35"
                />
              </div>
            </div>

            {((!isSignUp && usePassword) || (isSignUp && needsSignUpPassword)) && (
              <div className="space-y-1.5 glassy-fade-in">
                <label
                  htmlFor="glassy-password"
                  className="block text-xs font-medium text-cyan-100/85 pl-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-300/60" />
                  <input
                    id="glassy-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Enter password"
                    className="glassy-input w-full rounded-2xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-white/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-cyan-200 transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {notice && !error && (
              <div className="flex items-start gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-3 py-2.5 text-xs text-cyan-100">
                <Info className="h-4 w-4 shrink-0 text-cyan-300 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-100">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="glassy-cta-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{usePassword ? "Signing in…" : "Sending code…"}</span>
                </>
              ) : (
                <>
                  <span>
                    {!isSignUp && usePassword
                      ? "Sign in"
                      : isSignUp
                        ? "Send verification code"
                        : "Continue with OTP"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-white/60">
            {!isSignUp ? (
              <button
                type="button"
                onClick={() => {
                  setUsePassword((p) => !p);
                  setError("");
                  setNotice("");
                }}
                className="text-cyan-200 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                {usePassword ? "Use email OTP instead" : "Use password instead"}
              </button>
            ) : (
              <span className="text-white/45">6-digit email verification</span>
            )}
            <Link
              href={isSignUp ? "/sign-in" : "/sign-up"}
              className="font-semibold text-white hover:text-cyan-200 transition-colors"
            >
              {isSignUp ? "Sign in" : "Create account"}
            </Link>
          </div>
        </div>
      )}

      {/* ================ PHASES 2–5: GLASSY OTP V15 MORPH STAGE ================ */}
      {showMorphStage && (
        <div className="space-y-4 glassy-fade-in">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {isEmerald ? "Code matched" : "Check your inbox"}
            </h2>
            <p className="text-sm text-white/65">
              {isEmerald
                ? "Securing your session with Mizan AI"
                : (
                  <>
                    Enter the {CODE_LENGTH}-digit code sent to{" "}
                    <span className="font-semibold text-white">
                      {maskEmail(email)}
                    </span>
                  </>
                )}
            </p>
          </div>

          {/* Interactive 6-digit Morphing Constellation Stage */}
          <div
            key={shakeKey}
            onClick={() => {
              if (phase === "otp") otpInputRef.current?.focus();
            }}
            className={`relative mx-auto flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isConstellation
                ? "h-[204px]"
                : phase === "merging"
                  ? "h-[148px]"
                  : "h-[82px]"
            } ${error && phase === "otp" ? "glassy-shake" : ""} ${
              phase === "otp" ? "cursor-text" : ""
            }`}
          >
            {/* Single invisible native input for perfect keyboard, paste & mobile autofill */}
            {phase === "otp" && (
              <input
                ref={otpInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                aria-label="6-digit verification code"
                maxLength={CODE_LENGTH}
                value={code}
                onChange={(e) => handleOtpChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && code.length === CODE_LENGTH) {
                    e.preventDefault();
                    void verifyOtpCode(code);
                  }
                }}
                className="glassy-otp-hidden-input"
              />
            )}

            {/* Rotating Observatory Orbital Ring behind the 3x2 Constellation */}
            {isConstellation && (
              <svg
                aria-hidden="true"
                viewBox="-130 -105 260 210"
                className="xeno-spin-slow pointer-events-none absolute inset-0 h-full w-full opacity-45"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={88}
                  fill="none"
                  stroke={isEmerald ? "#34d399" : "#22d3ee"}
                  strokeWidth="0.9"
                  strokeDasharray="6 10"
                />
                <circle
                  cx={0}
                  cy={0}
                  r={66}
                  fill="none"
                  stroke={isEmerald ? "#6ee7b7" : "#a78bfa"}
                  strokeWidth="0.6"
                  strokeDasharray="2 8"
                />
              </svg>
            )}

            {/* Dual-layer Emerald Laser Beams drawn between constellation tiles on verify */}
            {isEmerald && (
              <svg
                aria-hidden="true"
                viewBox="-130 -105 260 210"
                className={`pointer-events-none absolute inset-0 h-full w-full transition-all duration-500 ${
                  phase === "merging" ? "opacity-0 scale-50" : "opacity-100 scale-100"
                }`}
              >
                <defs>
                  <linearGradient id="glassyBeamCore" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a7f3d0" />
                    <stop offset="50%" stopColor="#34d399" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
                {/* Soft outer bloom beams */}
                {CONSTELLATION_OFFSETS.map((pt, i) => (
                  <line
                    key={`glow-${i}`}
                    x1={pt.x}
                    y1={pt.y}
                    x2={0}
                    y2={0}
                    stroke="#34d399"
                    strokeOpacity="0.28"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    className="glassy-beam-line"
                  />
                ))}
                {/* Outer hexagonal constellation perimeter */}
                <polygon
                  points={CONSTELLATION_OFFSETS.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="#34d399"
                  strokeOpacity="0.4"
                  strokeWidth="1.2"
                  className="glassy-beam-line"
                />
                {/* Razor-sharp inner laser beams */}
                {CONSTELLATION_OFFSETS.map((pt, i) => (
                  <line
                    key={`core-${i}`}
                    x1={pt.x}
                    y1={pt.y}
                    x2={0}
                    y2={0}
                    stroke="url(#glassyBeamCore)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="glassy-beam-line"
                  />
                ))}
                <circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill="#34d399"
                  fillOpacity="0.25"
                />
                <circle
                  cx={0}
                  cy={0}
                  r={6.5}
                  fill="#d1fae5"
                  className="animate-pulse"
                />
              </svg>
            )}

            {/* 6 Digit Glass Tiles morphing row -> 3x2 constellation -> center merge */}
            {Array.from({ length: CODE_LENGTH }).map((_, idx) => {
              const digit = code[idx] ?? "";
              const isActive =
                phase === "otp" &&
                (idx === code.length ||
                  (code.length === CODE_LENGTH && idx === CODE_LENGTH - 1));
              const hasValue = Boolean(digit);

              let target = getRowOffset(idx);
              let scale = 1;
              let opacity = 1;

              if (phase === "verifying" || phase === "connecting") {
                target = CONSTELLATION_OFFSETS[idx];
                scale = 1.06;
              } else if (phase === "merging") {
                target = { x: 0, y: 0 };
                scale = 0.22;
                opacity = 0;
              }

              return (
                <div
                  key={idx}
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${target.x}px, ${target.y}px, 0) scale(${scale})`,
                    opacity,
                    transitionDelay:
                      phase === "verifying"
                        ? `${idx * 45}ms`
                        : phase === "merging"
                          ? `${idx * 25}ms`
                          : "0ms",
                  }}
                  className={`glassy-otp-tile absolute flex h-12 w-10 items-center justify-center rounded-2xl font-mono text-xl font-bold select-none ${
                    isEmerald
                      ? "glassy-otp-tile--emerald"
                      : isActive
                        ? "glassy-otp-tile--active"
                        : error && phase === "otp"
                          ? "glassy-otp-tile--error"
                          : hasValue
                            ? "glassy-otp-tile--filled"
                            : ""
                  }`}
                >
                  {digit ? (
                    <span className="glassy-digit-pop">{digit}</span>
                  ) : isActive ? (
                    <span className="h-5 w-[2px] rounded-full bg-cyan-200 animate-pulse" />
                  ) : null}
                </div>
              );
            })}

            {/* Shockwave ripple + blooming emerald checkmark on merge */}
            {phase === "merging" && (
              <>
                <span
                  aria-hidden="true"
                  className="glassy-ripple pointer-events-none absolute h-20 w-20 rounded-full border-2 border-emerald-300"
                />
                <div className="glassy-check-bloom relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 text-white shadow-[0_0_54px_rgba(52,211,153,0.88)]">
                  <Check className="h-9 w-9 stroke-[3]" />
                </div>
              </>
            )}
          </div>

          {/* Slim digit progress rail */}
          <div className="mx-auto w-full max-w-[272px] space-y-1.5">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full transition-all duration-300 ease-out ${
                  isEmerald
                    ? "bg-gradient-to-r from-emerald-400 to-teal-300 shadow-[0_0_10px_#34d399]"
                    : "bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 shadow-[0_0_10px_#22d3ee]"
                }`}
              />
            </div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-white/45">
              {phase === "verifying"
                ? "Verifying constellation…"
                : isEmerald
                  ? "Integrity verified"
                  : `${code.length} / ${CODE_LENGTH} digits entered`}
            </div>
          </div>

          {notice && !error && phase === "otp" && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-3 py-2 text-xs text-cyan-100">
              <Info className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <span>{notice}</span>
            </div>
          )}

          {error && phase === "otp" && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Action Button (cyan/violet liquid glass -> Verifying -> emerald Verified) */}
          <button
            type="button"
            onClick={() => void verifyOtpCode(code)}
            disabled={phase !== "otp" || code.length !== CODE_LENGTH || submitting}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-400 ${
              isEmerald
                ? "glassy-cta-emerald cursor-default"
                : phase === "verifying"
                  ? "glassy-cta-primary cursor-wait"
                  : code.length === CODE_LENGTH
                    ? "glassy-cta-primary cursor-pointer"
                    : "border border-white/15 bg-white/[0.07] text-white/50 cursor-not-allowed"
            }`}
          >
            {phase === "verifying" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying…</span>
              </>
            ) : isEmerald ? (
              <>
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Verified</span>
              </>
            ) : (
              <span>Verify code</span>
            )}
          </button>

          {/* Resend + Change email row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-white/60">
            <div className="flex items-center gap-1.5">
              <span>Didn&apos;t get a code?</span>
              {resendTimer > 0 ? (
                <span className="inline-flex items-center gap-1 font-mono text-white/80">
                  <RotateCw className="h-3 w-3" />
                  Resend in {formatTimer(resendTimer)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={phase !== "otp" || submitting}
                  className="font-semibold text-cyan-200 hover:text-white underline-offset-4 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  Resend code
                </button>
              )}
            </div>
            {phase === "otp" && (
              <button
                type="button"
                onClick={handleResetToEmail}
                className="text-white/55 hover:text-white transition-colors cursor-pointer"
              >
                Change email
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================= PHASE 6: YOU'RE VERIFIED ========================= */}
      {phase === "verified" && (
        <div className="space-y-5 glassy-fade-in">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              You&apos;re verified
            </h2>
            <p className="text-sm text-white/65">
              Your email is confirmed and your workspace is unlocked. Welcome to{" "}
              <span className="text-cyan-200 font-medium">Mizan AI</span>.
            </p>
          </div>

          <div className="space-y-2.5 text-left">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-white/[0.06] px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">
                  Email confirmed
                </div>
                <div className="text-xs text-white/55 truncate">
                  {maskEmail(email)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-white/[0.06] px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">
                  Session secured
                </div>
                <div className="text-xs text-white/55">
                  Verified{verifiedAt ? ` at ${verifiedAt}` : ""} • Clerk Auth
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleContinue}
            disabled={finalizing}
            className="glassy-cta-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-70 cursor-pointer"
          >
            {finalizing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Opening workspace…</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
