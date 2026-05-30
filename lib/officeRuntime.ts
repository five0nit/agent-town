import os from "node:os";
import path from "node:path";

export function getOfficeRuntimeDir() {
  return (
    process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR ??
    path.join(os.homedir(), ".telegram-agent-office")
  );
}

export function getOfficeRuntimePath(...segments: string[]) {
  return path.join(getOfficeRuntimeDir(), ...segments);
}
