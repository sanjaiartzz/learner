// Script generator engine: parameter validation, randomization, queue items and
// generation of student_tasks.txt / setup_lab.sh / verify_lab.sh.
import { taskBank, taskById, starterTaskIds } from "../data/taskBank.js";
import { chapterByNumber } from "../data/chapters.js";
import { q, bash, shuffle } from "./taskUtils.js";

export { taskBank, taskById };

function uid(prefix = "q") {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
      return `${prefix}_${globalThis.crypto.randomUUID()}`;
    }
  } catch {
    /* ignore */
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function optionValues(def) {
  return (def.options || []).map((opt) => (typeof opt === "string" ? opt : opt.value));
}

/** Return a short error message for one parameter value, or "" when valid. */
export function validateParam(def, value) {
  if (def.type === "checkbox") {
    return typeof value === "boolean" ? "" : "Must be true or false.";
  }
  const text = String(value ?? "");
  if (def.type === "select") {
    const values = optionValues(def);
    return values.includes(text) ? "" : `Choose one of: ${values.join(", ")}.`;
  }
  if (def.type === "number") {
    if (!/^-?\d+(\.\d+)?$/.test(text.trim())) return "Enter a number.";
    const num = Number(text);
    if (!Number.isFinite(num)) return "Enter a number.";
    if (def.min !== undefined && num < def.min) return `Use a value of at least ${def.min}.`;
    if (def.max !== undefined && num > def.max) return `Use a value of at most ${def.max}.`;
    if (def.step === 1 && !Number.isInteger(num)) return "Enter a whole number.";
    if (typeof def.validate === "function") return def.validate(text, num) || "";
    return "";
  }
  if (typeof def.validate === "function") return def.validate(text) || "";
  return "";
}

function coerceValue(def, value) {
  if (def.type === "checkbox") {
    if (typeof value === "boolean") return value;
    return ["true", "1", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());
  }
  if (typeof value === "string") return value.trim();
  if (value === undefined || value === null) return String(def.default ?? "");
  return String(value).trim();
}

/** Default parameter object for a task. Strings except checkboxes (booleans). */
export function defaultParams(task) {
  const out = {};
  for (const def of task.params || []) {
    out[def.key] = def.type === "checkbox" ? Boolean(def.default) : String(def.default ?? "");
  }
  return out;
}

/** Coerce raw params and validate them. Returns { params, errors }. */
export function normalizeParams(task, raw) {
  const params = {};
  const errors = {};
  for (const def of task.params || []) {
    const has = raw && typeof raw === "object" && Object.prototype.hasOwnProperty.call(raw, def.key);
    const coerced = coerceValue(def, has ? raw[def.key] : def.default);
    const error = validateParam(def, coerced);
    if (error) {
      errors[def.key] = error;
      params[def.key] = coerceValue(def, def.default);
    } else {
      params[def.key] = coerced;
    }
  }
  return { params, errors };
}

/** Validate raw params for the UI: { params, errors, valid }. */
export function validateParams(task, raw) {
  const { params, errors } = normalizeParams(task, raw);
  return { params, errors, valid: Object.keys(errors).length === 0 };
}

/** Produce a valid randomized parameter set for a task. */
export function randomizeTask(task, rng = Math.random) {
  const base = defaultParams(task);
  if (typeof task.randomize !== "function") return base;
  let best = base;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let proposal;
    try {
      proposal = { ...base, ...(task.randomize(rng, base) || {}) };
    } catch {
      continue;
    }
    const merged = {};
    let allValid = true;
    for (const def of task.params || []) {
      const coerced = coerceValue(def, proposal[def.key] !== undefined ? proposal[def.key] : base[def.key]);
      const error = validateParam(def, coerced);
      if (error) {
        merged[def.key] = coerceValue(def, base[def.key]);
        allValid = false;
      } else {
        merged[def.key] = coerced;
      }
    }
    best = merged;
    if (allValid) return merged;
  }
  return best;
}

/** Fall back to defaults for any invalid saved parameter (when loading saved packs). */
export function restoreParams(task, raw) {
  return normalizeParams(task, raw).params;
}

function chapterDay(chapterNumber) {
  const chapter = chapterByNumber.get(Number(chapterNumber));
  return chapter ? chapter.day : null;
}

function taskChapters(task) {
  if (Array.isArray(task.chapters) && task.chapters.length) return task.chapters;
  return task.chapter ? [task.chapter] : [];
}

/** Create a queue item from a bank task and an optional raw parameter object. */
export function createQueueItem(task, raw, options = {}) {
  if (!task || !task.id) throw new Error("Unknown task.");
  const { params, errors } = normalizeParams(task, raw);
  const keys = Object.keys(errors);
  if (keys.length) throw new Error(`${task.title}: ${keys[0]} — ${errors[keys[0]]}`);
  return {
    uid: options.uid || uid("q"),
    taskId: task.id,
    title: task.title,
    day: task.day,
    chapters: [...taskChapters(task)],
    params,
  };
}

/** Create a queue item for a custom (free-text) task. */
export function createCustomQueueItem(custom, options = {}) {
  const title = String(custom.title || "").trim();
  const instructions = String(custom.instructions || "").trim();
  if (!title) throw new Error("Custom task title is required.");
  if (!instructions) throw new Error("Custom task instructions are required.");
  const chapterNum = Number(custom.chapter);
  const chapter = Number.isInteger(chapterNum) && chapterNum >= 1 && chapterNum <= 23 ? chapterNum : null;
  return {
    uid: options.uid || uid("c"),
    taskId: "custom",
    title,
    day: chapter ? chapterDay(chapter) : null,
    chapters: chapter ? [chapter] : [],
    params: {},
    custom: {
      title,
      instructions,
      setupCommands: String(custom.setupCommands || ""),
      checkCommand: String(custom.checkCommand || ""),
      chapter,
    },
  };
}

/** Restore saved queue items from a pack, skipping unknown tasks and fixing invalid params. */
export function restoreQueue(savedTasks) {
  if (!Array.isArray(savedTasks)) return [];
  const out = [];
  for (const item of savedTasks) {
    if (!item || typeof item !== "object") continue;
    if (item.taskId === "custom" || item.custom) {
      const c = item.custom || item;
      try {
        out.push(
          createCustomQueueItem(
            {
              title: c.title || item.title,
              instructions: c.instructions || "",
              setupCommands: c.setupCommands || "",
              checkCommand: c.checkCommand || "",
              chapter: c.chapter ?? item.chapter ?? null,
            },
            { uid: typeof item.uid === "string" ? item.uid : undefined }
          )
        );
      } catch {
        /* skip broken custom item */
      }
      continue;
    }
    const task = taskById.get(item.taskId);
    if (!task) continue;
    try {
      out.push(createQueueItem(task, item.params || {}, { uid: typeof item.uid === "string" ? item.uid : undefined }));
    } catch {
      /* skip broken item */
    }
  }
  return out;
}

/** Build the default starter queue: every bank task with default parameters. */
export function starterQueue() {
  const queue = [];
  for (const id of starterTaskIds) {
    const task = taskById.get(id);
    if (!task) continue;
    queue.push(createQueueItem(task, defaultParams(task)));
  }
  return queue;
}

/** Pick random tasks from a filtered pool. options: { days, chapters, count, randomize } */
export function generateRandomQueue(options = {}, rng = Math.random) {
  const days = Array.isArray(options.days) ? options.days.map(Number).filter(Boolean) : [];
  const chapters = Array.isArray(options.chapters) ? options.chapters.map(Number).filter(Boolean) : [];
  const count = Math.max(1, Math.min(50, Number(options.count) || 5));
  const pool = taskBank.filter((task) => {
    const dayOk = !days.length || days.includes(task.day);
    const chapterOk = !chapters.length || taskChapters(task).some((c) => chapters.includes(c));
    return dayOk && chapterOk;
  });
  if (!pool.length) return [];
  const queue = [];
  let copy = shuffle(rng, pool);
  let index = 0;
  for (let i = 0; i < count; i += 1) {
    if (index >= copy.length) {
      copy = shuffle(rng, pool);
      index = 0;
    }
    const task = copy[index];
    index += 1;
    const params = options.randomize ? randomizeTask(task, rng) : defaultParams(task);
    queue.push(createQueueItem(task, params));
  }
  return queue;
}

/** Summaries used for pack tags and UI headers. */
export function queueMeta(queue) {
  const days = new Set();
  const chapters = new Set();
  for (const item of Array.isArray(queue) ? queue : []) {
    if (item.taskId === "custom") {
      for (const c of Array.isArray(item.chapters) ? item.chapters : []) {
        chapters.add(Number(c));
        const day = chapterDay(c);
        if (day) days.add(day);
      }
      continue;
    }
    const task = taskById.get(item.taskId);
    const day = task ? task.day : item.day;
    if (day) days.add(Number(day));
    const chs = task ? taskChapters(task) : Array.isArray(item.chapters) ? item.chapters : [];
    for (const c of chs) chapters.add(Number(c));
  }
  return {
    taskCount: Array.isArray(queue) ? queue.length : 0,
    days: [...days].filter((n) => Number.isFinite(n)).sort((a, b) => a - b),
    chapters: [...chapters].filter((n) => Number.isFinite(n)).sort((a, b) => a - b),
  };
}

// ---------------------------------------------------------------------------
// Bash preludes. @{...} becomes ${...} through bash().
// ---------------------------------------------------------------------------

function setupPrelude() {
  return bash(`#!/usr/bin/env bash
# ============================================================================
# setup_lab.sh — prepare the RHEL 10 VM for the tasks in this pack
# Generated by RHCSA Cloud Lab & Bootcamp Studio
# Run as root:  bash setup_lab.sh
# ============================================================================
set -uo pipefail
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

LAB_STATE_DIR="/var/lib/rhcsa-lab"
mkdir -p "$LAB_STATE_DIR"
SETUP_ERRORS=0

log()  { printf '[setup] %s\\n' "$*"; }
warn() { printf '[setup] WARNING: %s\\n' "$*" >&2; }
die()  { printf '[setup] ERROR: %s\\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

if [ "$(id -u)" -ne 0 ]; then
  printf '[setup] ERROR: setup_lab.sh must run as root. Use: sudo bash setup_lab.sh\\n' >&2
  exit 1
fi

# ensure_pkg <command> <package>: install the package with dnf only when the command is missing.
ensure_pkg() {
  local bin="$1" pkg="$2"
  if have "$bin"; then return 0; fi
  if have dnf; then
    log "Installing package $pkg (provides the command $bin)..."
    if dnf install -y "$pkg" >/dev/null 2>&1; then return 0; fi
  fi
  warn "Package $pkg (command $bin) is not installed and could not be installed automatically. Install it manually; checks that need $bin will fail."
  return 1
}

# ensure_user <name> [shell]: create the account when it is missing.
ensure_user() {
  local user="$1" shell="\${2:-/bin/bash}"
  if id "$user" >/dev/null 2>&1; then return 0; fi
  if have useradd; then
    useradd -m -s "$shell" "$user" >/dev/null 2>&1 || warn "Could not create user $user"
  else
    warn "useradd is not available; could not create user $user"
  fi
}

# as_user <user> <command...>: run a command as another user.
as_user() {
  local user="$1"; shift
  if [ "$(id -u)" -eq 0 ]; then
    runuser -u "$user" -- "$@"
  else
    "$@"
  fi
}

# remove_line <file> <exact line>
remove_line() {
  local file="$1" line="$2"
  [ -f "$file" ] || return 0
  local tmp
  tmp="$(mktemp)"
  awk -v l="$line" '$0 != l { print }' "$file" > "$tmp" && cat "$tmp" > "$file"
  rm -f "$tmp"
}

# add_line_once <file> <line>
add_line_once() {
  local file="$1" line="$2"
  touch "$file"
  grep -qxF -- "$line" "$file" 2>/dev/null || printf '%s\\n' "$line" >> "$file"
}

# Refuse to wipe a disk that is not a plain whole disk or that carries a system mount.
guard_device_disk() {
  local dev="$1"
  [ -b "$dev" ] || die "Device $dev is not a block device. Check the device path parameter."
  case "$dev" in
    /dev/loop*|/dev/sd*|/dev/vd*|/dev/nvme*|/dev/hd*) : ;;
    *) die "Refusing to use unsupported disk device: $dev" ;;
  esac
  if lsblk -nr -o MOUNTPOINTS "$dev" 2>/dev/null | grep -Eq '/|\\[SWAP\\]'; then
    die "Refusing to wipe $dev: it is mounted or used as swap."
  fi
  if [ "$(lsblk -dn -o PKNAME "$dev" 2>/dev/null | tr -d ' ')" != "" ]; then
    die "Refusing to wipe $dev: it is a partition, not a whole disk. Use a whole disk such as /dev/sdb."
  fi
  local mp src parent
  for mp in / /boot /boot/efi /home /var /usr; do
    src="$(findmnt -n -o SOURCE --target "$mp" 2>/dev/null || true)"
    [ -n "$src" ] || continue
    src="$(readlink -f "$src" 2>/dev/null || echo "$src")"
    parent="$src"
    while [ -n "$parent" ] && [ -b "$parent" ]; do
      if [ "$parent" = "$dev" ]; then die "Refusing to wipe $dev: it holds the file system mounted at $mp."; fi
      parent="$(lsblk -dn -o PKNAME "$parent" 2>/dev/null | tr -d ' ' || true)"
      [ -n "$parent" ] && parent="/dev/$parent"
    done
  done
}

# Detach the loop device recorded in an env file, but only when it backs our image.
loop_disk_release() {
  local envfile="$1"
  [ -f "$envfile" ] || return 0
  local old_disk="" old_img=""
  old_disk="$(sed -n 's/^LAB_DISK=//p' "$envfile" | head -n 1)"
  old_img="$(sed -n 's/^LAB_IMAGE=//p' "$envfile" | head -n 1)"
  if [ -n "$old_disk" ] && [ -b "$old_disk" ]; then
    case "$old_disk" in
      /dev/loop*)
        local backing=""
        backing="$(losetup -n -O BACK-FILE "$old_disk" 2>/dev/null | head -n 1 || true)"
        if [ -n "$old_img" ] && [ "$backing" = "$old_img" ]; then
          umount "$old_disk" >/dev/null 2>&1 || true
          losetup -d "$old_disk" >/dev/null 2>&1 || true
        fi
        ;;
    esac
  fi
  return 0
}

# Create a loopback disk image and print its loop device path.
loop_disk_prepare() {
  local envfile="$1" image="$2" size_mb="$3"
  mkdir -p "$(dirname "$image")" "$LAB_STATE_DIR"
  loop_disk_release "$envfile"
  rm -f "$image"
  if ! fallocate -l "@{size_mb}M" "$image" 2>/dev/null; then
    truncate -s "@{size_mb}M" "$image" || die "Could not create disk image $image"
  fi
  local loopdev=""
  loopdev="$(losetup --find --show "$image" 2>/dev/null)" || die "Could not attach a loop device for $image (is the loop module available?)"
  printf 'LAB_DISK=%s\\nLAB_IMAGE=%s\\n' "$loopdev" "$image" > "$envfile"
  printf '%s\\n' "$loopdev"
}
`);
}

function verifyPrelude() {
  return bash(`#!/usr/bin/env bash
# ============================================================================
# verify_lab.sh — auto-grader for the tasks in this pack
# Generated by RHCSA Cloud Lab & Bootcamp Studio
# Run as root:  bash verify_lab.sh
# Prints [PASS] / [FAIL] for each check, a score, and exits non-zero on failure.
# ============================================================================
set -uo pipefail
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

LAB_STATE_DIR="/var/lib/rhcsa-lab"
PASS_COUNT=0
FAIL_COUNT=0
MANUAL_COUNT=0

_ok()     { PASS_COUNT=$((PASS_COUNT + 1)); printf '  [PASS] %s\\n' "$*"; }
_bad()    { FAIL_COUNT=$((FAIL_COUNT + 1)); printf '  [FAIL] %s\\n' "$*"; }
_manual() { MANUAL_COUNT=$((MANUAL_COUNT + 1)); printf '  [INFO] %s\\n' "$*"; }

have() { command -v "$1" >/dev/null 2>&1; }

if [ "$(id -u)" -ne 0 ]; then
  printf 'verify_lab.sh must run as root so it can read /etc/shadow, mounts and system units. Use: sudo bash verify_lab.sh\\n' >&2
  exit 2
fi

as_user() {
  local user="$1"; shift
  if [ "$(id -u)" -eq 0 ]; then
    runuser -u "$user" -- "$@"
  else
    "$@"
  fi
}

is_member() {
  # is_member <user> <group>
  id -nG "$1" 2>/dev/null | tr ' ' '\\n' | grep -qx -- "$2"
}

group_members() {
  getent group "$1" 2>/dev/null | cut -d: -f4
}

pkg_installed() {
  rpm -q "$1" >/dev/null 2>&1
}

# ini_get <file> <section> <key>: read a key from an INI-style section.
ini_get() {
  local file="$1" section="$2" key="$3"
  [ -f "$file" ] || return 0
  awk -v sec="[$section]" -v key="$key" '
    /^[[:space:]]*\\[/ {
      line = $0
      gsub(/^[[:space:]]+|[[:space:]]+$/, "", line)
      cur = line
      next
    }
    cur == sec {
      line = $0
      sub(/[[:space:]]*[#;].*$/, "", line)
      n = index(line, "=")
      if (n > 0) {
        k = substr(line, 1, n - 1)
        v = substr(line, n + 1)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", k)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", v)
        if (k == key) { print v; exit }
      }
    }
  ' "$file"
}
`);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function paramSummary(task, params) {
  const defs = task.params || [];
  if (!defs.length) return [];
  return defs.map((def) => {
    const value = params ? params[def.key] : def.default;
    return `${def.label}: ${def.type === "checkbox" ? (value ? "yes" : "no") : value}`;
  });
}

function customOf(item) {
  const c = item.custom || {};
  return {
    title: c.title || item.title || "Custom task",
    instructions: c.instructions || "",
    setupCommands: c.setupCommands || "",
    checkCommand: c.checkCommand || "",
    chapter: c.chapter ?? item.chapter ?? null,
  };
}

function taskLabel(item) {
  const task = taskById.get(item.taskId);
  const chapters = task ? taskChapters(task) : Array.isArray(item.chapters) ? item.chapters : [];
  const day = task ? task.day : item.day;
  const bits = [];
  if (day) bits.push(`Day ${day}`);
  if (chapters.length) bits.push(`Chapter${chapters.length > 1 ? "s" : ""} ${chapters.join(", ")}`);
  if (item.taskId === "custom") bits.push("Custom task");
  return bits.join(" · ") || "Lab task";
}

function buildStudent(queue) {
  const lines = [];
  lines.push("RHCSA EX200 (RHEL 10) — CLOUD LAB TASK SHEET");
  lines.push("Generated by RHCSA Cloud Lab & Bootcamp Studio");
  lines.push(`Tasks in this pack: ${queue.length}`);
  lines.push("");
  lines.push("HOW TO RUN THIS PACK (on the RHEL 10 lab VM, as root)");
  lines.push("  1. bash setup_lab.sh       # prepares users, files, services and loopback disks");
  lines.push("  2. Complete each task below in order (use the console or an SSH session).");
  lines.push("  3. bash verify_lab.sh      # grades every task and prints PASS / FAIL");
  lines.push("  4. Fix each [FAIL] line it reports, then run verify_lab.sh again.");
  lines.push("");
  lines.push("NOTES");
  lines.push("  - Run setup_lab.sh again only if you want to reset the lab. It removes lab state.");
  lines.push("  - Some tasks need network access (subscriptions, Flatpak, Git, container image pulls).");
  lines.push("  - Task ch19 locks the root password on the VM: use the VM console and GRUB to recover it.");
  lines.push("  - Verify runs as root and exits non-zero when any check fails.");
  lines.push("");
  if (!queue.length) {
    lines.push("No tasks are in this pack. Add tasks in the generator and save the pack again.");
    lines.push("");
    return lines.join("\n");
  }
  queue.forEach((item, index) => {
    const num = pad2(index + 1);
    const task = taskById.get(item.taskId);
    lines.push("================================================================================");
    lines.push(`TASK ${num} — ${item.title || task?.title || "Task"}`);
    lines.push(taskLabel(item));
    lines.push("--------------------------------------------------------------------------------");
    if (task) {
      const summary = paramSummary(task, item.params);
      if (summary.length) {
        lines.push("Parameters:");
        for (const s of summary) lines.push(`  - ${s}`);
        lines.push("");
      }
      lines.push(task.prompt(item.params || defaultParams(task)));
    } else {
      lines.push(customOf(item).instructions);
    }
    lines.push("");
  });
  lines.push("================================================================================");
  lines.push("End of task sheet.");
  lines.push("");
  return lines.join("\n");
}

function buildSetup(queue) {
  const blocks = [setupPrelude()];
  queue.forEach((item, index) => {
    const num = pad2(index + 1);
    const task = taskById.get(item.taskId);
    blocks.push(`# ----------------------------------------------------------------------------\n# Task ${num} — ${String(item.title || task?.title || "Task").replace(/\r?\n/g, " ")}\n# ----------------------------------------------------------------------------`);
    if (task) {
      const params = restoreParams(task, item.params);
      blocks.push(`setup_task_${num}() {\n${task.setup(params)}\n}\n`);
    } else {
      const c = customOf(item);
      const body = c.setupCommands.trim() ? c.setupCommands : "# No setup commands for this custom task.";
      blocks.push(`setup_task_${num}() {\n${body}\n}\n`);
    }
  });
  blocks.push("");
  blocks.push('echo "=== Running setup for each task ==="');
  queue.forEach((item, index) => {
    const num = pad2(index + 1);
    const title = String(item.title || taskById.get(item.taskId)?.title || "Task").replace(/\r?\n/g, " ");
    blocks.push(
      `if setup_task_${num}; then\n  printf '  [OK]    Task ${num} — %s\\n' ${q(title)}\nelse\n  printf '  [ERROR] Task ${num} — %s\\n' ${q(title)}\n  SETUP_ERRORS=$((SETUP_ERRORS + 1))\nfi`
    );
  });
  blocks.push("");
  blocks.push('if [ "$SETUP_ERRORS" -gt 0 ]; then');
  blocks.push('  echo "Setup finished with $SETUP_ERRORS task error(s). Read the messages above, fix them, and continue."');
  blocks.push("  exit 1");
  blocks.push("fi");
  blocks.push('echo "Setup complete. Complete the tasks, then grade them with: bash verify_lab.sh"');
  blocks.push("");
  return blocks.join("\n");
}

function buildVerify(queue) {
  const blocks = [verifyPrelude()];
  queue.forEach((item, index) => {
    const num = pad2(index + 1);
    const task = taskById.get(item.taskId);
    blocks.push(`# ----------------------------------------------------------------------------\n# Task ${num} — ${String(item.title || task?.title || "Task").replace(/\r?\n/g, " ")}\n# ----------------------------------------------------------------------------`);
    if (task) {
      const params = restoreParams(task, item.params);
      blocks.push(`verify_task_${num}() {\n${task.verify(params)}\n}\n`);
    } else {
      const c = customOf(item);
      if (c.checkCommand.trim()) {
        blocks.push(
          `verify_task_${num}() {\n  if bash -c ${q(c.checkCommand)} >/dev/null 2>&1; then\n    _ok "Custom check command passed"\n  else\n    _bad "Custom check command failed"\n  fi\n}\n`
        );
      } else {
        blocks.push(
          `verify_task_${num}() {\n  _manual "This custom task has no check command. Review the result by hand against the task sheet."\n}\n`
        );
      }
    }
  });
  blocks.push("");
  blocks.push('echo "====================================================================="');
  blocks.push('echo "RHCSA Cloud Lab — verification results"');
  blocks.push('echo "====================================================================="');
  queue.forEach((item, index) => {
    const num = pad2(index + 1);
    const title = String(item.title || taskById.get(item.taskId)?.title || "Task").replace(/\r?\n/g, " ");
    blocks.push("echo");
    blocks.push(`echo ${q(`Task ${num} — ${title}`)}`);
    blocks.push(
      `if declare -F verify_task_${num} >/dev/null 2>&1; then\n  verify_task_${num} || true\nelse\n  _bad "Verifier for task ${num} is missing"\nfi`
    );
  });
  blocks.push("");
  blocks.push("echo");
  blocks.push('echo "====================================================================="');
  blocks.push("TOTAL_CHECKS=$((PASS_COUNT + FAIL_COUNT))");
  blocks.push(`printf 'RESULT: %d passed, %d failed, %d info notes (of %d graded checks)\\n' "$PASS_COUNT" "$FAIL_COUNT" "$MANUAL_COUNT" "$TOTAL_CHECKS"`);
  blocks.push('if [ "$TOTAL_CHECKS" -eq 0 ] && [ "$MANUAL_COUNT" -eq 0 ]; then');
  blocks.push('  echo "STATUS: PASS (this pack has no tasks)"');
  blocks.push("  exit 0");
  blocks.push("fi");
  blocks.push('if [ "$FAIL_COUNT" -eq 0 ]; then');
  blocks.push('  echo "SCORE: 100% — STATUS: PASS"');
  blocks.push("  exit 0");
  blocks.push("else");
  blocks.push('  PERCENT=$(( PASS_COUNT * 100 / (TOTAL_CHECKS > 0 ? TOTAL_CHECKS : 1) ))');
  blocks.push(`  printf 'SCORE: %d%% — STATUS: FAIL (%d check(s) failed)\\n' "$PERCENT" "$FAIL_COUNT"`);
  blocks.push('  echo "Fix each [FAIL] line above, then run verify_lab.sh again."');
  blocks.push("  exit 1");
  blocks.push("fi");
  blocks.push("");
  return blocks.join("\n");
}

/** Generate the three synchronized scripts for a queue. */
export function generatePack(queue) {
  const items = Array.isArray(queue) ? queue.slice(0, 999) : [];
  return {
    student: buildStudent(items),
    setup: buildSetup(items),
    verify: buildVerify(items),
  };
}
