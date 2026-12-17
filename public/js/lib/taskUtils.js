// Shared validation, Bash quoting and random helpers for the task bank and engine.

export const RX = {
  path: /^\/[A-Za-z0-9._/-]{1,180}$/,
  userName: /^[a-z_][a-z0-9_-]{0,31}$/,
  groupName: /^[a-z_][a-z0-9_-]{0,31}$/,
  hostname: /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/,
  unit: /^[A-Za-z0-9][A-Za-z0-9_.@-]{0,63}$/,
  fileName: /^[A-Za-z0-9._-]{1,64}$/,
  connName: /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/,
  ipv4: /^(?:\d{1,3}\.){3}\d{1,3}$/,
  cidr: /^(?:\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/,
  port: /^\d{1,5}$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  lvmName: /^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/,
};

export const FORBIDDEN_TOP_PATHS = new Set([
  "/bin",
  "/boot",
  "/dev",
  "/etc",
  "/home",
  "/lib",
  "/lib64",
  "/media",
  "/mnt",
  "/opt",
  "/proc",
  "/root",
  "/run",
  "/sbin",
  "/srv",
  "/sys",
  "/tmp",
  "/usr",
  "/var",
]);

/** Quote a value safely for Bash (single-quoted with embedded quote escaping). */
export function q(value) {
  return `'${String(value ?? "").replace(/'/g, "'\\''")}'`;
}

/** Turn bash-style placeholders @{VAR} into real ${VAR} after JS interpolation. */
export function bash(template) {
  return String(template).replaceAll("@{", "${");
}

/** Build a quoted heredoc body that cannot collide with the content. */
export function heredoc(content, base = "RHCSA_EOF") {
  let delimiter = base;
  while (String(content).includes(delimiter)) delimiter += "_X";
  return `<<'${delimiter}'\n${content}\n${delimiter}`;
}

export function oneLine(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Validate an absolute path that will be created/removed by lab scripts. */
export function validateSafePath(value, options = {}) {
  const { allowExistingMount = true, allowNfsRoot = true } = options;
  if (typeof value !== "string" || !RX.path.test(value)) {
    return "Use an absolute path with letters, digits, / . _ - only (for example /data/project).";
  }
  if (value === "/" || value.endsWith("/") || value.includes("//")) {
    return "Use a path without a trailing slash, and do not use / itself.";
  }
  const segments = value.split("/").slice(1);
  if (segments.some((seg) => seg === "." || seg === ".." || seg === "")) {
    return "Path cannot contain relative (. or ..) or empty segments.";
  }
  if (FORBIDDEN_TOP_PATHS.has(value)) {
    return "Choose a path below a top-level system directory (for example /data), not the directory itself.";
  }
  if (value.startsWith("/proc") || value.startsWith("/sys") || value.startsWith("/dev")) {
    return "Do not use a path under /proc, /sys or /dev.";
  }
  if (!allowExistingMount && (value === "/mnt" || !allowNfsRoot)) {
    return "Choose a different path.";
  }
  return "";
}

export function validateUsername(value) {
  if (!RX.userName.test(value)) {
    return "Use a Linux user name: lowercase letters, digits, _ or -; start with a letter or _ (max 32).";
  }
  return "";
}

export function validateGroupName(value) {
  if (!RX.groupName.test(value)) {
    return "Use a Linux group name: lowercase letters, digits, _ or -; start with a letter or _ (max 32).";
  }
  return "";
}

export function validateHostname(value) {
  if (!RX.hostname.test(value) || value.length > 253) {
    return "Use a valid hostname such as redhat.lab.example.com (letters, digits, dots and hyphens).";
  }
  return "";
}

export function validateUnitBase(value) {
  if (!RX.unit.test(value) || value.includes(".") || value.includes("@")) {
    return "Use a unit base name with letters, digits, _ or - only (no dot; for example lookup).";
  }
  return "";
}

export function validateFileName(value) {
  if (!RX.fileName.test(value) || value === "." || value === "..") {
    return "Use a simple file name: letters, digits, dot, underscore or hyphen (no slash).";
  }
  return "";
}

export function validateConnName(value) {
  if (!RX.connName.test(value) || value === "." || value === "..") {
    return "Use a connection name with letters, digits, dot, underscore or hyphen (no spaces).";
  }
  return "";
}

export function validateLvmName(value) {
  if (!RX.lvmName.test(value) || value === "." || value === "..") {
    return "Use an LVM name with letters, digits, dot, underscore, plus or hyphen (max 64).";
  }
  return "";
}

export function parsePort(value) {
  if (!RX.port.test(String(value))) return NaN;
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : NaN;
}

export function validateIpv4(value) {
  if (!RX.ipv4.test(value)) return "Use an IPv4 address such as 172.25.250.20.";
  const octets = value.split(".").map(Number);
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return "Each IPv4 octet must be between 0 and 255.";
  if (octets[0] === 0 || octets[0] === 127 || octets[0] >= 224) return "Use a unicast address (not 0.x, 127.x or multicast/reserved).";
  return "";
}

export function validateCidr(value) {
  const [ip, prefix] = String(value).split("/");
  const ipError = validateIpv4(ip || "");
  if (ipError) return ipError;
  const p = Number(prefix);
  if (!Number.isInteger(p) || p < 8 || p > 30) return "Prefix length must be between /8 and /30 (for example /24).";
  return "";
}

export function validateAbsoluteFile(value) {
  return validateSafePath(value);
}

export function validateDate(value) {
  if (!RX.date.test(value)) return "Use YYYY-MM-DD (for example 2027-06-30).";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Enter a real calendar date.";
  const [y, m, d] = value.split("-").map(Number);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() + 1 !== m || date.getUTCDate() !== d) return "Enter a real calendar date.";
  if (y < 2026 || y > 2100) return "Choose an expiry date between 2026 and 2100.";
  return "";
}

/** Validate a bash snippet for accidental empty input only; the instructor owns custom commands. */
export function optionalSnippet(value, max = 20000) {
  if (!value) return "";
  if (String(value).length > max) return `Limit this field to ${max} characters.`;
  return "";
}

// ----------------------------- Random helpers -----------------------------

export function rngInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function pick(rng, items) {
  return items[rngInt(rng, 0, items.length - 1)];
}

export function randDigits(rng, n = 3) {
  let out = "";
  for (let i = 0; i < n; i += 1) out += String(rngInt(rng, 0, 9));
  return out;
}

export function randToken(rng, n = 4) {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < n; i += 1) out += letters[rngInt(rng, 0, letters.length - 1)];
  return out;
}

export function randomUser(rng, prefix, digits = 3) {
  const clean = prefix.toLowerCase().replace(/[^a-z_]/g, "").slice(0, 20) || "user";
  return `${clean}${rngInt(rng, 10 ** (digits - 1), 10 ** digits - 1)}`;
}

export function randomDate(rng, startYear = 2027, endYear = 2029) {
  const year = rngInt(rng, startYear, endYear);
  const month = rngInt(rng, 1, 12);
  const day = rngInt(rng, 1, 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function shuffle(rng, items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rngInt(rng, 0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function uniquePush(list, value) {
  if (!list.includes(value)) list.push(value);
}
