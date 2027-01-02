"use client";

import type { RobotInteraction } from "@/components/robot-crew";

const activity: Record<RobotInteraction, { listener: string; builder: string; label: string }> = {
  idle: { listener: "Waiting for you to describe a task", builder: "Waiting for a request from Echo", label: "WAITING FOR A TASK" },
  typing: { listener: "Reading the task you are typing", builder: "Planning the shell commands", label: "READING YOUR TASK" },
  listening: { listener: "Listening to your spoken task", builder: "Getting ready to write the script", label: "LISTENING TO YOUR VOICE" },
  loading: { listener: "Passing your task to Forge", builder: "Writing and checking the script", label: "WRITING YOUR SCRIPT" },
  success: { listener: "Task sent to Forge", builder: "Script written. Ready for you to review", label: "SCRIPT READY FOR REVIEW" },
  warning: { listener: "Task sent to Forge", builder: "Checking commands that need your attention", label: "CHECKING SCRIPT SAFETY" },
  error: { listener: "Keeping your request ready", builder: "Generation stopped. You can try again", label: "NEEDS ANOTHER TRY" },
};

export default function RobotWorkbench({ interaction, task }: { interaction: RobotInteraction; task: string }) {
  const current = activity[interaction];
  const request = task.trim();
  return <section className={`robot-workbench state-${interaction}`} aria-label="ShellSmith robot crew at work">
    <header className="robot-workbench-head"><span><i/> LIVE CREW</span><b>{current.label}</b></header>
    <div className="robot-workers">
      <article className="robot-worker">
        <div className={`worker-visual echo-visual ${interaction === "typing" || interaction === "listening" ? "active" : ""}`} aria-hidden="true"><span className="request-ticket"><i/>{interaction === "listening" ? <b className="sound-wave"><i/><i/><i/><i/><i/></b> : <b className="ticket-lines"><i/><i/><i/></b>}</span><i className="data-dot"/><i className="data-dot"/></div>
        <div className="worker-copy"><div className="worker-title"><strong>Echo</strong><span>READS YOUR TASK</span></div><p>{current.listener}{request && <em>“{request.slice(0, 76)}{request.length > 76 ? "…" : ""}”</em>}</p></div>
        <span className="worker-meter" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      </article>
      <div className="worker-link" aria-hidden="true"><i/><i/><i/></div>
      <article className="robot-worker">
        <div className={`worker-visual forge-visual ${interaction === "typing" || interaction === "loading" || interaction === "warning" ? "active" : ""}`} aria-hidden="true"><span className="code-window"><i className="code-top"><b/><b/><b/></i><i className="code-line short"/><i className="code-line medium"/><i className="code-line long"/><i className="scan-beam"/></span></div>
        <div className="worker-copy"><div className="worker-title"><strong>Forge</strong><span>WRITES & CHECKS SCRIPT</span></div><p>{current.builder}</p></div>
        <span className="worker-meter" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      </article>
    </div>
  </section>;
}
