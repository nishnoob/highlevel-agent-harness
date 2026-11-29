type LogLevel = "info" | "warn" | "error" | "debug";

const MAX_VALUE_LEN = 200;

function formatTime(): string {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (value instanceof Error) {
    if (process.env.DEBUG_LOGS === "true" && value.stack) {
      return value.stack.replace(/\s+/g, " ").trim();
    }
    return value.message;
  }
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function truncate(s: string): string {
  if (s.length <= MAX_VALUE_LEN) return s;
  return `${s.slice(0, MAX_VALUE_LEN)}…`;
}

function formatFields(fields?: Record<string, unknown>): string {
  if (!fields || Object.keys(fields).length === 0) return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    const raw = stringifyValue(value);
    const needsQuotes = raw.includes(" ") || raw.includes("=");
    const formatted = needsQuotes ? `"${truncate(raw)}"` : truncate(raw);
    parts.push(`${key}=${formatted}`);
  }
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

function emit(level: LogLevel, tag: string, msg: string, fields?: Record<string, unknown>): void {
  const line = `${formatTime()} ${level.toUpperCase()} [${tag}] ${msg}${formatFields(fields)}`;
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const log = {
  info: (tag: string, msg: string, fields?: Record<string, unknown>) => emit("info", tag, msg, fields),
  warn: (tag: string, msg: string, fields?: Record<string, unknown>) => emit("warn", tag, msg, fields),
  error: (tag: string, msg: string, fields?: Record<string, unknown>) => emit("error", tag, msg, fields),
  debug: (tag: string, msg: string, fields?: Record<string, unknown>) => {
    if (process.env.DEBUG_LOGS === "true") emit("debug", tag, msg, fields);
  },
};