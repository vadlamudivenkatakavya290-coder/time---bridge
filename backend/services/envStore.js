import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(new URL("../.env", import.meta.url));

const KEY_MAP = {
  sarvamKey: "SARVAM_API_KEY",
  geminiKey: "GEMINI_API_KEY",
  anthropicKey: "ANTHROPIC_API_KEY",
  reasoningProvider: "REASONING_PROVIDER",
  geminiModel: "GEMINI_MODEL"
};

const VALID_PROVIDERS = new Set(["auto", "gemini", "anthropic", "sarvam", "local"]);

export function updateEnvKeys(payload = {}) {
  const updates = {};

  for (const [field, envName] of Object.entries(KEY_MAP)) {
    if (typeof payload[field] !== "string") continue;
    const val = payload[field].trim();
    if (!val) continue; // Ignore blank inputs so existing keys are preserved
    if (/[\r\n]/.test(val)) {
      throw Object.assign(new Error(`Invalid characters in ${envName}`), { status: 400 });
    }
    if (envName === "REASONING_PROVIDER" && !VALID_PROVIDERS.has(val.toLowerCase())) {
      throw Object.assign(new Error("Invalid reasoningProvider"), { status: 400 });
    }
    updates[envName] = envName === "REASONING_PROVIDER" ? val.toLowerCase() : val;
  }

  // Optional explicit clear list, e.g. { clear: ["GEMINI_API_KEY"] }
  const allowedClear = new Set(["SARVAM_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"]);
  const clears = Array.isArray(payload.clear)
    ? payload.clear.filter(name => allowedClear.has(name))
    : [];

  for (const name of clears) {
    updates[name] = "";
  }

  if (!Object.keys(updates).length) return;

  // Apply immediately in memory (no restart required)
  for (const [k, v] of Object.entries(updates)) {
    process.env[k] = v;
  }

  // Persist to backend/.env cleanly while preserving comments & unrelated lines
  const existing = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const lines = existing ? existing.split(/\r?\n/) : [];
  const seen = new Set();

  const nextLines = lines.map(line => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (!match) return line;
    const name = match[1];
    if (Object.prototype.hasOwnProperty.call(updates, name)) {
      seen.add(name);
      return `${name}=${updates[name]}`;
    }
    return line;
  });

  for (const [name, val] of Object.entries(updates)) {
    if (!seen.has(name)) nextLines.push(`${name}=${val}`);
  }

  writeFileSync(envPath, nextLines.join("\n").replace(/\n+$/, "\n"), "utf8");
}
