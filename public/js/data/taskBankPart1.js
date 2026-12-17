import {
  q,
  heredoc,
  RX,
  validateSafePath,
  validateUsername,
  validateGroupName,
  validateHostname,
  validateUnitBase,
  validateFileName,
  validateConnName,
  validateLvmName,
  validateIpv4,
  validateCidr,
  validateDate,
  parsePort,
  rngInt,
  pick,
  randDigits,
  randToken,
  randomUser,
  randomDate,
} from "../lib/taskUtils.js";

const T = (key, label, def, extra = {}) => ({ key, label, type: "text", default: def, ...extra });
const N = (key, label, def, extra = {}) => ({ key, label, type: "number", default: def, ...extra });
const S = (key, label, def, options, extra = {}) => ({ key, label, type: "select", default: def, options, ...extra });
const B = (key, label, def, extra = {}) => ({ key, label, type: "checkbox", default: def, ...extra });

const SYSTEM_USERS = new Set(["root", "student", "daemon", "bin", "adm", "lp", "sync", "shutdown", "halt", "mail", "operator", "games", "ftp", "nobody"]);
const SYSTEM_GROUPS = new Set(["root", "wheel", "student", "adm", "mail", "disk", "lp", "bin", "daemon", "sys", "tape", "tty", "users"]);
const reservedUser = (value) => (SYSTEM_USERS.has(value) ? "This task deletes or recreates the account. Choose a name other than root/student/system accounts." : "");
const reservedGroup = (value) => (SYSTEM_GROUPS.has(value) ? "Choose a group name other than root, wheel, student or a system group." : "");
const escRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const label = (key, labelText, def, extra = {}) => T(key, labelText, def, extra);

// ============================================================================
// CHAPTER 1 — System report
// ============================================================================
const ch01 = {
  id: "ch01-sysreport",
  day: 1,
  chapters: [1],
  title: "System report with redirection, append and grep",
  summary: "Capture hostnamectl, uname, free and lsblk into /home/student/sysreport.txt, then extract matching lines with grep and a pipe.",
  tags: ["hostnamectl", "uname", "lsblk", "grep", "redirection"],
  params: [
    label("reportFile", "Report file", "/home/student/sysreport.txt", { wide: true, validate: validateSafePath }),
    label("pattern", "grep pattern", "Linux", {
      validate: (v) => (/^[A-Za-z0-9 _.:-]{1,40}$/.test(v) && v.trim() ? "" : "Use 1–40 plain characters (letters, digits, spaces, . _ : -)."),
    }),
    B("caseInsensitive", "Case-insensitive grep (-i)", true),
  ],
  randomize(rng) {
    return {
      reportFile: `/home/student/sysreport_${randDigits(rng, 3)}.txt`,
      pattern: pick(rng, ["Linux", "NAME", "Mem:", "hostname"]),
      caseInsensitive: true,
    };
  },
  prompt(p) {
    const flags = p.caseInsensitive ? "-i -F" : "-F";
    const matchWord = p.caseInsensitive ? "case-insensitive" : "case-sensitive";
    return `Create a system report at ${p.reportFile}.

1. Replace any old content of ${p.reportFile} with the output of: hostnamectl
2. Append, in this order, the output of: uname -a, free -h and lsblk
3. Use grep and a pipe to extract the lines that match "${p.pattern}" (${matchWord}) from the report.
4. Display the matching lines so the result is visible.

Requirements
- Use > for the first write and >> for each append.
- Do not edit the command output by hand; the file must contain the real command output.
- Suggested check: grep ${flags} "${p.pattern}" ${p.reportFile} | head -n 5`;
  },
  setup(p) {
    return `local REPORT_FILE=${q(p.reportFile)}
ensure_user student /bin/bash
mkdir -p "$(dirname "$REPORT_FILE")"
rm -f "$REPORT_FILE"
log "Initialized system report task. Target file: $REPORT_FILE (removed any old copy)."`;
  },
  verify(p) {
    const flags = p.caseInsensitive ? "-qiF" : "-qF";
    return [
      `local REPORT_FILE=${q(p.reportFile)}`,
      `local PATTERN=${q(p.pattern)}`,
      `if [ -s "$REPORT_FILE" ]; then _ok "Report file exists and is not empty: $REPORT_FILE"; else _bad "Report file is missing or empty: $REPORT_FILE"; fi`,
      `if [ -s "$REPORT_FILE" ] && grep -qF "Operating System:" "$REPORT_FILE"; then _ok "Contains hostnamectl output (Operating System line)"; else _bad "Missing hostnamectl output (look for 'Operating System:')"; fi`,
      `if [ -s "$REPORT_FILE" ] && grep -qF "$(uname -r)" "$REPORT_FILE"; then _ok "Contains uname -a output (kernel release $(uname -r))"; else _bad "Missing uname -a output (kernel release)"; fi`,
      `if [ -s "$REPORT_FILE" ] && grep -qF "Mem:" "$REPORT_FILE"; then _ok "Contains free -h output (Mem: row)"; else _bad "Missing free -h output (Mem: row)"; fi`,
      `if [ -s "$REPORT_FILE" ] && grep -qE "^NAME[[:space:]]+MAJ:MIN" "$REPORT_FILE"; then _ok "Contains lsblk output (NAME MAJ:MIN header)"; else _bad "Missing lsblk output (NAME MAJ:MIN header)"; fi`,
      `if [ -s "$REPORT_FILE" ] && grep ${flags} -- "$PATTERN" "$REPORT_FILE"; then _ok "Report contains at least one line matching the grep pattern '$PATTERN'"; else _bad "No line in the report matches the grep pattern '$PATTERN'"; fi`,
    ].join("\n");
  },
};

// ============================================================================
// CHAPTER 2 — Hard and symbolic links
// ============================================================================
const ch02 = {
  id: "ch02-links",
  day: 1,
  chapters: [2],
  title: "Nested directories with symbolic and hard links",
  summary: "Build /sample/sample1/sample2/sample3/project, create soft and hard links in /home/student, delete the originals and compare survival.",
  tags: ["mkdir -p", "ln -s", "ln", "rm -rf", "inodes"],
  params: [
    label("baseDir", "Top-level directory to delete", "/sample", { validate: (v) => validateSafePath(v) }),
    label("projectSubdir", "Project subdirectory", "sample1/sample2/sample3/project", {
      wide: true,
      validate: (v) => (/^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+){0,8}$/.test(v) && !v.split("/").some((s) => s === "." || s === "..") ? "" : "Use relative path segments separated by / (no leading slash, no ..)."),
    }),
    label("linkDir", "Directory for links", "/home/student", { validate: validateSafePath }),
    label("softFile", "Original soft-link target file", "soft", { validate: validateFileName }),
    label("hardFile", "Original hard-link target file", "hard", { validate: validateFileName }),
    label("softLink", "Symbolic link name", "soft", { validate: validateFileName }),
    label("hardLink", "Hard link name", "hard", { validate: validateFileName }),
    B("removeOriginal", "Delete originals and verify survival", true),
  ],
  randomize(rng) {
    const token = `${randToken(rng, 3)}${randDigits(rng, 2)}`;
    return {
      baseDir: `/sample_${token}`,
      projectSubdir: "sample1/sample2/sample3/project",
      linkDir: "/home/student",
      softFile: `soft_${token}`,
      hardFile: `hard_${token}`,
      softLink: `soft_${token}`,
      hardLink: `hard_${token}`,
      removeOriginal: true,
    };
  },
  derived(p) {
    return {
      base: p.baseDir.replace(/\/+$/, ""),
      projectDir: `${p.baseDir.replace(/\/+$/, "")}/${p.projectSubdir}`,
      softPath: `${p.baseDir.replace(/\/+$/, "")}/${p.projectSubdir}/${p.softFile}`,
      hardPath: `${p.baseDir.replace(/\/+$/, "")}/${p.projectSubdir}/${p.hardFile}`,
      softLinkPath: `${p.linkDir.replace(/\/+$/, "")}/${p.softLink}`,
      hardLinkPath: `${p.linkDir.replace(/\/+$/, "")}/${p.hardLink}`,
    };
  },
  prompt(p) {
    const d = this.derived(p);
    const deleteStep = p.removeOriginal
      ? `5. Delete the whole original tree: rm -rf ${d.base}
6. Test both links in ${p.linkDir}:
   - cat ${d.softLinkPath} must fail with "No such file or directory" (the symbolic link is now dangling).
   - cat ${d.hardLinkPath} must still show the original content (the hard link keeps the data).
7. Record both results and the output of: ls -li ${p.linkDir}`
      : `5. Do not delete ${d.base}. Confirm that both links resolve and show the original content:
   cat ${d.softLinkPath}
   cat ${d.hardLinkPath}
6. Record the inode numbers and link counts: ls -li ${d.projectDir} ${p.linkDir}`;
    return `Complete these link operations as root.

1. Create the nested directory tree: ${d.projectDir} (use mkdir -p).
2. Inside ${d.projectDir}, create two files named ${p.softFile} and ${p.hardFile} with some content in each.
3. Create a symbolic link at ${d.softLinkPath} that points to ${d.softPath}:
     ln -s ${d.softPath} ${d.softLinkPath}
4. Create a hard link at ${d.hardLinkPath} to ${d.hardPath}:
     ln ${d.hardPath} ${d.hardLinkPath}
${deleteStep}`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local BASE_DIR=${q(d.base)}
local PROJECT_DIR=${q(d.projectDir)}
local LINK_DIR=${q(p.linkDir)}
local SOFT_PATH=${q(d.softPath)}
local HARD_PATH=${q(d.hardPath)}
local SOFT_LINK_PATH=${q(d.softLinkPath)}
local HARD_LINK_PATH=${q(d.hardLinkPath)}
local TOKEN="rhcsa-@{RANDOM}-@{RANDOM}"

rm -rf "$BASE_DIR"
rm -f "$SOFT_LINK_PATH" "$HARD_LINK_PATH"
mkdir -p "$PROJECT_DIR" "$LINK_DIR"
printf 'soft-original:%s\\n' "$TOKEN" > "$SOFT_PATH"
printf 'hard-original:%s\\n' "$TOKEN" > "$HARD_PATH"
printf '%s\\n' "$TOKEN" > "$LAB_STATE_DIR/ch02.token"
log "Created $PROJECT_DIR with files ${p.softFile} and ${p.hardFile}; cleared old links in $LINK_DIR."`;
  },
  verify(p) {
    const d = this.derived(p);
    const checks = [
      `local BASE_DIR=${q(d.base)}`,
      `local PROJECT_DIR=${q(d.projectDir)}`,
      `local SOFT_LINK_PATH=${q(d.softLinkPath)}`,
      `local HARD_LINK_PATH=${q(d.hardLinkPath)}`,
      `local SOFT_PATH=${q(d.softPath)}`,
      `local HARD_PATH=${q(d.hardPath)}`,
      `local TOKEN=""; [ -f "$LAB_STATE_DIR/ch02.token" ] && TOKEN="$(cat "$LAB_STATE_DIR/ch02.token")"`,
      `if [ -L "$SOFT_LINK_PATH" ]; then _ok "Symbolic link exists: $SOFT_LINK_PATH"; else _bad "Symbolic link not found at $SOFT_LINK_PATH"; fi`,
      `if [ -L "$HARD_LINK_PATH" ]; then _bad "$HARD_LINK_PATH is a symbolic link; a hard link must be a regular file"; else if [ -f "$HARD_LINK_PATH" ]; then _ok "Hard link exists as a regular file: $HARD_LINK_PATH"; else _bad "Hard link not found at $HARD_LINK_PATH"; fi; fi`,
      `if [ -f "$HARD_LINK_PATH" ] && [ -n "$TOKEN" ] && grep -qF "hard-original:$TOKEN" "$HARD_LINK_PATH" 2>/dev/null; then _ok "Hard link still contains the original data"; else _bad "Hard link does not contain the original data"; fi`,
      `if [ -L "$SOFT_LINK_PATH" ] && [ "$(readlink "$SOFT_LINK_PATH")" = "$SOFT_PATH" ]; then _ok "Symbolic link points to $SOFT_PATH"; else _bad "Symbolic link target is not $SOFT_PATH"; fi`,
    ];
    if (p.removeOriginal) {
      checks.push(
        `if [ ! -e "$BASE_DIR" ]; then _ok "Original tree was deleted: $BASE_DIR"; else _bad "Original tree still exists: $BASE_DIR (delete it and re-test the links)"; fi`,
        `if [ -L "$SOFT_LINK_PATH" ] && [ ! -e "$SOFT_LINK_PATH" ]; then _ok "Symbolic link is dangling after the original was deleted (expected)"; else _bad "Symbolic link still resolves; the original target was not deleted"; fi`
      );
    } else {
      checks.push(
        `if [ -L "$SOFT_LINK_PATH" ] && [ -f "$SOFT_LINK_PATH" ] && [ -n "$TOKEN" ] && grep -qF "soft-original:$TOKEN" "$SOFT_LINK_PATH" 2>/dev/null; then _ok "Symbolic link resolves to the original data"; else _bad "Symbolic link does not resolve to the original data"; fi`,
        `if [ -d "$PROJECT_DIR" ] && [ -f "$SOFT_PATH" ] && [ -f "$HARD_PATH" ]; then _ok "Original files were kept in $PROJECT_DIR"; else _bad "Original files are missing from $PROJECT_DIR"; fi`
      );
    }
    return checks.join("\n");
  },
};

// ============================================================================
// CHAPTER 3 — vim global replace
// ============================================================================
const ch03 = {
  id: "ch03-vim",
  day: 1,
  chapters: [3],
  title: "Create /home/student/data in vim and replace text globally",
  summary: "Insert two lines in vim, enable line numbers, replace redhat with RHEL10 everywhere with :%s/redhat/RHEL10/g, and save.",
  tags: ["vim", ":set nu", ":%s", ":wq"],
  params: [
    label("filePath", "File to create", "/home/student/data", { wide: true, validate: validateSafePath }),
    label("line1", "First line", "Learning redhat Linux", { wide: true, validate: (v) => (v.trim() && !/[\r\n]/.test(v) && v.length <= 100 ? "" : "Enter one line of text (max 100 characters).") }),
    label("line2", "Second line", "Welcome to redhat", { wide: true, validate: (v) => (v.trim() && !/[\r\n]/.test(v) && v.length <= 100 ? "" : "Enter one line of text (max 100 characters).") }),
    label("oldWord", "Word to replace", "redhat", { validate: (v) => (/^[A-Za-z0-9_.-]{1,24}$/.test(v) ? "" : "Use one word: letters, digits, dot, underscore or hyphen.") }),
    label("newWord", "Replacement word", "RHEL10", { validate: (v) => (/^[A-Za-z0-9_.-]{1,24}$/.test(v) ? "" : "Use one word: letters, digits, dot, underscore or hyphen.") }),
  ],
  randomize(rng) {
    const suffix = randDigits(rng, 2);
    return {
      filePath: `/home/student/data_${randToken(rng, 3)}`,
      line1: `Learning redhat Linux ${suffix}`,
      line2: `Welcome to redhat ${suffix}`,
      oldWord: "redhat",
      newWord: "RHEL10",
    };
  },
  prompt(p) {
    return `Create the file ${p.filePath} using vim.

1. Open ${p.filePath} in vim and enter Insert mode (press i).
2. Insert these two lines exactly, one per line:
     ${p.line1}
     ${p.line2}
3. Return to Normal mode (Esc) and show line numbers:  :set nu
4. Replace every occurrence of "${p.oldWord}" with "${p.newWord}" in the whole file:
     :%s/${p.oldWord}/${p.newWord}/g
5. Save and quit:  :wq
6. Confirm the final content from the shell:  cat ${p.filePath}
   Each line must show ${p.newWord} in place of every ${p.oldWord}.`;
  },
  setup(p) {
    return `local FILE_PATH=${q(p.filePath)}
mkdir -p "$(dirname "$FILE_PATH")"
rm -f "$FILE_PATH"
log "Removed any old $FILE_PATH. Create it with vim during the task."`;
  },
  verify(p) {
    const expectedLines = [p.line1.split(p.oldWord).join(p.newWord), p.line2.split(p.oldWord).join(p.newWord)];
    const expected = expectedLines.join("\n");
    return [
      `local FILE_PATH=${q(p.filePath)}`,
      `local EXPECTED=${q(expected)}`,
      `if [ -f "$FILE_PATH" ]; then _ok "File exists: $FILE_PATH"; else _bad "File not found: $FILE_PATH (create it with vim)"; fi`,
      `if [ -f "$FILE_PATH" ] && [ "$(cat "$FILE_PATH" 2>/dev/null)" = "$EXPECTED" ]; then _ok "Both lines are present with every '${p.oldWord}' replaced by '${p.newWord}'"; else _bad "File content does not match the two expected replaced lines"; fi`,
      `if [ -f "$FILE_PATH" ] && [ "$(wc -l < "$FILE_PATH" 2>/dev/null | tr -d ' ')" -ge 1 ] && [ -n "$(tail -n 1 "$FILE_PATH" 2>/dev/null)" ]; then _ok "File has complete lines and a saved final line"; else _bad "File is empty or the final line is incomplete"; fi`,
      `_manual "Line numbers (:set nu) are a view setting in vim; the verifier checks the saved file content."`,
    ].join("\n");
  },
};

// ============================================================================
// CHAPTER 4 — SSH key pairs
// ============================================================================
const ch04 = {
  id: "ch04-ssh-key",
  day: 1,
  chapters: [4],
  title: "Ed25519 SSH key pair and ssh-copy-id",
  summary: "Generate an Ed25519 key for student (passwordless, passphrase-protected or custom path), copy the public key with ssh-copy-id and verify key login.",
  tags: ["ssh-keygen", "ssh-copy-id", "authorized_keys", "ed25519"],
  params: [
    label("user", "Local user", "student", { validate: (v) => validateUsername(v) || (v === "root" ? "Choose a non-root local user." : "") }),
    label("homeDir", "Local home directory", "/home/student", { wide: true, validate: (v) => (/^\/home\/[A-Za-z0-9._-]+$/.test(v) ? "" : "Use a single directory under /home (for example /home/student).") }),
    label("target", "Remote target (user@host)", "student@servera", { wide: true, validate: (v) => (/^[a-z_][a-z0-9_-]{0,31}@[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/.test(v) ? "" : "Use user@host, for example student@servera.") }),
    S("authMode", "Key mode", "passwordless", [
      { value: "passwordless", label: "Passwordless Ed25519 key" },
      { value: "passphrase", label: "Passphrase-protected Ed25519 key" },
      { value: "custom", label: "Custom key path (passwordless)" },
    ]),
    label("passphrase", "Passphrase (passphrase mode)", "redhat", { validate: (v) => (/^[^\r\n]{1,64}$/.test(v) ? "" : "Use 1–64 characters on one line.") }),
    label("customKeyPath", "Custom private key path (custom mode)", "/home/student/file2", { wide: true, validate: validateSafePath }),
  ],
  randomize(rng) {
    const token = `${randToken(rng, 3)}${randDigits(rng, 2)}`;
    return {
      user: "student",
      homeDir: "/home/student",
      target: pick(rng, ["student@servera", "student@serverb"]),
      authMode: pick(rng, ["passwordless", "passphrase", "custom"]),
      passphrase: `${pick(rng, ["redhat", "podman", "ansible", "selinux", "systemd"])}${randDigits(rng, 2)}`,
      customKeyPath: `/home/student/key_${token}`,
    };
  },
  derived(p) {
    const home = p.homeDir.replace(/\/+$/, "");
    if (p.authMode === "custom") return { keyPath: p.customKeyPath, keyDir: p.customKeyPath.slice(0, p.customKeyPath.lastIndexOf("/")) || "/" };
    const keyPath = p.authMode === "passphrase" ? `${home}/.ssh/id_ed25519_secure` : `${home}/.ssh/id_ed25519`;
    return { keyPath, keyDir: `${home}/.ssh` };
  },
  prompt(p) {
    const keyPath = this.derived(p).keyPath;
    const [targetUser, targetHost] = p.target.split("@");
    let gen;
    if (p.authMode === "passwordless") {
      gen = `Generate a passwordless Ed25519 key pair at ${keyPath}:
     ssh-keygen -t ed25519 -f ${keyPath} -N "" -C "${p.user}@$(hostname)"`;
    } else if (p.authMode === "passphrase") {
      gen = `Generate a passphrase-protected Ed25519 key pair at ${keyPath}. Run the command and enter the passphrase "${p.passphrase}" at both prompts:
     ssh-keygen -t ed25519 -f ${keyPath} -C "${p.user}@$(hostname)"`;
    } else {
      gen = `Generate a passwordless Ed25519 key pair with a custom file name (the -i option selects this key later):
     ssh-keygen -t ed25519 -f ${keyPath} -N "" -C "${p.user}@$(hostname)"`;
    }
    const loginHint = p.authMode === "passphrase" ? ` (SSH will ask for the key passphrase "${p.passphrase}")` : "";
    return `Set up key-based SSH authentication for local user ${p.user} to ${p.target}.

1. ${gen}
2. Copy the public key to the remote account (enter the remote account password once when prompted):
     ssh-copy-id -i ${keyPath}.pub ${p.target}
3. Test key-based login:
     ssh -i ${keyPath} ${p.target} hostname${loginHint}
4. Check permissions: ~/.ssh must be 700 and the private key ${keyPath} must be 600:
     ls -ld ${p.homeDir}/.ssh
     ls -l ${keyPath}
5. The remote user's ~/.ssh/authorized_keys must contain your public key (${keyPath}.pub).

Note: Run this task on the machine that can reach ${targetHost} as ${targetUser}. The setup script prepares the local key directory only; it does not log in to ${targetHost}.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local AUTH_USER=${q(p.user)}
local HOME_DIR=${q(p.homeDir)}
local KEY_PATH=${q(d.keyPath)}
local KEY_DIR=${q(d.keyDir)}
local TARGET=${q(p.target)}

ensure_user "$AUTH_USER" /bin/bash
if [ ! -d "$HOME_DIR" ]; then
  install -d -m 755 "$HOME_DIR"
  chown "$AUTH_USER:$AUTH_USER" "$HOME_DIR"
fi
install -d -m 700 "$HOME_DIR/.ssh"
chown "$AUTH_USER:$AUTH_USER" "$HOME_DIR/.ssh"
mkdir -p "$KEY_DIR"
case "$KEY_DIR" in
  "$HOME_DIR"|"$HOME_DIR"/*) chown "$AUTH_USER:$AUTH_USER" "$KEY_DIR" ;;
esac
rm -f "$KEY_PATH" "$KEY_PATH.pub"
log "Prepared $HOME_DIR/.ssh for $AUTH_USER and removed old key files at $KEY_PATH."
log "Remote target: $TARGET. Setup does not log in to it; run ssh-copy-id during the task."`;
  },
  verify(p) {
    const d = this.derived(p);
    const keyPass = p.authMode === "passphrase" ? p.passphrase : "";
    return `local AUTH_USER=${q(p.user)}
local HOME_DIR=${q(p.homeDir)}
local KEY_PATH=${q(d.keyPath)}
local TARGET=${q(p.target)}
local KEY_PASS=${q(keyPass)}
local ASKPASS=""

if id "$AUTH_USER" >/dev/null 2>&1; then _ok "Local user exists: $AUTH_USER"; else _bad "Local user does not exist: $AUTH_USER"; fi
if [ -f "$KEY_PATH" ] && [ -f "$KEY_PATH.pub" ]; then _ok "Private and public key files exist at $KEY_PATH"; else _bad "Key pair not found: $KEY_PATH and $KEY_PATH.pub"; fi
if [ -f "$KEY_PATH" ]; then
  if [ "$(stat -c '%U' "$KEY_PATH" 2>/dev/null)" = "$AUTH_USER" ] && [ "$(stat -c '%a' "$KEY_PATH" 2>/dev/null)" = "600" ]; then _ok "Private key is owned by $AUTH_USER with mode 600"; else _bad "Private key must be owned by $AUTH_USER with mode 600 (found $(stat -c '%U %a' "$KEY_PATH" 2>/dev/null))"; fi
  if ssh-keygen -l -f "$KEY_PATH" 2>/dev/null | grep -q "(ED25519)"; then _ok "Key type is Ed25519"; else _bad "Key is missing or not an Ed25519 key"; fi
  if ssh-keygen -y -P "$KEY_PASS" -f "$KEY_PATH" >/dev/null 2>&1; then
    if [ -n "$KEY_PASS" ]; then _ok "Private key opens with the configured passphrase"; else _ok "Private key is passwordless (empty passphrase)"; fi
  else
    if [ -n "$KEY_PASS" ]; then _bad "Private key does not open with passphrase '${p.passphrase}'"; else _bad "Private key is not passwordless (it has a passphrase)"; fi
  fi
fi
if [ -f "$KEY_PATH" ] && [ -f "$KEY_PATH.pub" ]; then
  local PRIV_PUB PUB_KEY
  PRIV_PUB="$(ssh-keygen -y -P "$KEY_PASS" -f "$KEY_PATH" 2>/dev/null | awk '{print $1" "$2}' || true)"
  PUB_KEY="$(awk '{print $1" "$2}' "$KEY_PATH.pub" 2>/dev/null || true)"
  if [ -n "$PRIV_PUB" ] && [ "$PRIV_PUB" = "$PUB_KEY" ]; then _ok "Public key matches the private key"; else _bad "Public key does not match the private key"; fi
fi
if [ "$(stat -c '%a' "$HOME_DIR/.ssh" 2>/dev/null)" = "700" ]; then _ok "$HOME_DIR/.ssh has mode 700"; else _bad "$HOME_DIR/.ssh must have mode 700"; fi

# Test key-based login as the local user. A temporary askpass helper supplies the key passphrase non-interactively.
if [ -n "$KEY_PASS" ] && [ -f "$KEY_PATH" ]; then
  ASKPASS="$(mktemp /tmp/rhcsa-askpass.XXXXXX)"
  printf '#!/bin/sh\\nprintf "%%s\\\\n" %s\\n' ${q(p.passphrase)} > "$ASKPASS"
  chmod 700 "$ASKPASS"
  chown "$AUTH_USER" "$ASKPASS" 2>/dev/null || true
fi
remote_ssh() {
  if [ -n "$ASKPASS" ]; then
    as_user "$AUTH_USER" env SSH_ASKPASS="$ASKPASS" SSH_ASKPASS_REQUIRE=force DISPLAY=:0 setsid -w ssh -i "$KEY_PATH" -o IdentitiesOnly=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "$TARGET" "$@" </dev/null
  else
    as_user "$AUTH_USER" ssh -i "$KEY_PATH" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "$TARGET" "$@" </dev/null
  fi
}
if [ -f "$KEY_PATH" ] && [ -f "$KEY_PATH.pub" ] && remote_ssh true >/dev/null 2>&1; then
  _ok "Key-based SSH login to $TARGET works without the remote account password"
  local KEY_B64
  KEY_B64="$(awk '{print $2}' "$KEY_PATH.pub" 2>/dev/null || true)"
  if [ -n "$KEY_B64" ] && remote_ssh "grep -qF -- $(printf '%q' "$KEY_B64") ~/.ssh/authorized_keys" >/dev/null 2>&1; then _ok "Remote ~/.ssh/authorized_keys contains this public key"; else _bad "Remote ~/.ssh/authorized_keys does not contain this public key"; fi
else
  _bad "Could not log in to $TARGET with $KEY_PATH (check that the target is reachable and ssh-copy-id was run)"
fi
[ -n "$ASKPASS" ] && rm -f "$ASKPASS" || true
_manual "If ssh-copy-id prompted for the remote account password, that manual step cannot be graded here."`;
  },
};

// ============================================================================
// CHAPTERS 5 & 6 — Subscription Manager and RHEL Lightspeed
// ============================================================================
const ch0506 = {
  id: "ch0506-subscription-lightspeed",
  day: 1,
  chapters: [5, 6],
  title: "Register with subscription-manager and query RHEL Lightspeed",
  summary: "Register and attach a subscription, confirm status and enabled repos, install command-line-assistant, and ask c a question.",
  tags: ["subscription-manager", "command-line-assistant", "Lightspeed", "c"],
  params: [
    label("username", "Red Hat username", "student", { validate: (v) => (/^[A-Za-z0-9_.@-]{1,64}$/.test(v) ? "" : "Use letters, digits, . _ @ - only.") }),
    label("password", "Red Hat password (lab placeholder)", "redhat", { validate: (v) => (/^[^\s'"]{1,64}$/.test(v) ? "" : "Use 1–64 non-space characters without quotes.") }),
    label("query", "Lightspeed question", "what is the command to create directory", { wide: true, validate: (v) => (v.trim() && !/[\r\n]/.test(v) && v.length <= 180 ? "" : "Enter one question on a single line (max 180 characters).") }),
  ],
  randomize(rng) {
    return {
      query: pick(rng, [
        "what is the command to create directory",
        "how do I show free memory in human readable format",
        "how do I list all block devices",
        "how do I find lines that contain a pattern in a file",
        "how do I show enabled repositories on RHEL 10",
        "how do I see the last five lines of a log file",
      ]),
    };
  },
  prompt(p) {
    return `Complete these subscription and RHEL Lightspeed steps on a registered lab system.

1. Switch to a full root login shell:
     su - root
2. Register this system with Red Hat Subscription Management and attach a suitable subscription:
     subscription-manager register --username=${p.username} --password=${p.password} --auto-attach
3. Confirm the subscription is current and list the enabled repositories:
     subscription-manager status
     subscription-manager repos --list-enabled
4. Install the RHEL Lightspeed command-line assistant:
     dnf install command-line-assistant -y
5. Ask Lightspeed a one-shot question with c:
     c "${p.query}"
6. Read the suggested command and check it with a man page or --help before you run anything. Optional: start an interactive chat with:
     c chat "how do I check enabled repositories"
   Leave the chat with exit or Ctrl+D.

Note: Registration needs a valid Red Hat account/subscription or the lab's registration server. If the lab is offline, note which step is blocked and explain why. In the offline EX200 exam, RHEL Lightspeed is not available.`;
  },
  setup() {
    return `log "Subscription + Lightspeed task: setup does not register the system or embed credentials in shell history."
have subscription-manager || warn "subscription-manager is not installed on this VM."
have dnf || warn "dnf is not available on this VM."`;
  },
  verify() {
    return `if have subscription-manager; then _ok "subscription-manager is installed"; else _bad "subscription-manager is not installed"; fi
if have subscription-manager && subscription-manager status 2>/dev/null | grep -qi "Overall Status:[[:space:]]*Current"; then _ok "Subscription status is Current"; else _bad "Subscription status is not Current (register the system and attach a subscription)"; fi
if have subscription-manager && [ "$(subscription-manager repos --list-enabled 2>/dev/null | grep -c '^Repo ID:')" -ge 1 ]; then _ok "At least one repository is enabled"; else _bad "No enabled repositories reported by subscription-manager"; fi
if rpm -q command-line-assistant >/dev/null 2>&1; then _ok "Package command-line-assistant is installed"; else _bad "Package command-line-assistant is not installed"; fi
if have c; then _ok "Lightspeed command 'c' is available in PATH"; else _bad "Command 'c' is not available (install command-line-assistant)"; fi
_manual "Ask Lightspeed with the c command from the task sheet and review its suggested command."`;
  },
};

// ============================================================================
// CHAPTER 7 — Users: natasha, harry and rename max -> developer
// ============================================================================
const ch07Users = {
  id: "ch07-users",
  day: 2,
  chapters: [7],
  title: "Create users and rename max to developer",
  summary: "Create natasha and harry, then rename max to developer with UID 1100, comment Developer and moved home /home/developer in one usermod command.",
  tags: ["useradd", "usermod", "userdel", "nologin"],
  params: [
    label("user1", "First new user", "natasha", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    label("user2", "Second new user", "harry", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    S("user2Shell", "Login shell for the second user", "/sbin/nologin", [
      { value: "/sbin/nologin", label: "/sbin/nologin (no interactive login)" },
      { value: "/bin/bash", label: "/bin/bash (interactive login)" },
    ]),
    label("oldName", "Existing user to rename (created by setup)", "max", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    label("newName", "New login name", "developer", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    N("newUid", "New UID", 1100, { min: 1000, max: 60000, step: 1 }),
    label("comment", "GECOS comment", "Developer", { wide: true, validate: (v) => (v.trim() && !/[\r\n:]/.test(v) && v.length <= 80 ? "" : "Use 1–80 characters, no colon and no line breaks.") }),
    label("newHome", "New home directory", "/home/developer", { wide: true, validate: (v) => (/^\/home\/[A-Za-z0-9._-]+$/.test(v) ? "" : "Use a single directory under /home (for example /home/developer).") }),
  ],
  randomize(rng) {
    const newName = randomUser(rng, "dev");
    return {
      user1: randomUser(rng, "nat"),
      user2: randomUser(rng, "har"),
      user2Shell: pick(rng, ["/sbin/nologin", "/sbin/nologin", "/bin/bash"]),
      oldName: randomUser(rng, "old"),
      newName,
      newUid: rngInt(1200, 1900),
      comment: `Developer ${randDigits(rng, 2)}`,
      newHome: `/home/${newName}`,
    };
  },
  prompt(p) {
    const shellNote = p.user2Shell === "/sbin/nologin" ? "so the account cannot open an interactive shell" : "so the account can log in interactively";
    return `Perform these account changes as root on this RHEL 10 VM.

1. Create user ${p.user1} with a home directory and a valid login shell. Set a password with passwd ${p.user1} so the account is usable.
2. Create user ${p.user2} with login shell ${p.user2Shell} (${shellNote}):
     useradd -s ${p.user2Shell} ${p.user2}
3. User ${p.oldName} already exists. Rename ${p.oldName} to ${p.newName}, change its UID to ${p.newUid}, set the comment to "${p.comment}", and move its home directory to ${p.newHome} in one usermod command:
     usermod -l ${p.newName} -u ${p.newUid} -c "${p.comment}" -d ${p.newHome} -m ${p.oldName}
4. Confirm the result:
     id ${p.newName}
     getent passwd ${p.newName}
     ls -ld ${p.newHome}
     ls -l ${p.newHome}/course_marker.txt
The file course_marker.txt inside the old home directory must still be present (ownership follows the new UID) after the move. User ${p.oldName} must no longer exist.`;
  },
  setup(p) {
    return `local USER1=${q(p.user1)}
local USER2=${q(p.user2)}
local USER2_SHELL=${q(p.user2Shell)}
local OLD_NAME=${q(p.oldName)}
local NEW_NAME=${q(p.newName)}
local NEW_UID=${q(p.newUid)}
local NEW_HOME=${q(p.newHome)}

for u in "$USER1" "$USER2" "$NEW_NAME" "$OLD_NAME"; do
  if id "$u" >/dev/null 2>&1; then
    userdel -r "$u" >/dev/null 2>&1 || userdel "$u" >/dev/null 2>&1 || true
  fi
done
rm -rf "$NEW_HOME"

# Pick a temporary UID for the old user that is not the target UID and is unused.
local TMP_UID=1500
while getent passwd "$TMP_UID" >/dev/null 2>&1 || [ "$TMP_UID" -eq "$NEW_UID" ]; do TMP_UID=$((TMP_UID + 1)); done
useradd -m -u "$TMP_UID" -c "Temporary User" -s /bin/bash "$OLD_NAME"
printf 'Moved with usermod -d -m\\n' > "/home/$OLD_NAME/course_marker.txt"
chown "$OLD_NAME:$OLD_NAME" "/home/$OLD_NAME/course_marker.txt" 2>/dev/null || chown "$OLD_NAME" "/home/$OLD_NAME/course_marker.txt"

if getent passwd "$NEW_UID" >/dev/null 2>&1; then
  warn "UID $NEW_UID is already used by $(getent passwd "$NEW_UID" | cut -d: -f1). The student's usermod -u $NEW_UID will fail until that UID is free."
fi
log "Prepared: $OLD_NAME exists (UID $TMP_UID, home /home/$OLD_NAME with course_marker.txt). $USER1 and $USER2 do not exist yet."`;
  },
  verify(p) {
    return `local USER1=${q(p.user1)}
local USER2=${q(p.user2)}
local USER2_SHELL=${q(p.user2Shell)}
local OLD_NAME=${q(p.oldName)}
local NEW_NAME=${q(p.newName)}
local NEW_UID=${q(p.newUid)}
local COMMENT=${q(p.comment)}
local NEW_HOME=${q(p.newHome)}

if id "$USER1" >/dev/null 2>&1; then _ok "User $USER1 exists"; else _bad "User $USER1 was not created"; fi
if id "$USER2" >/dev/null 2>&1; then _ok "User $USER2 exists"; else _bad "User $USER2 was not created"; fi
if id "$USER2" >/dev/null 2>&1 && [ "$(getent passwd "$USER2" | cut -d: -f7)" = "$USER2_SHELL" ]; then _ok "User $USER2 has login shell $USER2_SHELL"; else _bad "User $USER2 must have login shell $USER2_SHELL"; fi
if id "$NEW_NAME" >/dev/null 2>&1; then _ok "Renamed user $NEW_NAME exists"; else _bad "User $NEW_NAME does not exist"; fi
if id "$NEW_NAME" >/dev/null 2>&1 && [ "$(id -u "$NEW_NAME")" = "$NEW_UID" ]; then _ok "$NEW_NAME has UID $NEW_UID"; else _bad "$NEW_NAME does not have UID $NEW_UID (found $(id -u "$NEW_NAME" 2>/dev/null || echo missing))"; fi
if id "$NEW_NAME" >/dev/null 2>&1 && [ "$(getent passwd "$NEW_NAME" | cut -d: -f5)" = "$COMMENT" ]; then _ok "$NEW_NAME has comment '$COMMENT'"; else _bad "$NEW_NAME comment is not '$COMMENT' (found '$(getent passwd "$NEW_NAME" 2>/dev/null | cut -d: -f5)')"; fi
if id "$NEW_NAME" >/dev/null 2>&1 && [ "$(getent passwd "$NEW_NAME" | cut -d: -f6)" = "$NEW_HOME" ]; then _ok "$NEW_NAME has home directory field $NEW_HOME"; else _bad "$NEW_NAME home field is not $NEW_HOME"; fi
if id "$OLD_NAME" >/dev/null 2>&1; then _bad "Old user $OLD_NAME still exists"; else _ok "Old user $OLD_NAME no longer exists"; fi
if [ -d "$NEW_HOME" ] && [ "$(stat -c '%U' "$NEW_HOME" 2>/dev/null)" = "$NEW_NAME" ]; then _ok "Home directory $NEW_HOME exists and is owned by $NEW_NAME"; else _bad "Home directory $NEW_HOME is missing or not owned by $NEW_NAME"; fi
if [ -f "$NEW_HOME/course_marker.txt" ] && [ "$(stat -c '%U' "$NEW_HOME/course_marker.txt" 2>/dev/null)" = "$NEW_NAME" ]; then _ok "Existing home contents moved (course_marker.txt is owned by $NEW_NAME)"; else _bad "Existing home contents were not moved correctly (course_marker.txt missing or wrong owner)"; fi`;
  },
};

// ============================================================================
// CHAPTER 7 — chage password aging
// ============================================================================
const ch07Chage = {
  id: "ch07-chage",
  day: 2,
  chapters: [7],
  title: "Password aging and account expiry with chage",
  summary: "Set minimum 10, maximum 30 and warning 5 days, plus account expiry 2026-12-31 for user sample.",
  tags: ["chage", "password aging", "account expiry"],
  params: [
    label("user", "User", "sample", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    N("minDays", "Minimum days between password changes", 10, { min: 0, max: 99999, step: 1 }),
    N("maxDays", "Maximum days between password changes", 30, { min: 1, max: 99999, step: 1 }),
    N("warnDays", "Warning days before expiry", 5, { min: 0, max: 9999, step: 1 }),
    label("expireDate", "Account expiration date", "2026-12-31", { validate: validateDate }),
  ],
  randomize(rng) {
    const minDays = pick(rng, [5, 7, 10, 14]);
    const maxDays = minDays + pick(rng, [20, 25, 30, 40]);
    return {
      user: randomUser(rng, "aged"),
      minDays,
      maxDays,
      warnDays: pick(rng, [3, 5, 7]),
      expireDate: randomDate(rng, 2027, 2029),
    };
  },
  prompt(p) {
    return `Configure password aging and account expiry for user ${p.user} with chage.

Required values:
- Minimum number of days between password changes: ${p.minDays}
- Maximum number of days between password changes: ${p.maxDays}
- Number of days of warning before password expires: ${p.warnDays}
- Account expiration date: ${p.expireDate}

Run the change in one command:
     chage -m ${p.minDays} -M ${p.maxDays} -W ${p.warnDays} -E ${p.expireDate} ${p.user}

Then verify with:
     chage -l ${p.user}

The user ${p.user} already exists. Do not change the password itself.`;
  },
  setup(p) {
    return `local AUTH_USER=${q(p.user)}
if id "$AUTH_USER" >/dev/null 2>&1; then
  userdel -r "$AUTH_USER" >/dev/null 2>&1 || userdel "$AUTH_USER" >/dev/null 2>&1 || true
fi
useradd -m "$AUTH_USER"
# Baseline: password aging defaults, account never expires.
chage -m 0 -M 99999 -W 7 -I -1 -E -1 "$AUTH_USER" 2>/dev/null || true
log "Recreated user $AUTH_USER with default aging (min 0, max 99999, warn 7, no account expiry)."`;
  },
  verify(p) {
    return `local AUTH_USER=${q(p.user)}
local MIN_DAYS=${q(p.minDays)}
local MAX_DAYS=${q(p.maxDays)}
local WARN_DAYS=${q(p.warnDays)}
local EXPIRE_DATE=${q(p.expireDate)}
if ! id "$AUTH_USER" >/dev/null 2>&1; then
  _bad "User $AUTH_USER does not exist"
else
  _ok "User $AUTH_USER exists"
  local AGING MIN_VAL MAX_VAL WARN_VAL EXP_RAW EXP_NORM
  AGING="$(chage -l "$AUTH_USER" 2>/dev/null || true)"
  MIN_VAL="$(printf '%s\\n' "$AGING" | awk -F: '/^Minimum number of days between password change/ {gsub(/[[:space:]]/, "", $2); print $2}')"
  MAX_VAL="$(printf '%s\\n' "$AGING" | awk -F: '/^Maximum number of days between password change/ {gsub(/[[:space:]]/, "", $2); print $2}')"
  WARN_VAL="$(printf '%s\\n' "$AGING" | awk -F: '/^Number of days of warning before password expires/ {gsub(/[[:space:]]/, "", $2); print $2}')"
  if [ "$MIN_VAL" = "$MIN_DAYS" ]; then _ok "Minimum days = $MIN_DAYS"; else _bad "Minimum days is '$MIN_VAL', expected $MIN_DAYS"; fi
  if [ "$MAX_VAL" = "$MAX_DAYS" ]; then _ok "Maximum days = $MAX_DAYS"; else _bad "Maximum days is '$MAX_VAL', expected $MAX_DAYS"; fi
  if [ "$WARN_VAL" = "$WARN_DAYS" ]; then _ok "Warning days = $WARN_DAYS"; else _bad "Warning days is '$WARN_VAL', expected $WARN_DAYS"; fi
  EXP_RAW="$(printf '%s\\n' "$AGING" | awk -F: '/^Account expires/ {sub(/^[[:space:]]+/, "", $2); print $2}')"
  EXP_NORM="$(date -d "$EXP_RAW" +%F 2>/dev/null || true)"
  if [ -n "$EXP_NORM" ] && [ "$EXP_NORM" = "$EXPIRE_DATE" ]; then _ok "Account expires on $EXPIRE_DATE"; else _bad "Account expires is '$EXP_RAW', expected $EXPIRE_DATE"; fi
fi`;
  },
};

// ============================================================================
// CHAPTER 7 — motd, issue and /etc/skel
// ============================================================================
const ch07LoginFiles = {
  id: "ch07-login-files",
  day: 2,
  chapters: [7],
  title: "Login banners and /etc/skel default files",
  summary: "Set /etc/motd and /etc/issue, and add sample and test files to /etc/skel so every new user receives them.",
  tags: ["/etc/motd", "/etc/issue", "/etc/skel", "useradd"],
  params: [
    label("motdText", "Text for /etc/motd", "Welcome to redhat", { wide: true, validate: (v) => (v.trim() && !/[\r\n]/.test(v) && v.length <= 120 ? "" : "Enter one line (max 120 characters).") }),
    label("issueText", "Text for /etc/issue", "Thanks for login", { wide: true, validate: (v) => (v.trim() && !/[\r\n]/.test(v) && v.length <= 120 ? "" : "Enter one line (max 120 characters).") }),
    label("skelFiles", "Skeleton files (space-separated)", "sample test", {
      wide: true,
      validate: (v) => {
        const names = v.trim().split(/\s+/);
        if (!names.length || names.length > 5) return "List 1–5 file names separated by spaces.";
        if (new Set(names).size !== names.length) return "Use unique file names.";
        if (names.some((n) => !/^[A-Za-z0-9._-]{1,48}$/.test(n) || n === "." || n === "..")) return "Use plain file names: letters, digits, dot, underscore or hyphen.";
        return "";
      },
    }),
  ],
  randomize(rng) {
    const n = randDigits(rng, 2);
    return {
      motdText: `Welcome to redhat ${n}`,
      issueText: `Thanks for login ${n}`,
      skelFiles: `sample${n} test${n}`,
    };
  },
  prompt(p) {
    const names = p.skelFiles.trim().split(/\s+/);
    return `Configure login messages and default files for new users on this RHEL 10 VM.

1. Set /etc/motd (shown after a successful login) to exactly this line:
     ${p.motdText}
2. Set /etc/issue (shown before the text-console login prompt) to exactly this line:
     ${p.issueText}
3. Create empty files named ${names.join(", ")} in /etc/skel so every newly created user automatically receives them in their home directory:
     touch ${names.map((n) => `/etc/skel/${n}`).join(" ")}
4. Test it: create a temporary user (for example useradd skeltest), confirm the files exist in the new home directory, then remove the test user (userdel -r skeltest).

Useful commands:
     echo "${p.motdText}" > /etc/motd
     echo "${p.issueText}" > /etc/issue
     ls -la /etc/skel

Do not edit existing users' home directories; the requirement is about newly created users.`;
  },
  setup(p) {
    const names = p.skelFiles.trim().split(/\s+/);
    return `local SKEL_STATE="$LAB_STATE_DIR/ch07-login-files.skel"
locale_skel_state() { :; }
if [ -f "$SKEL_STATE" ]; then
  while IFS= read -r old; do [ -n "$old" ] && rm -rf "/etc/skel/$old"; done < "$SKEL_STATE"
fi
printf '%s\\n' ${names.map((n) => q(n)).join(" ")} > "$SKEL_STATE"
# Also clear the standard lab names in case no state file existed yet.
rm -rf /etc/skel/sample /etc/skel/test
mkdir -p /etc/skel
# Reset banners to empty so the student must set them.
: > /etc/motd
: > /etc/issue
userdel -r rhcsa_skel_check >/dev/null 2>&1 || true
log "Reset /etc/motd and /etc/issue to empty; removed old skel files ${names.join(", ")}."`;
  },
  verify(p) {
    const names = p.skelFiles.trim().split(/\s+/);
    const lines = [
      `if [ "$(cat /etc/motd 2>/dev/null)" = ${q(p.motdText)} ]; then _ok "/etc/motd has the required text"; else _bad "/etc/motd does not match '${p.motdText}' (found '$(head -n 1 /etc/motd 2>/dev/null)')"; fi`,
      `if [ "$(cat /etc/issue 2>/dev/null)" = ${q(p.issueText)} ]; then _ok "/etc/issue has the required text"; else _bad "/etc/issue does not match '${p.issueText}'"; fi`,
    ];
    for (const n of names) {
      lines.push(`if [ -e ${q(`/etc/skel/${n}`)} ]; then _ok "/etc/skel/${n} exists"; else _bad "/etc/skel/${n} is missing"; fi`);
    }
    lines.push(
      `local TEST_USER="rhcsa_skel_check"`,
      `userdel -r "$TEST_USER" >/dev/null 2>&1 || true`,
      `if useradd -m "$TEST_USER" >/dev/null 2>&1; then`,
      `  local TEST_HOME="$(getent passwd "$TEST_USER" | cut -d: -f6)"`,
      `  local MISSING=""`,
      ...names.map((n) => `  [ -e "$TEST_HOME/${n}" ] || MISSING="$MISSING ${n}"`),
      `  if [ -z "$MISSING" ]; then _ok "A newly created user receives ${names.join(", ")} in its home directory"; else _bad "A newly created user is missing:${"$"}{MISSING} (check /etc/skel)"; fi`,
      `  userdel -r "$TEST_USER" >/dev/null 2>&1 || true`,
      `else`,
      `  _bad "Could not create a test user to verify /etc/skel"; rm -rf "/home/$TEST_USER" 2>/dev/null || true`,
      `fi`
    );
    return lines.join("\n");
  },
};

// ============================================================================
// CHAPTER 7 — Groups
// ============================================================================
const ch07Groups = {
  id: "ch07-groups",
  day: 2,
  chapters: [7],
  title: "Rename group college to office and manage members",
  summary: "Create college, rename it to office with GID 2000, set four members with gpasswd -M, and make office the primary group of sample.",
  tags: ["groupadd", "groupmod", "gpasswd", "usermod -g"],
  params: [
    label("oldGroup", "Initial group name", "college", { validate: (v) => validateGroupName(v) || reservedGroup(v) }),
    label("newGroup", "Renamed group", "office", { validate: (v) => validateGroupName(v) || reservedGroup(v) }),
    N("newGid", "New GID", 2000, { min: 1000, max: 60000, step: 1 }),
    label("members", "Members (space-separated)", "user1 user2 user3 user4", {
      wide: true,
      validate: (v) => {
        const names = v.trim().split(/\s+/);
        if (!names.length || names.length > 8) return "List 1–8 user names separated by spaces.";
        if (new Set(names).size !== names.length) return "Use unique user names.";
        if (names.some((n) => validateUsername(n) || reservedUser(n))) return "Each member must be a regular user name (not root, student or a system account).";
        return "";
      },
    }),
    label("primaryUser", "User whose primary group changes", "sample", { validate: (v) => validateUsername(v) || reservedUser(v) }),
  ],
  randomize(rng) {
    const n = randDigits(rng, 2);
    return {
      oldGroup: `college${n}`,
      newGroup: `office${n}`,
      newGid: rngInt(2000, 2900),
      members: `user1${n} user2${n} user3${n} user4${n}`,
      primaryUser: `sample${n}`,
    };
  },
  prompt(p) {
    const members = p.members.trim().split(/\s+/);
    return `All listed users already exist. Perform these group changes as root.

1. Create a group named ${p.oldGroup}:
     groupadd ${p.oldGroup}
2. Rename ${p.oldGroup} to ${p.newGroup} and set its GID to ${p.newGid} in one command:
     groupmod -n ${p.newGroup} -g ${p.newGid} ${p.oldGroup}
3. Add the following users to ${p.newGroup} as supplementary members, replacing any existing member list:
     ${members.join(", ")}
   Use: gpasswd -M ${members.join(",")} ${p.newGroup}
4. Set ${p.newGroup} as the primary group of user ${p.primaryUser}:
     usermod -g ${p.newGroup} ${p.primaryUser}
5. Verify with:
     getent group ${p.newGroup}
     id ${p.primaryUser}
     id ${members[0]}
Do not create new users; setup has already created them.`;
  },
  setup(p) {
    const members = p.members.trim().split(/\s+/);
    return `local OLD_GROUP=${q(p.oldGroup)}
local NEW_GROUP=${q(p.newGroup)}
local NEW_GID=${q(p.newGid)}
local MEMBERS=(${members.map((m) => q(m)).join(" ")})
local PRIMARY_USER=${q(p.primaryUser)}

for u in "@{MEMBERS[@]}" "$PRIMARY_USER"; do
  if id "$u" >/dev/null 2>&1; then
    userdel -r "$u" >/dev/null 2>&1 || userdel "$u" >/dev/null 2>&1 || true
  fi
done
for g in "$NEW_GROUP" "$OLD_GROUP"; do
  groupdel "$g" >/dev/null 2>&1 || true
done
groupadd "$OLD_GROUP"
for u in "@{MEMBERS[@]}"; do
  useradd -m -s /bin/bash "$u"
done
useradd -m -s /bin/bash "$PRIMARY_USER"

if getent group "$NEW_GID" >/dev/null 2>&1; then
  warn "GID $NEW_GID is already used by group $(getent group "$NEW_GID" | cut -d: -f1). groupmod -g $NEW_GID will fail until that GID is free."
fi
log "Prepared group $OLD_GROUP (no members) and users: @{MEMBERS[*]} $PRIMARY_USER. ${p.newGroup} does not exist yet."`;
  },
  verify(p) {
    const members = p.members.trim().split(/\s+/);
    return `local OLD_GROUP=${q(p.oldGroup)}
local NEW_GROUP=${q(p.newGroup)}
local NEW_GID=${q(p.newGid)}
local MEMBERS=(${members.map((m) => q(m)).join(" ")})
local PRIMARY_USER=${q(p.primaryUser)}

if getent group "$OLD_GROUP" >/dev/null 2>&1; then _bad "Old group $OLD_GROUP still exists"; else _ok "Old group $OLD_GROUP no longer exists"; fi
if getent group "$NEW_GROUP" >/dev/null 2>&1; then _ok "Group $NEW_GROUP exists"; else _bad "Group $NEW_GROUP does not exist"; fi
if getent group "$NEW_GROUP" >/dev/null 2>&1 && [ "$(getent group "$NEW_GROUP" | cut -d: -f3)" = "$NEW_GID" ]; then _ok "Group $NEW_GROUP has GID $NEW_GID"; else _bad "Group $NEW_GROUP does not have GID $NEW_GID (found $(getent group "$NEW_GROUP" 2>/dev/null | cut -d: -f3))"; fi
if getent group "$NEW_GROUP" >/dev/null 2>&1; then
  local ALL_MEMBERS=1 u
  for u in "@{MEMBERS[@]}"; do is_member "$u" "$NEW_GROUP" || ALL_MEMBERS=0; done
  if [ "$ALL_MEMBERS" -eq 1 ]; then _ok "All members are in $NEW_GROUP: ${members.join(", ")}"; else _bad "Not all required members are listed in $NEW_GROUP (found: $(group_members "$NEW_GROUP"))"; fi
else
  _bad "Cannot check members because group $NEW_GROUP is missing"
fi
if id "$PRIMARY_USER" >/dev/null 2>&1 && [ "$(id -gn "$PRIMARY_USER")" = "$NEW_GROUP" ]; then _ok "$PRIMARY_USER has primary group $NEW_GROUP"; else _bad "$PRIMARY_USER primary group is '$(id -gn "$PRIMARY_USER" 2>/dev/null)', expected $NEW_GROUP"; fi
local ALL_USERS=1 u2
for u2 in "@{MEMBERS[@]}" "$PRIMARY_USER"; do id "$u2" >/dev/null 2>&1 || ALL_USERS=0; done
if [ "$ALL_USERS" -eq 1 ]; then _ok "All lab user accounts exist"; else _bad "One or more lab users were removed; re-run setup_lab.sh"; fi`;
  },
};

// ============================================================================
// CHAPTER 7 — sudoers
// ============================================================================
const ch07Sudo = {
  id: "ch07-sudo",
  day: 2,
  chapters: [7],
  title: "Sudo rights for a user and a group via visudo",
  summary: "Configure /etc/sudoers with visudo so sample and all members of %office can run any command without a password prompt (NOPASSWD: ALL).",
  tags: ["visudo", "/etc/sudoers", "NOPASSWD", "sudo"],
  params: [
    label("sudoUser", "User to grant sudo", "sample", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    label("sudoGroup", "Group to grant sudo (without %)", "office", { validate: (v) => validateGroupName(v) || reservedGroup(v) }),
    B("noPassword", "Require no password (NOPASSWD)", true),
  ],
  randomize(rng) {
    return { sudoUser: randomUser(rng, "sudo"), sudoGroup: randomUser(rng, "team"), noPassword: true };
  },
  prompt(p) {
    const userRule = p.noPassword ? `${p.sudoUser} ALL=(ALL) NOPASSWD: ALL` : `${p.sudoUser} ALL=(ALL) ALL`;
    const groupRule = p.noPassword ? `%${p.sudoGroup} ALL=(ALL) NOPASSWD: ALL` : `%${p.sudoGroup} ALL=(ALL) ALL`;
    const access = p.noPassword ? "without a password prompt" : "after entering their own password";
    return `Configure sudo with visudo on this RHEL 10 VM.

Requirement:
- User ${p.sudoUser} can run any command as any user ${access}.
- Every member of group ${p.sudoGroup} can run any command as any user ${access}.

Steps:
1. Run: visudo
2. Add these two lines (for example below the root rule):
     ${userRule}
     ${groupRule}
3. Save and exit. visudo checks the syntax before saving.
4. Validate from the shell:
     visudo -cf /etc/sudoers
     sudo -l -U ${p.sudoUser}
Notes:
- The % prefix means "group". A rule for %${p.sudoGroup} only applies to users who are members of ${p.sudoGroup}.
- Do not change the existing root rule. The user ${p.sudoUser} and group ${p.sudoGroup} already exist.`;
  },
  setup(p) {
    return `local SUDO_USER=${q(p.sudoUser)}
local SUDO_GROUP=${q(p.sudoGroup)}
local SUDO_FILE="/etc/sudoers"
local BACKUP_DIR="$LAB_STATE_DIR/backups"

if ! getent group "$SUDO_GROUP" >/dev/null 2>&1; then groupadd "$SUDO_GROUP"; fi
if ! id "$SUDO_USER" >/dev/null 2>&1; then useradd -m -s /bin/bash "$SUDO_USER"; fi

mkdir -p "$BACKUP_DIR"
[ -f "$BACKUP_DIR/sudoers.orig" ] || cp -a "$SUDO_FILE" "$BACKUP_DIR/sudoers.orig"

# Remove earlier lab rules for this exact user/group, keeping every other line.
local TMP_SUDO
TMP_SUDO="$(mktemp)"
awk -v u="$SUDO_USER" -v g="%$SUDO_GROUP" '
  /^[[:space:]]*#/ { print; next }
  $1 == u || $1 == g { next }
  { print }
' "$SUDO_FILE" > "$TMP_SUDO"
if visudo -cf "$TMP_SUDO" >/dev/null 2>&1; then
  cat "$TMP_SUDO" > "$SUDO_FILE"
  chmod 440 "$SUDO_FILE"
  log "Removed any earlier lab sudo rules for $SUDO_USER and %$SUDO_GROUP (backup: $BACKUP_DIR/sudoers.orig)."
else
  warn "Could not safely remove earlier lab sudo rules; left $SUDO_FILE unchanged."
fi
rm -f "$TMP_SUDO"`;
  },
  verify(p) {
    const np = Boolean(p.noPassword);
    const u = p.sudoUser;
    const g = p.sudoGroup;
    const mkRule = (principal) =>
      np
        ? `^[[:space:]]*${principal}[[:space:]]+ALL[[:space:]]*=[[:space:]]*\\(ALL(:ALL)?\\)[[:space:]]+NOPASSWD:[[:space:]]*ALL([[:space:]]|$)`
        : `^[[:space:]]*${principal}[[:space:]]+ALL[[:space:]]*=[[:space:]]*\\(ALL(:ALL)?\\)[[:space:]]+ALL[[:space:]]*$`;
    return `if visudo -cf /etc/sudoers >/dev/null 2>&1; then _ok "/etc/sudoers passes visudo syntax check"; else _bad "/etc/sudoers has a syntax error"; fi
if grep -Eq ${q(mkRule(u))} /etc/sudoers; then _ok "User rule found for ${u} (${np ? "NOPASSWD: ALL" : "password required"})"; else _bad "No matching /etc/sudoers rule for user ${u}"; fi
if grep -Eq ${q(mkRule(`%${g}`))} /etc/sudoers; then _ok "Group rule found for %${g} (${np ? "NOPASSWD: ALL" : "password required"})"; else _bad "No matching /etc/sudoers rule for group %${g}"; fi
if grep -Eq '^[[:space:]]*%wheel[[:space:]]+ALL=\\(ALL(:ALL)?\\)[[:space:]]+ALL' /etc/sudoers; then _ok "Default %wheel rule is still intact"; else _manual "Default %wheel rule not found; confirm you did not remove unrelated sudoers lines."; fi`;
  },
};

// ============================================================================
// CHAPTER 8 — /data SGID
// ============================================================================
const ch08Sgid = {
  id: "ch08-data-sgid",
  day: 2,
  chapters: [8],
  title: "SGID on /data for group inheritance",
  summary: "Create /data owned by root:office with chmod 770, then apply SGID (g+s / 2770) so new files inherit group office.",
  tags: ["chmod", "chown", "SGID", "2770"],
  params: [
    label("dir", "Directory", "/data", { wide: true, validate: validateSafePath }),
    label("owner", "Owner", "root", { validate: (v) => validateUsername(v) }),
    label("group", "Group", "office", { validate: (v) => validateGroupName(v) || reservedGroup(v) }),
    label("baseMode", "Base mode before SGID", "770", {
      validate: (v) => (/^[0-7]{3}$/.test(v) && /^[0-7]{2}[0-7]/.test(v) ? "" : "Use three octal digits such as 770."),
    }),
  ],
  randomize(rng) {
    return { dir: `/data_${randDigits(rng, 3)}`, owner: "root", group: randomUser(rng, "office"), baseMode: pick(rng, ["770", "775", "750"]) };
  },
  prompt(p) {
    const mode = `2${p.baseMode}`;
    return `Create and configure the directory ${p.dir}.

1. The directory already exists as an empty root-owned directory. Set its owner to ${p.owner} and its group to ${p.group}:
     chown ${p.owner}:${p.group} ${p.dir}
2. Set the permissions to ${p.baseMode}:
     chmod ${p.baseMode} ${p.dir}
3. Apply the SGID (set-group-ID) special permission so every new file or directory created inside ${p.dir} inherits the group ${p.group}:
     chmod g+s ${p.dir}
   The final numeric mode must be ${mode} ("drwxrws---" when ${p.baseMode} is 770).
4. Test inheritance: create a file inside ${p.dir} and check that its group is ${p.group}, for example:
     touch ${p.dir}/testfile
     ls -ld ${p.dir} ${p.dir}/testfile
     rm ${p.dir}/testfile`;
  },
  setup(p) {
    return `local DATA_DIR=${q(p.dir)}
local OWNER=${q(p.owner)}
local GROUP=${q(p.group)}

if ! getent group "$GROUP" >/dev/null 2>&1; then groupadd "$GROUP"; fi
if ! id "$OWNER" >/dev/null 2>&1; then warn "Owner $OWNER does not exist; create it or change the owner parameter."; fi
rm -rf "$DATA_DIR"
mkdir -p "$DATA_DIR"
chown root:"$GROUP" "$DATA_DIR" 2>/dev/null || chown root:root "$DATA_DIR"
chmod 755 "$DATA_DIR"
log "Created empty baseline directory $DATA_DIR (root:root, mode 755). Group $GROUP is available."`;
  },
  verify(p) {
    const targetMode = `2${p.baseMode}`;
    return `local DATA_DIR=${q(p.dir)}
local OWNER=${q(p.owner)}
local GROUP=${q(p.group)}
local TARGET_MODE=${q(targetMode)}
if [ -d "$DATA_DIR" ]; then _ok "Directory exists: $DATA_DIR"; else _bad "Directory is missing: $DATA_DIR"; fi
if [ -d "$DATA_DIR" ] && [ "$(stat -c '%U' "$DATA_DIR" 2>/dev/null)" = "$OWNER" ]; then _ok "Owner is $OWNER"; else _bad "Owner is '$(stat -c '%U' "$DATA_DIR" 2>/dev/null)', expected $OWNER"; fi
if [ -d "$DATA_DIR" ] && [ "$(stat -c '%G' "$DATA_DIR" 2>/dev/null)" = "$GROUP" ]; then _ok "Group is $GROUP"; else _bad "Group is '$(stat -c '%G' "$DATA_DIR" 2>/dev/null)', expected $GROUP"; fi
if [ -d "$DATA_DIR" ] && [ "$(stat -c '%a' "$DATA_DIR" 2>/dev/null)" = "$TARGET_MODE" ]; then _ok "Mode is $TARGET_MODE (SGID + ${p.baseMode})"; else _bad "Mode is '$(stat -c '%a' "$DATA_DIR" 2>/dev/null)', expected $TARGET_MODE"; fi
if [ -d "$DATA_DIR" ] && [ "$(stat -c '%A' "$DATA_DIR" 2>/dev/null | cut -c1-10)" = "drwxrws---" ] 2>/dev/null; then _ok "Long listing shows the SGID bit (s in group execute position)"; else _manual "Long listing check is skipped when base mode is not 770; the numeric mode is authoritative."; fi`;
  },
};

// ============================================================================
// CHAPTER 8 — sticky bit
// ============================================================================
const ch08Sticky = {
  id: "ch08-sticky",
  day: 2,
  chapters: [8],
  title: "Sticky bit on /shared_dir",
  summary: "Create /shared_dir with the sticky bit (o+t / 1777) so users can create files but cannot delete files owned by others.",
  tags: ["chmod", "sticky bit", "1777", "o+t"],
  params: [
    label("dir", "Directory", "/shared_dir", { wide: true, validate: validateSafePath }),
    label("owner", "Owner", "root", { validate: (v) => validateUsername(v) }),
    label("group", "Group", "root", { validate: (v) => validateGroupName(v) }),
    label("baseMode", "Base mode before sticky bit", "777", {
      validate: (v) => (/^[0-7]{3}$/.test(v) ? "" : "Use three octal digits such as 777."),
    }),
  ],
  randomize(rng) {
    return { dir: `/shared_${randDigits(rng, 3)}`, owner: "root", group: "root", baseMode: "777" };
  },
  prompt(p) {
    const mode = `1${p.baseMode}`;
    return `Create the shared directory ${p.dir} with the sticky bit.

1. The directory already exists as an empty baseline directory. Set its owner to ${p.owner} and group to ${p.group}:
     chown ${p.owner}:${p.group} ${p.dir}
2. Set the permissions to ${p.baseMode}:
     chmod ${p.baseMode} ${p.dir}
3. Add the sticky bit:
     chmod o+t ${p.dir}
   (Equivalent numeric form: chmod ${mode} ${p.dir}.)
4. The final mode must be ${mode}. With ${p.baseMode} = 777, every user can create files, but only a file's owner, the directory owner or root can delete or rename it.
5. Verify with: ls -ld ${p.dir}`;
  },
  setup(p) {
    return `local TARGET_DIR=${q(p.dir)}
rm -rf "$TARGET_DIR"
mkdir -p "$TARGET_DIR"
chown root:root "$TARGET_DIR"
chmod 755 "$TARGET_DIR"
log "Created empty baseline directory $TARGET_DIR (root:root, mode 755)."`;
  },
  verify(p) {
    const targetMode = `1${p.baseMode}`;
    return `local TARGET_DIR=${q(p.dir)}
local OWNER=${q(p.owner)}
local GROUP=${q(p.group)}
local TARGET_MODE=${q(targetMode)}
if [ -d "$TARGET_DIR" ]; then _ok "Directory exists: $TARGET_DIR"; else _bad "Directory is missing: $TARGET_DIR"; fi
if [ -d "$TARGET_DIR" ] && [ "$(stat -c '%U' "$TARGET_DIR" 2>/dev/null)" = "$OWNER" ]; then _ok "Owner is $OWNER"; else _bad "Owner is '$(stat -c '%U' "$TARGET_DIR" 2>/dev/null)', expected $OWNER"; fi
if [ -d "$TARGET_DIR" ] && [ "$(stat -c '%G' "$TARGET_DIR" 2>/dev/null)" = "$GROUP" ]; then _ok "Group is $GROUP"; else _bad "Group is '$(stat -c '%G' "$TARGET_DIR" 2>/dev/null)', expected $GROUP"; fi
if [ -d "$TARGET_DIR" ] && [ "$(stat -c '%a' "$TARGET_DIR" 2>/dev/null)" = "$TARGET_MODE" ]; then _ok "Mode is $TARGET_MODE (sticky + ${p.baseMode})"; else _bad "Mode is '$(stat -c '%a' "$TARGET_DIR" 2>/dev/null)', expected $TARGET_MODE"; fi
if [ -d "$TARGET_DIR" ] && [ "$(stat -c '%A' "$TARGET_DIR" 2>/dev/null | cut -c10)" = "t" ]; then _ok "Long listing shows the sticky bit (t in other execute position)"; else _manual "Other execute bit is not set, so the long listing shows T instead of t; the numeric mode is authoritative."; fi`;
  },
};

// ============================================================================
// CHAPTER 8 — persistent umask
// ============================================================================
const ch08Umask = {
  id: "ch08-umask",
  day: 2,
  chapters: [8],
  title: "Persistent umask 012 for user sample",
  summary: "Add umask 012 to /home/sample/.bash_profile so new directories default to 765 and new files default to 664.",
  tags: ["umask", ".bash_profile", "default permissions"],
  params: [
    label("user", "User", "sample", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    label("home", "Home directory", "/home/sample", { wide: true, validate: (v) => (/^\/home\/[A-Za-z0-9._-]+$/.test(v) ? "" : "Use a single directory under /home (for example /home/sample).") }),
    label("umaskValue", "Persistent umask", "012", {
      validate: (v) => (/^0?[0-7]{3}$/.test(v) ? "" : "Use an octal mask such as 012 or 0022 (leading zero allowed)."),
    }),
  ],
  randomize(rng) {
    const user = randomUser(rng, "sample");
    return { user, home: `/home/${user}`, umaskValue: pick(rng, ["012", "027", "077", "002", "022"]) };
  },
  derived(p) {
    const mask = parseInt(p.umaskValue, 8) & 0o777;
    const dirMode = (0o777 & ~mask).toString(8).padStart(3, "0");
    const fileMode = (0o666 & ~mask).toString(8).padStart(3, "0");
    const digits = mask.toString(8).padStart(3, "0");
    return { mask, dirMode, fileMode, digits };
  },
  prompt(p) {
    const d = this.derived(p);
    return `Configure a persistent default umask of ${p.umaskValue} for user ${p.user}.

1. Add this line to ${p.home}/.bash_profile:
     umask ${p.umaskValue}
2. Do not rely on running "umask ${p.umaskValue}" in your current shell; it must persist for future login shells of ${p.user}.
3. Confirm in a fresh login shell:
     su - ${p.user} -c "umask"
   It must print the mask ${p.umaskValue} (for example 0012 for 012).
4. With umask ${p.umaskValue}, new directories must default to ${d.dirMode} and new regular files to ${d.fileMode}
   (directories start at 777 and files start at 666; mask bits are removed).
   Test by creating one directory and one file as ${p.user}, then check them with ls -ld.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local AUTH_USER=${q(p.user)}
local HOME_DIR=${q(p.home)}
local PROFILE="$HOME_DIR/.bash_profile"

if id "$AUTH_USER" >/dev/null 2>&1; then
  userdel -r "$AUTH_USER" >/dev/null 2>&1 || userdel "$AUTH_USER" >/dev/null 2>&1 || true
fi
rm -rf "$HOME_DIR"
useradd -m -d "$HOME_DIR" "$AUTH_USER"
cp -a "$PROFILE" "$LAB_STATE_DIR/ch08-umask-profile.bak" 2>/dev/null || true
cat > "$PROFILE" <<'EOF'
# ~/.bash_profile (lab baseline)
if [ -f ~/.bashrc ]; then
    . ~/.bashrc
fi
EOF
chown "$AUTH_USER:$AUTH_USER" "$PROFILE"
chmod 644 "$PROFILE"
# Remove umask lines from ~/.bashrc so they cannot override the profile setting.
if [ -f "$HOME_DIR/.bashrc" ]; then
  sed -i '/^[[:space:]]*umask[[:space:]]/d' "$HOME_DIR/.bashrc" 2>/dev/null || true
fi
log "Recreated user $AUTH_USER with a clean $PROFILE (no umask line). Expected: umask ${d.digits} -> dirs ${d.dirMode}, files ${d.fileMode}."`;
  },
  verify(p) {
    const d = this.derived(p);
    const umaskRe = `^[[:space:]]*umask[[:space:]]+0*${d.digits}([[:space:]]|;|$)`;
    return `local AUTH_USER=${q(p.user)}
local HOME_DIR=${q(p.home)}
local PROFILE="$HOME_DIR/.bash_profile"
local MASK_DIGITS=${q(d.digits)}
local DIR_MODE=${q(d.dirMode)}
local FILE_MODE=${q(d.fileMode)}

if id "$AUTH_USER" >/dev/null 2>&1; then _ok "User $AUTH_USER exists"; else _bad "User $AUTH_USER does not exist"; fi
if [ -f "$PROFILE" ] && grep -Eq ${q(umaskRe)} "$PROFILE"; then _ok "$PROFILE contains the active umask ${d.digits} setting"; else _bad "$PROFILE does not contain an active 'umask ${p.umaskValue}' line"; fi
local RAW NORM
RAW="$(su - "$AUTH_USER" -c 'umask' 2>/dev/null | tr -d '\\r' | tail -n 1)"
NORM="$(printf '%03o' "$((8#$RAW))" 2>/dev/null || echo "$RAW")"
if [ "$NORM" = "$MASK_DIGITS" ]; then _ok "Fresh login shell for $AUTH_USER uses umask $MASK_DIGITS"; else _bad "Fresh login shell umask is '$(printf '%s' "$RAW")', expected $MASK_DIGITS"; fi
local MODES D_MODE F_MODE
MODES="$(su - "$AUTH_USER" -c 'rm -rf "$HOME/.rhcsa-umask-check"; mkdir -p "$HOME/.rhcsa-umask-check"; cd "$HOME/.rhcsa-umask-check"; touch f; mkdir d; stat -c "%a" d; stat -c "%a" f; cd "$HOME"; rm -rf "$HOME/.rhcsa-umask-check"' 2>/dev/null | tr -d '\\r' | tail -n 2)"
D_MODE="$(printf '%s\\n' "$MODES" | sed -n '1p')"
F_MODE="$(printf '%s\\n' "$MODES" | sed -n '2p')"
if [ "$D_MODE" = "$DIR_MODE" ]; then _ok "New directory mode is $DIR_MODE as ${p.user}"; else _bad "New directory mode is '$D_MODE', expected $DIR_MODE"; fi
if [ "$F_MODE" = "$FILE_MODE" ]; then _ok "New file mode is $FILE_MODE as ${p.user}"; else _bad "New file mode is '$F_MODE', expected $FILE_MODE"; fi`;
  },
};

// ============================================================================
// CHAPTER 9 — at
// ============================================================================
const ch09At = {
  id: "ch09-at",
  day: 2,
  chapters: [9],
  title: "One-time at job and /etc/at.deny",
  summary: "Schedule an at job for student that creates /home/student/sample, and deny harry the use of at via /etc/at.deny.",
  tags: ["at", "atq", "at.deny", "atd"],
  params: [
    label("jobUser", "User that runs the at job", "student", { validate: (v) => validateUsername(v) }),
    label("targetDir", "Directory the at job creates", "/home/student/sample", { wide: true, validate: validateSafePath }),
    S("schedule", "When the at job runs", "now + 2 minutes", ["now + 2 minutes", "now + 3 minutes", "now + 5 minutes"]),
    label("deniedUser", "User denied by /etc/at.deny", "harry", { validate: (v) => validateUsername(v) || reservedUser(v) }),
  ],
  randomize(rng) {
    return {
      jobUser: "student",
      targetDir: `/home/student/sample_${randToken(rng, 3)}${randDigits(rng, 2)}`,
      schedule: pick(rng, ["now + 2 minutes", "now + 3 minutes", "now + 5 minutes"]),
      deniedUser: randomUser(rng, "harry"),
    };
  },
  prompt(p) {
    return `Part A — schedule a one-time at job (run as the job user)
1. The user ${p.jobUser} already exists. Schedule an at job as ${p.jobUser} that runs ${p.schedule} and creates the directory ${p.targetDir}:
     su - ${p.jobUser}
     at ${p.schedule}
     at> mkdir -p ${p.targetDir}
     at> <press Ctrl+D>
   (Alternatively, as root: echo "mkdir -p ${p.targetDir}" | at ${p.schedule} -u ${p.jobUser})
2. Confirm the job is queued with: atq
   The directory may not exist until the job's scheduled time arrives.

Part B — deny ${p.deniedUser} the use of at
3. Add the user name ${p.deniedUser} on a line by itself to /etc/at.deny:
     echo "${p.deniedUser}" >> /etc/at.deny
4. Test the restriction as ${p.deniedUser}:
     su - ${p.deniedUser} -c "at now + 2 minutes"
   It must be refused with "You do not have permission to use at."

Important: /etc/at.allow is absent in this lab. If it existed, it would override at.deny. Do not create it.`;
  },
  setup(p) {
    return `local JOB_USER=${q(p.jobUser)}
local TARGET_DIR=${q(p.targetDir)}
local DENIED_USER=${q(p.deniedUser)}

ensure_user "$JOB_USER" /bin/bash
ensure_user "$DENIED_USER" /bin/bash
ensure_pkg at at
ensure_pkg atq at
systemctl enable --now atd >/dev/null 2>&1 || warn "Could not start atd. Install the at package, then run: systemctl enable --now atd"

# Cancel earlier lab at jobs that mention this target directory.
local j
for j in $(atq 2>/dev/null | awk '{print $1}'); do
  if at -c "$j" 2>/dev/null | grep -qF -- "$TARGET_DIR"; then atrm "$j" >/dev/null 2>&1 || true; fi
done
rm -rf "$TARGET_DIR"
touch /etc/at.deny
chmod 644 /etc/at.deny
remove_line /etc/at.deny "$DENIED_USER"

# at.allow overrides at.deny; move it aside (backup kept) so at.deny controls access.
if [ -f /etc/at.allow ]; then
  mkdir -p "$LAB_STATE_DIR/backups"
  cp -a /etc/at.allow "$LAB_STATE_DIR/backups/at.allow" 2>/dev/null || true
  rm -f /etc/at.allow
  warn "Moved /etc/at.allow aside (backup: $LAB_STATE_DIR/backups/at.allow) so /etc/at.deny controls access."
fi
log "Prepared at lab: $TARGET_DIR removed, $DENIED_USER not listed in /etc/at.deny, atd started."`;
  },
  verify(p) {
    return `local JOB_USER=${q(p.jobUser)}
local TARGET_DIR=${q(p.targetDir)}
local DENIED_USER=${q(p.deniedUser)}

if systemctl is-active --quiet atd 2>/dev/null; then _ok "atd service is active"; else _bad "atd service is not active"; fi
if [ ! -e /etc/at.allow ]; then _ok "/etc/at.allow is absent (at.deny is authoritative)"; else _bad "/etc/at.allow exists and overrides /etc/at.deny; remove it or use at.allow consistently"; fi
if [ -f /etc/at.deny ] && grep -qxF -- "$DENIED_USER" /etc/at.deny; then _ok "/etc/at.deny lists $DENIED_USER on its own line"; else _bad "/etc/at.deny does not list $DENIED_USER on its own line"; fi
if runuser -u "$DENIED_USER" -- sh -c 'echo true | at now + 1 minute' >/dev/null 2>&1; then
  _bad "$DENIED_USER can still submit an at job; at.deny is not effective"
else
  _ok "$DENIED_USER is refused by at"
fi
local PENDING=0 j
for j in $(atq 2>/dev/null | awk '{print $1}'); do
  if at -c "$j" 2>/dev/null | grep -qF -- "$TARGET_DIR" && at -c "$j" 2>/dev/null | grep -qF "mkdir"; then PENDING=1; break; fi
done
if [ -d "$TARGET_DIR" ] && [ "$(stat -c '%U' "$TARGET_DIR" 2>/dev/null)" = "$JOB_USER" ]; then
  _ok "At job already ran: $TARGET_DIR exists and is owned by $JOB_USER"
elif [ "$PENDING" -eq 1 ]; then
  _ok "A pending at job creates $TARGET_DIR"
else
  _bad "No pending at job creates $TARGET_DIR, and the directory does not exist (or is owned by the wrong user)"
fi`;
  },
};

// ============================================================================
// CHAPTER 9 — cron
// ============================================================================
const ch09Cron = {
  id: "ch09-cron",
  day: 2,
  chapters: [9],
  title: "Cron job for harry and /etc/cron.allow",
  summary: "Add an every-3-minute cron job to harry's crontab that appends a message to /home/harry/output, and allow only student to use crontab.",
  tags: ["crontab -eu", "cron.allow", "crond", "cron job"],
  params: [
    label("cronUser", "User whose crontab is edited", "harry", { validate: (v) => validateUsername(v) || reservedUser(v) }),
    label("outputFile", "File the cron job appends to", "/home/harry/output", { wide: true, validate: validateSafePath }),
    label("message", "Message appended every run", "I am created by cron job", { wide: true, validate: (v) => (/^[A-Za-z0-9 ,._:@#!+\/=-]{1,160}$/.test(v) && v.trim() ? "" : "Use 1–160 characters: letters, digits, spaces and , . _ : @ # ! + / = - (no quotes).") }),
    S("schedule", "Cron schedule (five fields)", "*/3 * * * *", ["*/2 * * * *", "*/3 * * * *", "*/5 * * * *"]),
    label("allowedUser", "Only user allowed in /etc/cron.allow", "student", { validate: (v) => validateUsername(v) || (v === "root" ? "List a regular user; root can always use crontab." : "") }),
  ],
  randomize(rng) {
    const user = randomUser(rng, "harry");
    return {
      cronUser: user,
      outputFile: `/home/${user}/output`,
      message: `I am created by cron job ${randDigits(rng, 2)}`,
      schedule: pick(rng, ["*/2 * * * *", "*/3 * * * *", "*/5 * * * *"]),
      allowedUser: "student",
    };
  },
  derived(p) {
    return { cronLine: `${p.schedule} echo "${p.message}" >> ${p.outputFile}` };
  },
  prompt(p) {
    const d = this.derived(p);
    const minute = p.schedule.split(/\s+/)[0];
    return `Configure a cron job and restrict cron access as root.

1. Edit the crontab of user ${p.cronUser} (do not use your own crontab):
     crontab -eu ${p.cronUser}
   Add exactly this line:
     ${d.cronLine}
   Save and exit. List it back with:
     crontab -lu ${p.cronUser}

2. Make sure the cron daemon is running and enabled:
     systemctl enable --now crond

3. Restrict crontab use to user ${p.allowedUser} only by editing /etc/cron.allow so its only entry is:
     ${p.allowedUser}
   When /etc/cron.allow exists, users not listed there (except root) cannot use crontab; /etc/cron.deny is then ignored. Root can still edit another user's crontab with crontab -eu.

4. After the job has run at least once (schedule "${minute}" means every ${minute.replace("*/", "")} minutes), check the output:
     tail -n 3 ${p.outputFile}

Users ${p.cronUser} and ${p.allowedUser} already exist. Do not add extra users to /etc/cron.allow.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local CRON_USER=${q(p.cronUser)}
local OUTPUT_FILE=${q(p.outputFile)}
local MESSAGE=${q(p.message)}
local ALLOWED_USER=${q(p.allowedUser)}
local CRON_LINE=${q(d.cronLine)}

ensure_user "$CRON_USER" /bin/bash
ensure_user "$ALLOWED_USER" /bin/bash
ensure_pkg crond cronie
ensure_pkg crontab cronie
systemctl enable --now crond >/dev/null 2>&1 || warn "Could not start crond. Install cronie and run: systemctl enable --now crond"

# Remove this user's previous crontab and output file for a clean start.
crontab -r -u "$CRON_USER" >/dev/null 2>&1 || true
rm -f "$OUTPUT_FILE"
mkdir -p "$(dirname "$OUTPUT_FILE")"
local HOME_DIR
HOME_DIR="$(getent passwd "$CRON_USER" | cut -d: -f6)"
if [ "$(dirname "$OUTPUT_FILE")" = "$HOME_DIR" ]; then chown "$CRON_USER:$CRON_USER" "$HOME_DIR"; fi

# Start with an empty cron.allow (backup the original once) so the student must add ALLOWED_USER.
mkdir -p "$LAB_STATE_DIR/backups" /etc
if [ -f /etc/cron.allow ] && [ ! -f "$LAB_STATE_DIR/backups/cron.allow.orig" ]; then
  cp -a /etc/cron.allow "$LAB_STATE_DIR/backups/cron.allow.orig" 2>/dev/null || true
fi
: > /etc/cron.allow
chmod 644 /etc/cron.allow
log "Prepared cron lab: cleared crontab and output for $CRON_USER, emptied /etc/cron.allow."
log "Student line for reference (do not add automatically): $MESSAGE"`;
  },
  verify(p) {
    const d = this.derived(p);
    const cronRegex = `^[[:space:]]*${escRe(p.schedule)}[[:space:]]+echo[[:space:]]+["']?${escRe(p.message)}["']?[[:space:]]*>>[[:space:]]*${escRe(p.outputFile)}[[:space:]]*$`;
    return `local CRON_USER=${q(p.cronUser)}
local OUTPUT_FILE=${q(p.outputFile)}
local ALLOWED_USER=${q(p.allowedUser)}
local CRON_LINE=${q(d.cronLine)}
local CRON_REGEX=${q(cronRegex)}

if systemctl is-active --quiet crond 2>/dev/null; then _ok "crond service is active"; else _bad "crond service is not active"; fi
if id "$CRON_USER" >/dev/null 2>&1; then _ok "Cron user $CRON_USER exists"; else _bad "Cron user $CRON_USER does not exist"; fi
if crontab -lu "$CRON_USER" >/dev/null 2>&1; then _ok "User $CRON_USER has a crontab"; else _bad "User $CRON_USER has no crontab"; fi
if crontab -lu "$CRON_USER" 2>/dev/null | grep -Eq "$CRON_REGEX"; then _ok "Crontab contains the scheduled append command"; else _bad "Crontab does not contain the expected line: $CRON_LINE"; fi
if [ -f /etc/cron.allow ]; then
  local ALLOW_LIST
  ALLOW_LIST="$(grep -vE '^[[:space:]]*(#|$)' /etc/cron.allow 2>/dev/null | tr -d '\\r' | awk '{$1=$1; print}' | sort -u | tr '\\n' ' ' | sed 's/[[:space:]]*$//')"
  if [ "$ALLOW_LIST" = "$ALLOWED_USER" ]; then _ok "/etc/cron.allow allows exactly: $ALLOWED_USER"; else _bad "/etc/cron.allow should contain only '$ALLOWED_USER' (found: '@{ALLOW_LIST:-empty}')"; fi
else
  _bad "/etc/cron.allow is missing"
fi
if [ -f "$OUTPUT_FILE" ] && grep -qF -- ${q(p.message)} "$OUTPUT_FILE" 2>/dev/null; then _ok "Cron job has already appended the message to $OUTPUT_FILE"; else _manual "No output yet in $OUTPUT_FILE. Wait for the next '${p.schedule.split(/\s+/)[0]}' run and check: tail -n 3 $OUTPUT_FILE"; fi`;
  },
};

export const taskBankPart1 = [ch01, ch02, ch03, ch04, ch0506, ch07Users, ch07Chage, ch07LoginFiles, ch07Groups, ch07Sudo, ch08Sgid, ch08Sticky, ch08Umask, ch09At, ch09Cron];
