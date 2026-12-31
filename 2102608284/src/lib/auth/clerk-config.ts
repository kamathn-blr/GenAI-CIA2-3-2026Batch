/**
 * Shared Clerk configuration checks & high-contrast 2090 Xenotech dark-glass theme.
 * Safe to import before Clerk keys exist in `.env.local` or Vercel.
 */

export function isClerkServerConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
      process.env.CLERK_SECRET_KEY?.trim()
  );
}

export const CLERK_XENO_APPEARANCE = {
  variables: {
    colorPrimary: "#22d3ee",
    colorPrimaryForeground: "#030712",
    colorBackground: "#071226",
    colorForeground: "#f8fafc",
    colorText: "#f8fafc",
    colorTextSecondary: "#cbd5e1",
    colorTextOnPrimaryBackground: "#030712",
    colorMuted: "#0b1a36",
    colorMutedForeground: "#cbd5e1",
    colorInput: "#030916",
    colorInputBackground: "#030916",
    colorInputText: "#f8fafc",
    colorInputForeground: "#f8fafc",
    colorNeutral: "#e2e8f0",
    colorBorder: "rgba(34, 211, 238, 0.34)",
    colorDanger: "#fda4af",
    colorSuccess: "#6ee7b7",
    borderRadius: "0.85rem",
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  elements: {
    rootBox: "w-full",
    cardBox: "w-full shadow-none bg-transparent",
    card: "w-full bg-transparent border-0 shadow-none backdrop-blur-none",
    headerTitle: "text-white font-bold tracking-tight text-lg",
    headerSubtitle: "text-slate-300 text-xs",
    socialButtonsBlockButton:
      "bg-[#0d1f3d] border border-cyan-400/30 text-white hover:bg-cyan-500/20 hover:border-cyan-300/70 transition-all",
    socialButtonsBlockButtonText: "text-white font-semibold",
    socialButtonsIconButton:
      "bg-[#0d1f3d] border border-cyan-400/30 text-white hover:bg-cyan-500/20",
    dividerLine: "bg-cyan-400/25",
    dividerText: "text-cyan-200 font-mono text-[10px] uppercase tracking-widest",
    formFieldLabel: "text-cyan-100 text-xs font-semibold",
    formFieldHintText: "text-slate-300 text-xs",
    formFieldInput:
      "bg-[#030916] border border-cyan-400/40 text-white placeholder:text-slate-400 caret-cyan-300 focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30",
    formFieldInputShowPasswordButton:
      "text-cyan-300 hover:text-white",
    formFieldAction: "text-cyan-300 hover:text-cyan-100 font-medium text-xs",
    formFieldErrorText: "text-rose-300 font-medium text-xs",
    formFieldSuccessText: "text-emerald-300 font-medium text-xs",
    otpCodeFieldInputs: "flex flex-row items-center justify-center gap-2.5",
    otpCodeFieldInput: "",
    alert: "bg-rose-500/15 border border-rose-400/45 text-rose-100 rounded-xl",
    alertText: "text-rose-100 text-xs font-medium",
    formButtonPrimary:
      "xeno-btn-primary text-white font-semibold rounded-xl shadow-[0_0_24px_rgba(34,211,238,0.32)]",
    alternativeMethodsBlockButton:
      "bg-[#0d1f3d] border border-cyan-400/30 text-cyan-100 hover:bg-cyan-500/20",
    backLink: "text-cyan-300 hover:text-white text-xs font-medium",
    footer: "bg-transparent",
    footerAction: "bg-transparent",
    footerActionText: "text-slate-300 text-xs",
    footerActionLink: "text-cyan-300 hover:text-cyan-100 font-semibold",
    identityPreview: "bg-[#0a1830] border border-cyan-400/25 rounded-xl",
    identityPreviewText: "text-white font-medium",
    identityPreviewEditButton: "text-cyan-300 hover:text-white",
    userButtonPopoverCard:
      "bg-[#071226] border border-cyan-400/35 shadow-[0_0_32px_rgba(2,6,23,0.9)]",
    userButtonPopoverActionButton:
      "text-slate-100 hover:bg-cyan-500/15 hover:text-white",
    userButtonPopoverActionButtonText: "text-slate-100 font-medium",
    userButtonPopoverActionButtonIcon: "text-cyan-300",
    userButtonPopoverFooter: "hidden",
    userPreviewMainIdentifier: "text-white font-semibold",
    userPreviewSecondaryIdentifier: "text-slate-300 text-xs",
  },
};
