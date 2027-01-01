"use client";

import { useEffect, useRef, useState } from "react";
import RobotCrew, { type RobotInteraction } from "@/components/robot-crew";

const crewCards = [
  { name: "Echo", role: "REQUEST LISTENER", detail: "Follows your typed or spoken Linux task." },
  { name: "Forge", role: "SCRIPT BUILDER", detail: "Shapes the request into a shell script." },
  { name: "Sage", role: "LINE EXPLAINER", detail: "Makes each command easier to understand." },
  { name: "Guard", role: "SAFETY REVIEW", detail: "Calls out commands that deserve a closer look." },
];

function clamp(value: number, low: number, high: number) { return Math.min(high, Math.max(low, value)); }
function fade(value: number, start: number, end: number) { return 1 - clamp((value - start) / (end - start), 0, 1); }

export default function RobotStory({ interaction = "idle" }: { interaction?: RobotInteraction }) {
  const story = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [workMode, setWorkMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateProgress = () => {
      const element = story.current;
      if (!element) return;
      const travel = Math.max(1, element.offsetHeight - window.innerHeight);
      // Reduced motion should stop the animation, not force the story to its
      // ending state. Keeping real scroll progress avoids showing the four-robot
      // outro immediately on systems (commonly macOS) that request less motion.
      const next = clamp((window.scrollY - element.offsetTop) / travel, 0, 1);
      setProgress((current) => Math.abs(next - current) > 0.002 ? next : current);
    };
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; updateProgress(); });
    };
    const onPreference = () => { setReducedMotion(media.matches); updateProgress(); };
    const panel = document.querySelector<HTMLElement>(".workbench");
    const observer = panel ? new IntersectionObserver(([entry]) => setWorkMode(entry.isIntersecting), { threshold: 0.12, rootMargin: "-5% 0px -8% 0px" }) : null;
    if (panel) observer?.observe(panel);
    onPreference();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    media.addEventListener("change", onPreference);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      media.removeEventListener("change", onPreference);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const cardIndex = progress >= 0.35 && progress < 0.86 ? Math.min(3, Math.floor(((progress - 0.35) / 0.51) * 4)) : -1;
  const activeCard = cardIndex >= 0 ? crewCards[cardIndex] : null;
  const titleOpacity = reducedMotion ? 1 : fade(progress, 0.08, 0.29);
  const lineOpacity = reducedMotion ? 0 : clamp((progress - 0.2) / 0.1, 0, 1) * fade(progress, 0.39, 0.5);
  const statusLabel: Partial<Record<RobotInteraction, string>> = { typing: "REQUEST BEING TYPED", listening: "VOICE INPUT ACTIVE", loading: "GEMINI GENERATING", success: "SCRIPT READY", warning: "SAFETY REVIEW", error: "GENERATION ERROR" };

  function seekToRobot(index: number) {
    const element = story.current;
    if (!element) return;
    if (reducedMotion) { document.getElementById("workspace")?.scrollIntoView({ behavior: "auto" }); return; }
    const targetProgress = 0.35 + ((index + 0.5) / 4) * 0.51;
    const top = element.getBoundingClientRect().top + window.scrollY + targetProgress * (element.offsetHeight - window.innerHeight);
    window.scrollTo({ top, behavior: "smooth" });
  }

  return <section className={`robot-story${reducedMotion ? " reduced-motion" : ""}`} ref={story} aria-label="Meet the ShellSmith robot crew">
    <div className={`robot-story-pin${progress > 0.86 ? " ending" : ""}`}>
      <div className="robot-story-glow" aria-hidden="true"/>
      <h2 className="story-wordmark" style={{ opacity: titleOpacity, filter: `blur(${reducedMotion ? 0 : clamp((progress - 0.08) * 15, 0, 8)}px)`, transform: `translateY(${reducedMotion ? 0 : -Math.max(0, progress - 0.08) * 45}px)` }}>SHELLSMITH</h2>
      <div className="story-model"><RobotCrew progress={progress} workMode={workMode} interaction={interaction}/></div>
      <div className="story-tagline" style={{ opacity: lineOpacity }} aria-live="off"><span>YOUR WORDS. THEIR CRAFT.</span><p>From Linux task to script you can understand.</p></div>
      {activeCard && !workMode && <article className="robot-info-card" key={activeCard.name} aria-live="polite"><span className="robot-card-kicker">{activeCard.role}</span><h3>{activeCard.name}</h3><p>{activeCard.detail}</p>{statusLabel[interaction] && <span className={`robot-live-state ${interaction}`}>{statusLabel[interaction]}</span>}</article>}
      <nav className="robot-face-nav" aria-label="Jump to a crew member">{crewCards.map((member, index) => <button type="button" key={member.name} className={cardIndex === index ? "active" : ""} onClick={() => seekToRobot(index)} aria-label={`Show ${member.name}: ${member.role.toLowerCase()}`} aria-current={cardIndex === index ? "step" : undefined}><span className="robot-face-icon" aria-hidden="true"><i/><i/></span></button>)}</nav>
      <div className="robot-story-progress" role="progressbar" aria-label="Introduction progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ transform: `scaleX(${progress})` }}/></div>
    </div>
  </section>;
}
