export function Icon({ name, size = 15 }: { name: string; size?: number }) {
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "terminal") return <svg {...props}><path d="m4 17 5-5-5-5M12 19h8" /></svg>;
  return <svg {...props}><path d="M7 17 17 7M7 7h10v10" /></svg>;
}
