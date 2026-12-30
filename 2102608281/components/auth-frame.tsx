import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export function AuthFrame({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth-wrap">
      <aside className="auth-story">
        <Link className="brand" href="/login">
          <BrandMark/>
          <span>ResearchIQ</span>
        </Link>
        <div className="auth-story-copy">
          <span className="eyebrow">A CLEARER WAY TO READ</span>
          <h2>Research,<br />with perspective.</h2>
          <p>Bring your papers into one thoughtful workspace. Ask better questions and follow every answer back to its source.</p>
        </div>
        <div className="auth-art" aria-hidden="true">
          <div className="auth-orbit auth-orbit-one" />
          <div className="auth-orbit auth-orbit-two" />
          <div className="auth-paper"><span /><span /><span /><i /></div>
          <div className="auth-art-caption"><span className="secure-dot" /> Private by design</div>
        </div>
        <p className="auth-story-foot">Your Intelligent Research Companion.</p>
      </aside>
      <section className="auth-main">
        <div className="auth-box">
          <div className="auth-mobile-brand"><BrandMark/> ResearchIQ</div>
          <span className="auth-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          {description && <p className="auth-description">{description}</p>}
          {children}
        </div>
        <p className="auth-legal">Secure access to your private research workspace</p>
      </section>
    </main>
  );
}
