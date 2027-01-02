export const TASK_MAX_LENGTH = 6000;

export type GenerateInput = {
  task: string;
  shell?: "bash" | "sh" | "zsh" | "fish";
  distro?: string;
  experience?: "beginner" | "intermediate" | "advanced";
  previousScript?: string;
  refinementInstruction?: string;
};

export type GenerationResult = {
  script: string;
  explanation: string;
  lineExplanations: Array<{ line: number; explanation: string }>;
  assumptions: string[];
  riskLevel: "low" | "medium" | "high" | "needs-clarification";
  safetyNotes: string[];
  flaggedBehaviors: string[];
  riskFindings: Array<{ line: number; command: string; severity: "medium" | "high"; reason: string }>;
  environmentNotes: string[];
  needsClarification: boolean;
  clarificationQuestion: string | null;
  provider: "Gemini";
  model: string;
  requestId: string;
};

export class AppError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function validateInput(value: unknown): GenerateInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError(400, "INVALID_BODY", "Request body must be a JSON object.");
  }
  const body = value as Record<string, unknown>;
  if (typeof body.task !== "string" || !body.task.trim()) {
    throw new AppError(400, "TASK_REQUIRED", "Enter a task in plain language before generating a script.");
  }
  const task = body.task.trim();
  if (task.length > TASK_MAX_LENGTH) {
    throw new AppError(413, "TASK_TOO_LONG", `Task must be ${TASK_MAX_LENGTH} characters or fewer.`);
  }
  const hasPreviousScript = body.previousScript !== undefined;
  const hasRefinementInstruction = body.refinementInstruction !== undefined;
  if (hasPreviousScript !== hasRefinementInstruction) {
    throw new AppError(400, "INCOMPLETE_REFINEMENT", "A refinement request must include both the current script and the requested change.");
  }
  let previousScript: string | undefined;
  let refinementInstruction: string | undefined;
  if (hasPreviousScript && hasRefinementInstruction) {
    if (typeof body.previousScript !== "string" || !body.previousScript.trim()) {
      throw new AppError(400, "INVALID_PREVIOUS_SCRIPT", "The current script must be a non-empty string.");
    }
    if (body.previousScript.length > 20_000) {
      throw new AppError(413, "SCRIPT_TOO_LONG", "The current script must be 20,000 characters or fewer.");
    }
    if (typeof body.refinementInstruction !== "string" || !body.refinementInstruction.trim()) {
      throw new AppError(400, "REFINEMENT_REQUIRED", "Describe the change you want to make to the script.");
    }
    if (body.refinementInstruction.length > 1_500) {
      throw new AppError(413, "REFINEMENT_TOO_LONG", "A refinement request must be 1,500 characters or fewer.");
    }
    previousScript = body.previousScript;
    refinementInstruction = body.refinementInstruction.trim();
  }
  const allowedDistro = new Set(["Ubuntu / Debian", "Fedora / RHEL", "Arch Linux", "Portable Linux"]);
  if (body.distro !== undefined && (typeof body.distro !== "string" || !allowedDistro.has(body.distro))) {
    throw new AppError(400, "INVALID_DISTRO", "Choose a supported Linux target.");
  }
  const allowedExperience = new Set(["beginner", "intermediate", "advanced"]);
  if (body.experience !== undefined && (typeof body.experience !== "string" || !allowedExperience.has(body.experience))) {
    throw new AppError(400, "INVALID_EXPERIENCE", "Choose a supported experience level.");
  }
  const allowedShells = new Set(["bash", "sh", "zsh", "fish"]);
  if (body.shell !== undefined && (typeof body.shell !== "string" || !allowedShells.has(body.shell))) {
    throw new AppError(400, "INVALID_SHELL", "Choose Bash, POSIX sh, Zsh, or Fish.");
  }
  return {
    task,
    shell: (typeof body.shell === "string" ? body.shell : "bash") as GenerateInput["shell"],
    distro: typeof body.distro === "string" ? body.distro : "Portable Linux",
    experience: (typeof body.experience === "string" ? body.experience : "beginner") as GenerateInput["experience"],
    previousScript,
    refinementInstruction,
  };
}
