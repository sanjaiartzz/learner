import {
  q,
  validateSafePath,
  validateUsername,
  validateUnitBase,
  validateAbsoluteFile,
  validateFileName,
  rngInt,
  pick,
  randDigits,
  randToken,
  randomUser,
} from "../lib/taskUtils.js";

const T = (key, label, def, extra = {}) => ({ key, label, type: "text", default: def, ...extra });
const N = (key, label, def, extra = {}) => ({ key, label, type: "number", default: def, ...extra });
const S = (key, label, def, options, extra = {}) => ({ key, label, type: "select", default: def, options, ...extra });
const B = (key, label, def, extra = {}) => ({ key, label, type: "checkbox", default: def, ...extra });

const escRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function sizeToMiB(value) {
  const m = /^(\d+)([MG])$/.exec(String(value));
  if (!m) return 0;
  return m[2] === "G" ? Number(m[1]) * 1024 : Number(m[1]);
}

function partitionOf(device) {
  return /[0-9]$/.test(device) ? `${device}p1` : `${device}1`;
}

// ============================================================================
// CHAPTER 10 — lookup.service, lookup.timer and the find script
// ============================================================================
const ch10 = {
  id: "ch10-lookup-timer",
  day: 2,
  chapters: [10],
  title: "lookup.service and lookup.timer run a find script every minute",
  summary:
    "Create an executable script that appends find <dir>/ -type f -exec ls -lh {} \\; >> <output> and run it with a Type=oneshot service triggered by an OnCalendar timer every minute.",
  tags: ["systemd", "service", "timer", "OnCalendar", "find"],
  params: [
    T("unitBase", "Unit base name", "lookup", { validate: validateUnitBase }),
    T("scriptPath", "Helper script path", "/usr/local/bin/lookup.sh", { wide: true, validate: validateAbsoluteFile }),
    T("dataDir", "Directory to scan", "/var/lab-data", { wide: true, validate: validateSafePath }),
    T("outputFile", "Output file (append)", "/root/lookup-output.txt", { wide: true, validate: validateAbsoluteFile }),
  ],
  randomize(rng) {
    const base = pick(rng, ["lookup", "report", "scan", "audit"]);
    const token = randToken(rng, 3);
    return {
      unitBase: base,
      scriptPath: `/usr/local/bin/${base}.sh`,
      dataDir: `/var/lab-${token}`,
      outputFile: `/root/${base}-${randDigits(rng, 3)}.txt`,
    };
  },
  derived(p) {
    const base = p.unitBase;
    return {
      serviceName: `${base}.service`,
      timerName: `${base}.timer`,
      serviceFile: `/etc/systemd/system/${base}.service`,
      timerFile: `/etc/systemd/system/${base}.timer`,
      findCommand: `find ${p.dataDir}/ -type f -exec ls -lh {} \\; >> ${p.outputFile}`,
    };
  },
  prompt(p) {
    const d = this.derived(p);
    return `Create an executable script, a oneshot systemd service and a timer that runs the script every minute.

1. Create the script ${p.scriptPath} as root with this exact content and make it executable (chmod +x ${p.scriptPath}):
     #!/bin/bash
     ${d.findCommand}
2. Create the service unit ${d.serviceFile}:
     [Unit]
     Description=File lookup oneshot
     [Service]
     Type=oneshot
     ExecStart=${p.scriptPath}
3. Create the timer unit ${d.timerFile}:
     [Unit]
     Description=Run the file lookup every minute
     [Timer]
     OnCalendar=*-*-* *:*:00
     Persistent=true
     Unit=${d.serviceName}
     [Install]
     WantedBy=timers.target
4. Reload systemd and enable + start the timer:
     systemctl daemon-reload
     systemctl enable --now ${d.timerName}
5. Confirm the timer:
     systemctl list-timers ${d.timerName}
     systemctl is-enabled ${d.timerName}
     systemctl is-active ${d.timerName}
6. Trigger the service once and check the result:
     systemctl start ${d.serviceName}
     cat ${p.outputFile}
The file must list the files under ${p.dataDir}/ with their sizes and dates.
The directory already exists and contains alpha.txt, beta.log and nested/gamma.md.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local SERVICE_NAME=${q(d.serviceName)}
local TIMER_NAME=${q(d.timerName)}
local SERVICE_FILE=${q(d.serviceFile)}
local TIMER_FILE=${q(d.timerFile)}
local SCRIPT_PATH=${q(p.scriptPath)}
local DATA_DIR=${q(p.dataDir)}
local OUTPUT_FILE=${q(p.outputFile)}

systemctl disable --now "$TIMER_NAME" >/dev/null 2>&1 || true
systemctl stop "$TIMER_NAME" "$SERVICE_NAME" >/dev/null 2>&1 || true
rm -f "$SERVICE_FILE" "$TIMER_FILE" "$SCRIPT_PATH" "$OUTPUT_FILE"
systemctl daemon-reload >/dev/null 2>&1 || true
systemctl reset-failed >/dev/null 2>&1 || true
rm -rf "$DATA_DIR"
mkdir -p "$DATA_DIR/nested" "$(dirname "$SCRIPT_PATH")"
printf 'alpha content\\n' > "$DATA_DIR/alpha.txt"
printf 'beta content\\n' > "$DATA_DIR/beta.log"
printf 'gamma content\\n' > "$DATA_DIR/nested/gamma.md"
log "Removed old $SERVICE_NAME/$TIMER_NAME units, script and output file. Seeded $DATA_DIR with alpha.txt, beta.log and nested/gamma.md."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local SERVICE_NAME=${q(d.serviceName)}
local TIMER_NAME=${q(d.timerName)}
local SERVICE_FILE=${q(d.serviceFile)}
local TIMER_FILE=${q(d.timerFile)}
local SCRIPT_PATH=${q(p.scriptPath)}
local DATA_DIR=${q(p.dataDir)}
local OUTPUT_FILE=${q(p.outputFile)}

if [ -f "$SCRIPT_PATH" ]; then _ok "Script exists: $SCRIPT_PATH"; else _bad "Script not found: $SCRIPT_PATH"; fi
if [ -f "$SCRIPT_PATH" ] && [ -x "$SCRIPT_PATH" ]; then _ok "Script is executable"; else _bad "Script is missing or not executable (chmod +x $SCRIPT_PATH)"; fi
if [ -f "$SCRIPT_PATH" ] && grep -qF -- "find $DATA_DIR/" "$SCRIPT_PATH" && grep -qF -- "-exec ls -lh" "$SCRIPT_PATH" && grep -qF -- ">> $OUTPUT_FILE" "$SCRIPT_PATH"; then
  _ok "Script appends find $DATA_DIR/ -type f -exec ls -lh {} \\\\; to $OUTPUT_FILE"
else
  _bad "Script content is not the required find ... -exec ls -lh ... >> $OUTPUT_FILE command"
fi
if [ -f "$SERVICE_FILE" ]; then _ok "Service unit exists: $SERVICE_FILE"; else _bad "Service unit not found: $SERVICE_FILE"; fi
if [ -f "$SERVICE_FILE" ] && grep -Eq '^[[:space:]]*Type[[:space:]]*=[[:space:]]*oneshot([[:space:]]|$)' "$SERVICE_FILE"; then _ok "Service has Type=oneshot"; else _bad "Service unit must contain Type=oneshot"; fi
local EXEC_START
EXEC_START="$(awk -F= '/^[[:space:]]*ExecStart[[:space:]]*=/{ v=$2; gsub(/^[[:space:]]+|[[:space:]]+$/, "", v); print v; exit }' "$SERVICE_FILE" 2>/dev/null)"
if [ "$EXEC_START" = "$SCRIPT_PATH" ]; then _ok "ExecStart runs $SCRIPT_PATH"; else _bad "Service ExecStart is '$EXEC_START', expected $SCRIPT_PATH"; fi
if [ -f "$TIMER_FILE" ]; then _ok "Timer unit exists: $TIMER_FILE"; else _bad "Timer unit not found: $TIMER_FILE"; fi
if [ -f "$TIMER_FILE" ] && grep -Eq '^[[:space:]]*OnCalendar[[:space:]]*=.*(\\*:\\*:00|minutely)' "$TIMER_FILE"; then _ok "Timer schedule runs every minute"; else _bad "Timer must contain OnCalendar=*-*-* *:*:00"; fi
if systemctl is-enabled --quiet "$TIMER_NAME" 2>/dev/null; then _ok "Timer is enabled: $TIMER_NAME"; else _bad "Timer is not enabled (systemctl enable --now $TIMER_NAME)"; fi
if systemctl is-active --quiet "$TIMER_NAME" 2>/dev/null; then _ok "Timer is active: $TIMER_NAME"; else _bad "Timer is not active"; fi
systemctl start "$SERVICE_NAME" >/dev/null 2>&1 || true
sleep 1
if [ -s "$OUTPUT_FILE" ]; then _ok "Output file exists and is not empty: $OUTPUT_FILE"; else _bad "Output file is missing or empty after triggering $SERVICE_NAME"; fi
if [ -s "$OUTPUT_FILE" ] && grep -qF "alpha.txt" "$OUTPUT_FILE" && grep -qF "beta.log" "$OUTPUT_FILE" && grep -qF "gamma.md" "$OUTPUT_FILE"; then
  _ok "Output lists all seeded files (alpha.txt, beta.log, nested/gamma.md)"
else
  _bad "Output does not list all seeded files; run systemctl start $SERVICE_NAME and check $OUTPUT_FILE"
fi`;
  },
};

// ============================================================================
// CHAPTER 11 — Local repository and dnf install
// ============================================================================
const ch11 = {
  id: "ch11-local-repo",
  day: 3,
  chapters: [11],
  title: "Local YUM repository with two sections and dnf install",
  summary:
    "Write /etc/yum.repos.d/local.repo with appstore (AppStream) and playstore (BaseOS) file:// repositories, clean the cache, list the repos and install httpd.",
  tags: ["dnf", "repo", "yum.repos.d", "BaseOS", "AppStream"],
  params: [
    T("repoFile", "Repository file", "/etc/yum.repos.d/local.repo", { wide: true, validate: validateAbsoluteFile }),
    T("appRepoId", "AppStream repo ID", "appstore", { validate: (v) => (/^[A-Za-z0-9._-]{1,40}$/.test(v) ? "" : "Use letters, digits, dot, underscore or hyphen.") }),
    T("baseRepoId", "BaseOS repo ID", "playstore", { validate: (v) => (/^[A-Za-z0-9._-]{1,40}$/.test(v) ? "" : "Use letters, digits, dot, underscore or hyphen.") }),
    T("appDir", "AppStream directory", "/mnt/AppStream", { wide: true, validate: validateSafePath }),
    T("baseDir", "BaseOS directory", "/mnt/BaseOS", { wide: true, validate: validateSafePath }),
    T("installPkg", "Package to install", "httpd", { validate: (v) => (/^[A-Za-z0-9._+-]{1,60}$/.test(v) ? "" : "Use a package name such as httpd.") }),
  ],
  randomize(rng) {
    const n = randDigits(rng, 2);
    return {
      repoFile: "/etc/yum.repos.d/local.repo",
      appRepoId: `app${n}`,
      baseRepoId: `base${n}`,
      appDir: `/mnt/AppStream-${n}`,
      baseDir: `/mnt/BaseOS-${n}`,
      installPkg: "httpd",
    };
  },
  prompt(p) {
    return `Configure a local dnf repository and install a package from it.

1. Create ${p.repoFile} with exactly these two sections (the lab media is mounted at ${p.appDir} and ${p.baseDir}):
     [${p.appRepoId}]
     name=AppStream Local
     baseurl=file://${p.appDir}
     enabled=1
     gpgcheck=0

     [${p.baseRepoId}]
     name=BaseOS Local
     baseurl=file://${p.baseDir}
     enabled=1
     gpgcheck=0
2. Clean the dnf cache and confirm both repository IDs are listed:
     dnf clean all
     dnf repolist --all
3. Install ${p.installPkg} from the repositories and confirm it is installed:
     dnf install -y ${p.installPkg}
     rpm -q ${p.installPkg}

Notes
- file:// URLs use three slashes in total (baseurl=file://${p.appDir}).
- gpgcheck=0 is required because the local media is not signed with a key in this lab.
- If ${p.appDir} or ${p.baseDir} does not exist on this VM, mount the RHEL 10 installation ISO there first.`;
  },
  setup(p) {
    return `local REPO_FILE=${q(p.repoFile)}
local APP_DIR=${q(p.appDir)}
local BASE_DIR=${q(p.baseDir)}
rm -f "$REPO_FILE"
if have dnf; then dnf clean all >/dev/null 2>&1 || true; fi
if [ ! -d "$APP_DIR" ] || [ ! -d "$BASE_DIR" ]; then
  warn "Media directories are missing: $APP_DIR and/or $BASE_DIR. Mount the RHEL 10 ISO there before the lab, or dnf operations in this task will fail."
fi
log "Removed any old $REPO_FILE and cleaned the dnf cache. The student must write the two repository sections and install the package."`;
  },
  verify(p) {
    const repoFile = q(p.repoFile);
    return `local REPO_FILE=${repoFile}
local APP_ID=${q(p.appRepoId)}
local BASE_ID=${q(p.baseRepoId)}
local APP_URL=${q(`file://${p.appDir}`)}
local BASE_URL=${q(`file://${p.baseDir}`)}
local PKG=${q(p.installPkg)}

if [ -f "$REPO_FILE" ]; then _ok "Repository file exists: $REPO_FILE"; else _bad "Repository file not found: $REPO_FILE"; fi
if [ -f "$REPO_FILE" ]; then
  local VAL
  VAL="$(ini_get "$REPO_FILE" "$APP_ID" baseurl)"
  if [ "\${VAL%/}" = "\${APP_URL%/}" ]; then _ok "[$APP_ID] baseurl = $APP_URL"; else _bad "[$APP_ID] baseurl is '$VAL', expected $APP_URL"; fi
  VAL="$(ini_get "$REPO_FILE" "$APP_ID" gpgcheck)"
  if [ "$VAL" = "0" ]; then _ok "[$APP_ID] gpgcheck=0"; else _bad "[$APP_ID] gpgcheck is '$VAL', expected 0"; fi
  VAL="$(ini_get "$REPO_FILE" "$APP_ID" enabled)"
  if [ "$VAL" = "1" ]; then _ok "[$APP_ID] enabled=1"; else _bad "[$APP_ID] enabled is '$VAL', expected 1"; fi
  VAL="$(ini_get "$REPO_FILE" "$BASE_ID" baseurl)"
  if [ "\${VAL%/}" = "\${BASE_URL%/}" ]; then _ok "[$BASE_ID] baseurl = $BASE_URL"; else _bad "[$BASE_ID] baseurl is '$VAL', expected $BASE_URL"; fi
  VAL="$(ini_get "$REPO_FILE" "$BASE_ID" gpgcheck)"
  if [ "$VAL" = "0" ]; then _ok "[$BASE_ID] gpgcheck=0"; else _bad "[$BASE_ID] gpgcheck is '$VAL', expected 0"; fi
  VAL="$(ini_get "$REPO_FILE" "$BASE_ID" enabled)"
  if [ "$VAL" = "1" ]; then _ok "[$BASE_ID] enabled=1"; else _bad "[$BASE_ID] enabled is '$VAL', expected 1"; fi
else
  _bad "Cannot check repository sections without $REPO_FILE"
fi
if have dnf; then
  if dnf repolist --all 2>/dev/null | grep -Eq "^${escRe(p.appRepoId)}[[:space:]]" && dnf repolist --all 2>/dev/null | grep -Eq "^${escRe(p.baseRepoId)}[[:space:]]"; then
    _ok "dnf lists both repositories ($APP_ID and $BASE_ID)"
  else
    _bad "dnf repolist --all does not list both repository IDs (check the file syntax with: dnf repolist --all)"
  fi
else
  _bad "dnf is not available on this VM"
fi
if rpm -q "$PKG" >/dev/null 2>&1; then _ok "Package $PKG is installed"; else _bad "Package $PKG is not installed (dnf install -y $PKG)"; fi
_manual "If installing $PKG failed, confirm the media directories in the repo file are mounted and contain repodata/."`;
  },
};

// ============================================================================
// CHAPTER 12 — Flatpak remotes and an app that is removed again
// ============================================================================
const ch12 = {
  id: "ch12-flatpak",
  day: 3,
  chapters: [12],
  title: "Flatpak system and per-user remotes, install and remove an app",
  summary:
    "Add the flathub remote for all users, add a remote for user harry only, install an app as harry, then uninstall it and confirm the final state.",
  tags: ["flatpak", "remote-add", "remote-list", "--user", "uninstall"],
  params: [
    T("user", "User with the per-user remote", "harry", { validate: validateUsername }),
    T("systemRemote", "System remote name", "flathub", { validate: (v) => (/^[A-Za-z0-9._-]{1,40}$/.test(v) ? "" : "Use letters, digits, dot, underscore or hyphen.") }),
    T("systemUrl", "System remote URL", "https://dl.flathub.org/repo/", { wide: true, validate: (v) => (/^https:\/\/[^\s]{1,180}$/.test(v) ? "" : "Use an https:// URL.") }),
    T("userRemote", "Per-user remote name", "repo", { validate: (v) => (/^[A-Za-z0-9._-]{1,40}$/.test(v) ? "" : "Use letters, digits, dot, underscore or hyphen.") }),
    T("userUrl", "Per-user remote URL", "https://dl.flathub.org/repo/", { wide: true, validate: (v) => (/^https:\/\/[^\s]{1,180}$/.test(v) ? "" : "Use an https:// URL.") }),
    T("app", "Flatpak application ID", "org.gnome.Calculator", { validate: (v) => (/^[A-Za-z0-9._-]{3,80}$/.test(v) ? "" : "Use a Flatpak application ID such as org.gnome.Calculator.") }),
  ],
  randomize(rng) {
    return {
      user: randomUser(rng, "flat"),
      systemRemote: "flathub",
      systemUrl: "https://dl.flathub.org/repo/",
      userRemote: "repo",
      userUrl: "https://dl.flathub.org/repo/",
      app: pick(rng, ["org.gnome.Calculator", "org.gnome.TextEditor", "org.gnome.Weather"]),
    };
  },
  prompt(p) {
    return `Configure Flatpak remotes and prove you can install and remove an application.

1. Make sure Flatpak is installed:
     dnf install -y flatpak
2. Add the ${p.systemRemote} remote for ALL users (system installation):
     flatpak remote-add --if-not-exists ${p.systemRemote} ${p.systemUrl}
3. Add the ${p.userRemote} remote for user ${p.user} ONLY (per-user installation). Run this command as ${p.user}:
     su - ${p.user} -c "flatpak remote-add --user --if-not-exists ${p.userRemote} ${p.userUrl}"
4. Install ${p.app} from the ${p.systemRemote} remote as user ${p.user}, then confirm it is listed:
     su - ${p.user} -c "flatpak install --user -y ${p.systemRemote} ${p.app}"
     su - ${p.user} -c "flatpak list --user"
   (If the app is not available in ${p.systemRemote}, use ${p.userRemote} instead.)
5. Remove the application again, as ${p.user}:
     su - ${p.user} -c "flatpak uninstall --user -y ${p.app}"
6. Confirm the final state:
     flatpak remotes --system
     su - ${p.user} -c "flatpak remote-list --user"
     su - ${p.user} -c "flatpak list --user"
   Final state: the system remote ${p.systemRemote} and the per-user remote ${p.userRemote} exist, and ${p.app} is NOT installed.

Notes
- This task needs network access to the remote URL.
- flatpak --user commands need a home directory for ${p.user}; setup creates the account if needed.`;
  },
  setup(p) {
    return `local USER_NAME=${q(p.user)}
local SYS_REMOTE=${q(p.systemRemote)}
local USER_REMOTE=${q(p.userRemote)}
local APP_ID=${q(p.app)}

ensure_user "$USER_NAME" /bin/bash
if have flatpak; then
  flatpak uninstall --system -y "$APP_ID" >/dev/null 2>&1 || true
  flatpak remote-delete --system --force "$SYS_REMOTE" >/dev/null 2>&1 || true
  runuser -u "$USER_NAME" -- flatpak uninstall --user -y "$APP_ID" >/dev/null 2>&1 || true
  runuser -u "$USER_NAME" -- flatpak remote-delete --user --force "$USER_REMOTE" >/dev/null 2>&1 || true
else
  ensure_pkg flatpak flatpak
fi
log "Prepared Flatpak lab for user $USER_NAME: removed the system remote $SYS_REMOTE, the per-user remote $USER_REMOTE and any installation of $APP_ID."`;
  },
  verify(p) {
    return `local USER_NAME=${q(p.user)}
local SYS_REMOTE=${q(p.systemRemote)}
local SYS_URL=${q(p.systemUrl)}
local USER_REMOTE=${q(p.userRemote)}
local USER_URL=${q(p.userUrl)}
local APP_ID=${q(p.app)}

if have flatpak; then _ok "flatpak command is available"; else _bad "flatpak is not installed"; fi
if id "$USER_NAME" >/dev/null 2>&1; then _ok "User $USER_NAME exists"; else _bad "User $USER_NAME does not exist"; fi
if [ -f /var/lib/flatpak/repo/config ] && grep -qF -- "[remote \\"$SYS_REMOTE\\"]" /var/lib/flatpak/repo/config; then _ok "System remote $SYS_REMOTE is configured"; else _bad "System remote $SYS_REMOTE is not configured (flatpak remote-add --if-not-exists $SYS_REMOTE $SYS_URL)"; fi
if [ -f /var/lib/flatpak/repo/config ]; then
  local VAL
  VAL="$(ini_get /var/lib/flatpak/repo/config "remote \\"$SYS_REMOTE\\"" url)"
  if [ "\${VAL%/}" = "\${SYS_URL%/}" ]; then _ok "System remote URL is $SYS_URL"; else _bad "System remote URL is '$VAL', expected $SYS_URL"; fi
fi
local USER_HOME
USER_HOME="$(getent passwd "$USER_NAME" | cut -d: -f6)"
local USER_CFG="$USER_HOME/.local/share/flatpak/repo/config"
if [ -f "$USER_CFG" ] && grep -qF -- "[remote \\"$USER_REMOTE\\"]" "$USER_CFG"; then _ok "Per-user remote $USER_REMOTE is configured for $USER_NAME"; else _bad "Per-user remote $USER_REMOTE is missing for $USER_NAME (expected in $USER_CFG)"; fi
if [ -f "$USER_CFG" ]; then
  local UVAL
  UVAL="$(ini_get "$USER_CFG" "remote \\"$USER_REMOTE\\"" url)"
  if [ "\${UVAL%/}" = "\${USER_URL%/}" ]; then _ok "Per-user remote URL is $USER_URL"; else _bad "Per-user remote URL is '$UVAL', expected $USER_URL"; fi
fi
if have flatpak; then
  local USER_APPS SYS_APPS
  USER_APPS="$(runuser -u "$USER_NAME" -- flatpak list --app --user --columns=application 2>/dev/null || true)"
  SYS_APPS="$(flatpak list --app --system --columns=application 2>/dev/null || true)"
  if printf '%s\\n' "$USER_APPS" | grep -qxF -- "$APP_ID"; then _bad "$APP_ID is still installed for user $USER_NAME; uninstall it"; else _ok "$APP_ID is not installed for user $USER_NAME (final state)"; fi
  if printf '%s\\n' "$SYS_APPS" | grep -qxF -- "$APP_ID"; then _bad "$APP_ID is still installed system-wide; uninstall it"; else _ok "$APP_ID is not installed system-wide (final state)"; fi
fi`;
  },
};

// ============================================================================
// CHAPTER 13 — systemctl enable --now, mask and reload
// ============================================================================
const ch13 = {
  id: "ch13-services",
  day: 3,
  chapters: [13],
  title: "Enable httpd, reload it and mask a conflicting service",
  summary:
    "Start and enable httpd with systemctl enable --now, confirm is-active and is-enabled, reload the service, and mask postfix so it cannot be started.",
  tags: ["systemctl", "enable --now", "mask", "reload", "httpd"],
  params: [
    T("service", "Service to enable and start", "httpd", { validate: validateUnitBase }),
    T("conflictService", "Service to mask", "postfix", { validate: validateUnitBase }),
  ],
  randomize(rng) {
    return {
      service: "httpd",
      conflictService: pick(rng, ["postfix", "cups", "bluetooth", "ModemManager"]).replace(/[^A-Za-z0-9_.@-]/g, ""),
    };
  },
  prompt(p) {
    return `Manage services with systemctl on this RHEL 10 VM.

1. Enable and start ${p.service} in one command, then confirm its state:
     systemctl enable --now ${p.service}
     systemctl is-active ${p.service}
     systemctl is-enabled ${p.service}
2. Reload ${p.service} without a full restart and confirm it is still active:
     systemctl reload ${p.service}
     systemctl is-active ${p.service}
3. The service ${p.conflictService} must not be able to run. Mask ${p.conflictService}:
     systemctl mask ${p.conflictService}
   Confirm the mask (it must print "masked" and refuse to start):
     systemctl is-enabled ${p.conflictService}
     systemctl start ${p.conflictService}
4. Explain in one sentence the difference between disable and mask (mask links the unit to /dev/null).`;
  },
  setup(p) {
    return `local SERVICE=${q(p.service)}
local CONFLICT=${q(p.conflictService)}

systemctl stop "$SERVICE" >/dev/null 2>&1 || true
systemctl disable "$SERVICE" >/dev/null 2>&1 || true
systemctl unmask "$SERVICE" >/dev/null 2>&1 || true
if systemctl list-unit-files "$SERVICE" >/dev/null 2>&1 && systemctl cat "$SERVICE" >/dev/null 2>&1; then :; else warn "Unit $SERVICE is not installed on this VM. Install it before running the task."; fi

systemctl unmask "$CONFLICT" >/dev/null 2>&1 || true
if systemctl cat "$CONFLICT" >/dev/null 2>&1; then
  systemctl enable --now "$CONFLICT" >/dev/null 2>&1 || warn "Could not start $CONFLICT during setup; the student can still mask it."
else
  warn "Unit $CONFLICT is not installed on this VM; choose an installed service in the task parameters."
fi
systemctl reset-failed >/dev/null 2>&1 || true
log "Stopped and disabled $SERVICE. Unmasked $CONFLICT and tried to enable + start it (baseline: running).";
log "Student must: systemctl enable --now $SERVICE; systemctl reload $SERVICE; systemctl mask $CONFLICT."`;
  },
  verify(p) {
    return `local SERVICE=${q(p.service)}
local CONFLICT=${q(p.conflictService)}

if systemctl is-active --quiet "$SERVICE" 2>/dev/null; then _ok "$SERVICE is active (running)"; else _bad "$SERVICE is not active (systemctl enable --now $SERVICE)"; fi
if systemctl is-enabled --quiet "$SERVICE" 2>/dev/null; then _ok "$SERVICE is enabled at boot"; else _bad "$SERVICE is not enabled (systemctl enable $SERVICE)"; fi
local CONFLICT_STATE
CONFLICT_STATE="$(systemctl is-enabled "$CONFLICT" 2>&1 || true)"
if [ "$(systemctl is-enabled "$CONFLICT" 2>/dev/null)" = "masked" ]; then
  _ok "$CONFLICT is masked"
else
  _bad "$CONFLICT is not masked (state: $CONFLICT_STATE). Run: systemctl mask $CONFLICT"
fi
if systemctl start "$CONFLICT" >/dev/null 2>&1; then
  _bad "$CONFLICT could be started; the mask is not effective"
else
  _ok "$CONFLICT refuses to start while masked"
fi
_manual "systemctl reload $SERVICE cannot be seen after the fact. Confirm you ran it and that $SERVICE stayed active."`;
  },
};

// ============================================================================
// CHAPTER 14 — GPT partition, ext4 and persistent mount
// ============================================================================
const ch14 = {
  id: "ch14-storage",
  day: 3,
  chapters: [14],
  title: "Partition a disk with GPT, format ext4 and mount it persistently",
  summary:
    "On a secondary lab disk create a GPT partition table, one partition using the whole disk, format it ext4, mount it at /mnt/project and add a UUID-based /etc/fstab entry.",
  tags: ["fdisk", "GPT", "mkfs.ext4", "blkid", "fstab", "mount -a"],
  params: [
    T("mountPoint", "Mount point", "/mnt/project", { wide: true, validate: validateSafePath }),
    S("diskSource", "Lab disk source", "loop", [
      { value: "loop", label: "Loopback disk image (safe, default)" },
      { value: "device", label: "Real block device (for example /dev/sdb)" },
    ], { wide: true }),
    T("devicePath", "Whole-disk device (device mode only)", "/dev/sdb", {
      wide: true,
      validate: (v) => (/^\/dev\/(sd|vd|nvme|hd)[A-Za-z0-9]*$/.test(v) ? "" : "Use a whole-disk device such as /dev/sdb."),
    }),
    N("diskSizeMb", "Loopback disk size (MiB)", 512, { min: 128, max: 8192, step: 1, help: "Used only in loopback mode." }),
  ],
  randomize(rng) {
    return {
      mountPoint: `/mnt/project_${randDigits(rng, 2)}`,
      diskSource: "loop",
      devicePath: "/dev/sdb",
      diskSizeMb: pick(rng, [256, 512, 1024]),
    };
  },
  prompt(p) {
    const hint =
      p.diskSource === "device"
        ? `For this task LAB_DISK is the whole device ${p.devicePath}; the partition will be ${partitionOf(p.devicePath)}.`
        : "For this task setup attached a loopback disk image and wrote its loop device name to LAB_DISK.";
    return `Configure persistent storage on the secondary lab disk. Work as root.

The disk path is stored in /var/lib/rhcsa-lab/ch14.env. Load it before you start:
     source /var/lib/rhcsa-lab/ch14.env
     echo "$LAB_DISK"
${hint}

Do not touch the system disk (the disk that holds /).

1. Inspect the disk. It has no partition table and no file system yet:
     lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS "$LAB_DISK"
2. Create a GPT partition table with one partition that uses the whole disk. In fdisk press: g (new GPT table), n (new partition), 1, Enter (first sector), Enter (last sector), then w (write):
     fdisk "$LAB_DISK"
     partprobe "$LAB_DISK"
     PART="$(lsblk -nr -o PATH,TYPE "$LAB_DISK" | awk '$2=="part"{print $1; exit}')"
     echo "$PART"
   The task needs partition 1 only.
3. Format the partition with ext4:
     mkfs.ext4 "$PART"
4. Create the mount point ${p.mountPoint} and mount the partition:
     mkdir -p ${p.mountPoint}
     mount "$PART" ${p.mountPoint}
5. Add a persistent UUID-based entry for ${p.mountPoint} to /etc/fstab:
     UUID="$(blkid -s UUID -o value "$PART")"
     echo "UUID=$UUID ${p.mountPoint} ext4 defaults 0 0" >> /etc/fstab
6. Test that the entry works:
     umount ${p.mountPoint}
     mount -a
     findmnt ${p.mountPoint}
     df -hT ${p.mountPoint}

Final state: the disk has a GPT label, partition 1 is ext4, /etc/fstab mounts that partition by UUID at ${p.mountPoint}, and it is mounted now.`;
  },
  setup(p) {
    return `local ENV_FILE="$LAB_STATE_DIR/ch14.env"
local MOUNT_POINT=${q(p.mountPoint)}
local DISK_SOURCE=${q(p.diskSource)}
local DEVICE_PATH=${q(p.devicePath)}
local SIZE_MB=${q(p.diskSizeMb)}

if mountpoint -q "$MOUNT_POINT" 2>/dev/null; then
  umount -R "$MOUNT_POINT" >/dev/null 2>&1 || umount "$MOUNT_POINT" >/dev/null 2>&1 || die "Could not unmount $MOUNT_POINT"
fi
if [ -f /etc/fstab ]; then
  local TMP_FSTAB
  TMP_FSTAB="$(mktemp)"
  awk -v mp="$MOUNT_POINT" '
    /^[[:space:]]*#/ { print; next }
    NF >= 2 { if ($2 == mp) next }
    { print }
  ' /etc/fstab > "$TMP_FSTAB" && cat "$TMP_FSTAB" > /etc/fstab
  rm -f "$TMP_FSTAB"
fi
mkdir -p "$MOUNT_POINT"

if [ "$DISK_SOURCE" = "loop" ]; then
  loop_disk_release "$ENV_FILE"
else
  loop_disk_release "$ENV_FILE"
  guard_device_disk "$DEVICE_PATH"
fi

local DISK=""
if [ "$DISK_SOURCE" = "loop" ]; then
  DISK="$(loop_disk_prepare "$ENV_FILE" "$LAB_STATE_DIR/ch14-disk.img" "$SIZE_MB")" || die "Could not prepare the loopback disk"
  wipefs -a "$DISK" >/dev/null 2>&1 || true
  partprobe "$DISK" >/dev/null 2>&1 || true
  sleep 1
else
  DISK="$DEVICE_PATH"
  wipefs -a "$DISK" >/dev/null 2>&1 || die "Could not wipe $DISK"
  partprobe "$DISK" >/dev/null 2>&1 || true
  printf 'LAB_DISK=%s\\nLAB_IMAGE=\\n' "$DISK" > "$ENV_FILE"
fi
log "Prepared blank lab disk for the student: $DISK (source: $DISK_SOURCE). Mount point $MOUNT_POINT is empty and removed from /etc/fstab.";
log "Disk path is saved in $ENV_FILE as LAB_DISK."`;
  },
  verify(p) {
    return `local ENV_FILE="$LAB_STATE_DIR/ch14.env"
local MOUNT_POINT=${q(p.mountPoint)}

if [ ! -f "$ENV_FILE" ]; then
  _bad "State file $ENV_FILE is missing. Run setup_lab.sh first."
else
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  local DEV="\${LAB_DISK:-}"
  if [ -z "$DEV" ]; then
    _bad "LAB_DISK is not set in $ENV_FILE"
  elif [ -b "$DEV" ]; then
    _ok "Lab disk device exists: $DEV"
    local PTTYPE
    PTTYPE="$(lsblk -dn -o PTTYPE "$DEV" 2>/dev/null | tr -d ' ')"
    if [ "$PTTYPE" = "gpt" ]; then _ok "Disk $DEV has a GPT partition table"; else _bad "Disk $DEV does not have a GPT partition table (found '$PTTYPE')"; fi
    local PART
    PART="$(lsblk -nr -o PATH,TYPE "$DEV" 2>/dev/null | awk '$2=="part"{print $1; exit}')"
    if [ -n "$PART" ] && [ -b "$PART" ]; then _ok "Partition exists: $PART"; else _bad "No partition found on $DEV (create partition 1 with fdisk)"; fi
    if [ -n "$PART" ] && [ -b "$PART" ]; then
      local FSTYPE
      FSTYPE="$(blkid -s TYPE -o value "$PART" 2>/dev/null || true)"
      if [ "$FSTYPE" = "ext4" ]; then _ok "Partition $PART is formatted ext4"; else _bad "Partition $PART file system is '$FSTYPE', expected ext4"; fi
      local UUID FSTAB_LINE
      UUID="$(blkid -s UUID -o value "$PART" 2>/dev/null || true)"
      FSTAB_LINE="$(awk -v mp="$MOUNT_POINT" '!/^[[:space:]]*#/ && NF>=4 { if ($2 == mp) { print; exit } }' /etc/fstab 2>/dev/null || true)"
      if [ -n "$FSTAB_LINE" ] && [ -n "$UUID" ] && printf '%s\\n' "$FSTAB_LINE" | grep -Eq "(^|[[:space:]])UUID=$UUID([[:space:]]|$)"; then
        _ok "/etc/fstab mounts $MOUNT_POINT by UUID=$UUID"
      else
        _bad "/etc/fstab has no active UUID=$UUID entry for $MOUNT_POINT (found: '\${FSTAB_LINE:-nothing}')"
      fi
      if [ -n "$FSTAB_LINE" ] && printf '%s\\n' "$FSTAB_LINE" | awk '{print $3}' | grep -qx "ext4"; then _ok "/etc/fstab entry uses the ext4 file system"; else _bad "/etc/fstab entry for $MOUNT_POINT must use ext4 as the third field"; fi
      local MOUNT_INFO
      MOUNT_INFO="$(findmnt -rn -o SOURCE,FSTYPE --mountpoint "$MOUNT_POINT" 2>/dev/null || true)"
      if [ -n "$MOUNT_INFO" ] && printf '%s\\n' "$MOUNT_INFO" | grep -qF -- "$PART" && printf '%s\\n' "$MOUNT_INFO" | grep -qF "ext4"; then
        _ok "$MOUNT_POINT is mounted from $PART as ext4"
      else
        _bad "$MOUNT_POINT is not mounted from $PART as ext4 (found: '\${MOUNT_INFO:-nothing}'). Run: mount -a"
      fi
    fi
  else
    _bad "Lab disk device $DEV is missing. Re-run setup_lab.sh."
  fi
fi`;
  },
};

// ============================================================================
// CHAPTER 15 — LVM: PV, VG, LV, ext4, persistent mount, online extend
// ============================================================================
const ch15 = {
  id: "ch15-lvm",
  day: 3,
  chapters: [15],
  title: "LVM volume from disk to grown file system at /mnt/college",
  summary:
    "Create a Linux LVM partition, then pvcreate, vgcreate redhat, lvcreate 500M linux, ext4, persistent mount at /mnt/college and extend to 800M with lvextend -r -L +300M.",
  tags: ["LVM", "pvcreate", "vgcreate", "lvcreate", "lvextend -r", "fstab"],
  params: [
    S("diskSource", "Lab disk source", "loop", [
      { value: "loop", label: "Loopback disk image (safe, default)" },
      { value: "device", label: "Real block device (for example /dev/sdb)" },
    ], { wide: true }),
    T("devicePath", "Whole-disk device (device mode only)", "/dev/sdb", {
      wide: true,
      validate: (v) => (/^\/dev\/(sd|vd|nvme|hd)[A-Za-z0-9]*$/.test(v) ? "" : "Use a whole-disk device such as /dev/sdb."),
    }),
    T("vgName", "Volume group name", "redhat", { validate: (v) => (/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(v) ? "" : "Use letters, digits, dot, underscore, plus or hyphen.") }),
    T("lvName", "Logical volume name", "linux", { validate: (v) => (/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(v) ? "" : "Use letters, digits, dot, underscore, plus or hyphen.") }),
    T("lvSize", "Initial logical volume size", "500M", { validate: (v) => (/^[1-9][0-9]{0,4}[MG]$/.test(v) ? "" : "Use a size such as 500M or 1G.") }),
    T("extendBy", "Online extension size", "300M", { validate: (v) => (/^[1-9][0-9]{0,4}[MG]$/.test(v) ? "" : "Use a size such as 300M or 1G.") }),
    T("mountPoint", "Mount point", "/mnt/college", { wide: true, validate: validateSafePath }),
  ],
  randomize(rng) {
    const lvSize = pick(rng, ["500M", "600M", "512M"]);
    return {
      diskSource: "loop",
      devicePath: "/dev/sdb",
      vgName: pick(rng, ["redhat", "vgdata", "vgapp"]),
      lvName: pick(rng, ["linux", "data", "web"]),
      lvSize,
      extendBy: pick(rng, ["300M", "256M", "400M"]),
      mountPoint: pick(rng, ["/mnt/college", "/mnt/college", `/mnt/lvm_${randDigits(rng, 2)}`]),
    };
  },
  derived(p) {
    const totalMiB = sizeToMiB(p.lvSize) + sizeToMiB(p.extendBy);
    const lvPath = `/dev/${p.vgName}/${p.lvName}`;
    const mapperPath = `/dev/mapper/${p.vgName}-${p.lvName}`;
    return { totalMiB, lvPath, mapperPath };
  },
  prompt(p) {
    const d = this.derived(p);
    const hint =
      p.diskSource === "device"
        ? `For this task LAB_DISK is the whole device ${p.devicePath}; the partition will be ${partitionOf(p.devicePath)}.`
        : "For this task setup attached a loopback disk image and wrote its loop device name to LAB_DISK.";
    return `Build and grow an LVM volume on the secondary lab disk. Work as root.

The disk path is stored in /var/lib/rhcsa-lab/ch15.env. Load it before you start:
     source /var/lib/rhcsa-lab/ch15.env
     echo "$LAB_DISK"
${hint}

Do not touch the system disk (the disk that holds /).

1. Create a GPT partition table with ONE partition that uses the whole disk and has the Linux LVM type:
     fdisk "$LAB_DISK"
   In fdisk press: g (new GPT table), n (new partition), 1, Enter, Enter (whole disk), t (change type), 1, then 31 (Linux LVM; the hex code shown for Linux LVM), then w (write).
     partprobe "$LAB_DISK"
     PART="$(lsblk -nr -o PATH,TYPE "$LAB_DISK" | awk '$2=="part"{print $1; exit}')"
     echo "$PART"
   Confirm the type with: lsblk -o NAME,SIZE,TYPE,PARTTYPENAME "$LAB_DISK"  ->  "Linux LVM".
2. Create the physical volume, volume group and logical volume:
     pvcreate "$PART"
     vgcreate ${p.vgName} "$PART"
     lvcreate -L ${p.lvSize} -n ${p.lvName} ${p.vgName}
3. Put an ext4 file system on the logical volume (${d.lvPath}):
     mkfs.ext4 ${d.lvPath}
4. Mount it persistently at ${p.mountPoint}:
     mkdir -p ${p.mountPoint}
     mount ${d.lvPath} ${p.mountPoint}
     UUID="$(blkid -s UUID -o value ${d.lvPath})"
     echo "UUID=$UUID ${p.mountPoint} ext4 defaults 0 0" >> /etc/fstab
5. Extend the logical volume by ${p.extendBy} and grow the ext4 file system ONLINE (while it stays mounted at ${p.mountPoint}):
     lvextend -r -L +${p.extendBy} ${d.lvPath}
   Do not unmount the file system for this step.
6. Confirm the final state:
     lvs
     df -hT ${p.mountPoint}
     findmnt ${p.mountPoint}
Final state: LV ${p.vgName}/${p.lvName} has total size ${d.totalMiB} MiB (${p.lvSize} + ${p.extendBy}), its ext4 file system is grown to match, and it is mounted at ${p.mountPoint} through /etc/fstab by UUID.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local ENV_FILE="$LAB_STATE_DIR/ch15.env"
local MOUNT_POINT=${q(p.mountPoint)}
local DISK_SOURCE=${q(p.diskSource)}
local DEVICE_PATH=${q(p.devicePath)}
local VG=${q(p.vgName)}
local LV=${q(p.lvName)}
local LV_PATH=${q(d.lvPath)}

if mountpoint -q "$MOUNT_POINT" 2>/dev/null; then
  umount -R "$MOUNT_POINT" >/dev/null 2>&1 || umount "$MOUNT_POINT" >/dev/null 2>&1 || die "Could not unmount $MOUNT_POINT"
fi
if [ -f /etc/fstab ]; then
  local TMP_FSTAB
  TMP_FSTAB="$(mktemp)"
  awk -v mp="$MOUNT_POINT" '
    /^[[:space:]]*#/ { print; next }
    NF >= 2 { if ($2 == mp) next }
    { print }
  ' /etc/fstab > "$TMP_FSTAB" && cat "$TMP_FSTAB" > /etc/fstab
  rm -f "$TMP_FSTAB"
fi
mkdir -p "$MOUNT_POINT"

# Remove old logical volume / volume group for this task, then detach the old loop disk.
if have vgs && vgs "$VG" >/dev/null 2>&1; then
  vgchange -an "$VG" >/dev/null 2>&1 || true
  vgremove -ff "$VG" >/dev/null 2>&1 || warn "Could not remove old volume group $VG"
fi
loop_disk_release "$ENV_FILE"
if [ "$DISK_SOURCE" = "device" ]; then guard_device_disk "$DEVICE_PATH"; fi

local DISK=""
if [ "$DISK_SOURCE" = "loop" ]; then
  DISK="$(loop_disk_prepare "$ENV_FILE" "$LAB_STATE_DIR/ch15-disk.img" 2048)" || die "Could not prepare the loopback disk"
  wipefs -a "$DISK" >/dev/null 2>&1 || true
  partprobe "$DISK" >/dev/null 2>&1 || true
  sleep 1
else
  DISK="$DEVICE_PATH"
  wipefs -a "$DISK" >/dev/null 2>&1 || die "Could not wipe $DISK"
  partprobe "$DISK" >/dev/null 2>&1 || true
  printf 'LAB_DISK=%s\\nLAB_IMAGE=\\n' "$DISK" > "$ENV_FILE"
fi
log "Prepared blank 2 GiB lab disk for the student: $DISK (source: $DISK_SOURCE). Old volume group $VG was removed.";
log "Target: VG=$VG LV=$LV initial=${p.lvSize} extended by ${p.extendBy} (total ${d.totalMiB} MiB), mounted at $MOUNT_POINT. Disk path is in $ENV_FILE as LAB_DISK."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local ENV_FILE="$LAB_STATE_DIR/ch15.env"
local MOUNT_POINT=${q(p.mountPoint)}
local VG=${q(p.vgName)}
local LV=${q(p.lvName)}
local LV_PATH=${q(d.lvPath)}
local EXPECTED_MIB=${q(d.totalMiB)}

if ! have pvs || ! have vgs || ! have lvs; then
  _bad "LVM tools are not installed on this VM"
else
  if [ ! -f "$ENV_FILE" ]; then
    _bad "State file $ENV_FILE is missing. Run setup_lab.sh first."
  else
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    local DEV="\${LAB_DISK:-}"
    local PART=""
    if [ -n "$DEV" ] && [ -b "$DEV" ]; then
      _ok "Lab disk device exists: $DEV"
      local PTTYPE
      PTTYPE="$(lsblk -dn -o PTTYPE "$DEV" 2>/dev/null | tr -d ' ')"
      if [ "$PTTYPE" = "gpt" ]; then _ok "Disk $DEV has a GPT partition table"; else _bad "Disk $DEV does not have a GPT partition table (found '$PTTYPE')"; fi
      PART="$(lsblk -nr -o PATH,TYPE "$DEV" 2>/dev/null | awk '$2=="part"{print $1; exit}')"
      if [ -n "$PART" ] && [ -b "$PART" ]; then
        _ok "Partition exists: $PART"
        local PARTTYPE GUID_LVM="e6d6d379-f507-44c2-a23c-238f2a3df928"
        PARTTYPE="$(lsblk -dn -o PARTTYPE "$PART" 2>/dev/null | tr -d ' ' | tr 'A-Z' 'a-z')"
        if [ "$PARTTYPE" = "$GUID_LVM" ]; then _ok "Partition type is Linux LVM"; else _bad "Partition type GUID is '$PARTTYPE'; set the partition type to Linux LVM (fdisk: t, 1, 31)"; fi
      else
        _bad "No partition found on $DEV (create partition 1 with fdisk)"
      fi
    else
      _bad "Lab disk device $DEV is missing. Re-run setup_lab.sh."
    fi

    if [ -n "$PART" ]; then
      if pvs --noheadings -o pv_name 2>/dev/null | awk '{$1=$1; print}' | grep -qxF -- "$PART"; then _ok "Physical volume exists on $PART"; else _bad "No physical volume found on $PART (pvcreate $PART)"; fi
    fi
    if vgs --noheadings -o vg_name 2>/dev/null | awk '{$1=$1; print}' | grep -qxF -- "$VG"; then _ok "Volume group $VG exists"; else _bad "Volume group $VG does not exist (vgcreate $VG $PART)"; fi
    if lvs --noheadings -o vg_name,lv_name 2>/dev/null | awk '{$1=$1; print}' | grep -qxF -- "$VG $LV"; then _ok "Logical volume $VG/$LV exists"; else _bad "Logical volume $VG/$LV does not exist (lvcreate -L ${p.lvSize} -n $LV $VG)"; fi
    if lvs --noheadings -o vg_name,lv_name 2>/dev/null | awk '{$1=$1; print}' | grep -qxF -- "$VG $LV"; then
      local LV_SIZE_MIB
      LV_SIZE_MIB="$(lvs --noheadings --units m --nosuffix -o lv_size "$VG/$LV" 2>/dev/null | tr -d ' ')"
      if [ -n "$LV_SIZE_MIB" ] && awk -v a="$LV_SIZE_MIB" -v b="$EXPECTED_MIB" 'BEGIN { d = a - b; if (d < 0) d = -d; exit !(d <= 4) }'; then
        _ok "Logical volume size is $LV_SIZE_MIB MiB (expected about $EXPECTED_MIB MiB)"
      else
        _bad "Logical volume size is '\${LV_SIZE_MIB:-unknown}' MiB, expected about $EXPECTED_MIB MiB (lvextend -r -L +${p.extendBy} $LV_PATH)"
      fi
      local FSTYPE
      FSTYPE="$(blkid -s TYPE -o value "$LV_PATH" 2>/dev/null || true)"
      if [ "$FSTYPE" = "ext4" ]; then _ok "Logical volume file system is ext4"; else _bad "Logical volume file system is '$FSTYPE', expected ext4"; fi
      # Check that the file system was grown online with the volume.
      local FS_BLOCKS FS_BSIZE FS_BYTES
      FS_BLOCKS="$(dumpe2fs -h "$LV_PATH" 2>/dev/null | awk -F: '/^Block count/ { gsub(/[[:space:]]/, "", $2); print $2; exit }')"
      FS_BSIZE="$(dumpe2fs -h "$LV_PATH" 2>/dev/null | awk -F: '/^Block size/ { gsub(/[[:space:]]/, "", $2); print $2; exit }')"
      if [ -n "$FS_BLOCKS" ] && [ -n "$FS_BSIZE" ]; then
        FS_BYTES=$(( FS_BLOCKS * FS_BSIZE ))
        if awk -v fs="$FS_BYTES" -v exp="$EXPECTED_MIB" 'BEGIN { exp_bytes = exp * 1024 * 1024; exit !(fs >= exp_bytes - 16 * 1024 * 1024) }'; then
          _ok "ext4 file system has grown to about $(( FS_BYTES / 1024 / 1024 )) MiB"
        else
          _bad "ext4 file system is only $(( FS_BYTES / 1024 / 1024 )) MiB; grow it online with: lvextend -r -L +${p.extendBy} $LV_PATH"
        fi
      else
        _bad "Could not read the ext4 file system size from $LV_PATH"
      fi
      local MOUNT_INFO
      MOUNT_INFO="$(findmnt -rn -o SOURCE,FSTYPE --mountpoint "$MOUNT_POINT" 2>/dev/null || true)"
      if [ -n "$MOUNT_INFO" ] && printf '%s\\n' "$MOUNT_INFO" | grep -qF -- "$LV_PATH" && printf '%s\\n' "$MOUNT_INFO" | grep -qF "ext4"; then
        _ok "$MOUNT_POINT is mounted from $LV_PATH as ext4"
      else
        _bad "$MOUNT_POINT is not mounted from $LV_PATH as ext4 (found: '\${MOUNT_INFO:-nothing}')"
      fi
      local LV_UUID FSTAB_LINE
      LV_UUID="$(blkid -s UUID -o value "$LV_PATH" 2>/dev/null || true)"
      FSTAB_LINE="$(awk -v mp="$MOUNT_POINT" '!/^[[:space:]]*#/ && NF>=4 { if ($2 == mp) { print; exit } }' /etc/fstab 2>/dev/null || true)"
      if [ -n "$FSTAB_LINE" ] && [ -n "$LV_UUID" ] && printf '%s\\n' "$FSTAB_LINE" | grep -Eq "(^|[[:space:]])UUID=$LV_UUID([[:space:]]|$)"; then
        _ok "/etc/fstab mounts $MOUNT_POINT by UUID=$LV_UUID"
      else
        _bad "/etc/fstab has no active UUID=$LV_UUID entry for $MOUNT_POINT (found: '\${FSTAB_LINE:-nothing}')"
      fi
    fi
  fi
fi`;
  },
};

// ============================================================================
// CHAPTERS 16 & 17 — Apache on a custom port with SELinux and firewalld
// ============================================================================
const ch1617 = {
  id: "ch1617-apache-port",
  day: 4,
  chapters: [16, 17],
  title: "Apache virtual site on a custom port with SELinux and firewalld",
  summary:
    "Serve a web page from /var/www/html on a custom port: set Listen, allow the port in SELinux (http_port_t) and firewalld, keep SELinux Enforcing, start httpd and test with curl.",
  tags: ["httpd", "Listen", "semanage", "firewalld", "SELinux", "curl"],
  params: [
    N("port", "Custom HTTP port", 83, {
      min: 1,
      max: 65535,
      step: 1,
      validate: (v) => {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 65535) return "Use a TCP port between 1 and 65535.";
        if ([22, 80, 443, 3000, 514].includes(n)) return "Choose a port other than 22, 80, 443, 3000 or 514.";
        return "";
      },
    }),
    T("siteText", "Text shown on the web page", "RHCSA web lab is live", { wide: true, validate: (v) => (v.trim() && !/[\r\n<>]/.test(v) && v.length <= 120 ? "" : "Use one line of 1–120 characters without < or >.") }),
    B("useGit", "Deploy from a Git repository instead of a hand-written page", false),
    T("repoUrl", "Git repository URL (when useGit is on)", "https://github.com/example/website.git", { wide: true, validate: (v) => (/^https?:\/\/[^\s]{3,180}$/.test(v) ? "" : "Use an http:// or https:// URL.") }),
  ],
  randomize(rng) {
    return {
      port: pick(rng, [83, 8080, 8008, 8888, 8090, 82]),
      siteText: `RHCSA web lab is live ${randDigits(rng, 3)}`,
      useGit: false,
      repoUrl: "https://github.com/example/website.git",
    };
  },
  prompt(p) {
    const content = p.useGit
      ? `Deploy the web content from the Git repository ${p.repoUrl} into ${"/var/www/html"} (install git first with dnf install -y git):
     git clone ${p.repoUrl} /tmp/site-src
     cp -a /tmp/site-src/. /var/www/html/
     rm -rf /tmp/site-src
   Make sure /var/www/html/index.html exists and the page contains the text: ${p.siteText} (edit index.html if the repository does not.)`
      : `Create the web page ${"/var/www/html/index.html"} with this text:
     echo "<h1>${p.siteText}</h1>" > /var/www/html/index.html
   The page must show exactly: ${p.siteText}`;
    return `Publish a web site with Apache (httpd) on TCP port ${p.port} and keep SELinux enforcing. Work as root.

1. Install Apache and make it listen on port ${p.port} only. Edit ${"/etc/httpd/conf/httpd.conf"} and change the Listen directive to:
     Listen ${p.port}
   (Remove or change the old "Listen 80" line. Check the configuration with: httpd -t)
2. Put the web content in ${"/var/www/html"}:
   ${content}
   Restore the SELinux file context for the web content:
     restorecon -Rv /var/www/html
3. Make sure SELinux is Enforcing and allow httpd to bind TCP port ${p.port}:
     getenforce
     setenforce 1
     semanage port -a -t http_port_t -p tcp ${p.port}
   If the port already exists in another SELinux type, use: semanage port -m -t http_port_t -p tcp ${p.port}
   Confirm: semanage port -l | grep http_port_t
4. Open TCP port ${p.port} in firewalld permanently and reload:
     firewall-cmd --permanent --add-port=${p.port}/tcp
     firewall-cmd --reload
     firewall-cmd --list-ports
5. Enable and start Apache:
     systemctl enable --now httpd
     systemctl is-active httpd
     systemctl is-enabled httpd
6. Test from the same VM:
     curl http://localhost:${p.port}/
   The response must contain: ${p.siteText}
   Also check the listener: ss -tlnp | grep :${p.port}`;
  },
  setup(p) {
    return `local PORT=${q(p.port)}
local DOCROOT="/var/www/html"
local CONF="/etc/httpd/conf/httpd.conf"
local ORIG="/etc/httpd/conf/httpd.conf.rhcsa-orig"

if ! have httpd; then ensure_pkg httpd httpd; fi
if [ -f "$CONF" ]; then
  if [ ! -f "$ORIG" ]; then cp -a "$CONF" "$ORIG" || warn "Could not back up $CONF"; fi
  if [ -f "$ORIG" ]; then cp -a "$ORIG" "$CONF" || warn "Could not restore $CONF from $ORIG"; fi
else
  warn "$CONF not found. Install httpd before the lab, then re-run setup_lab.sh."
fi

systemctl disable --now httpd >/dev/null 2>&1 || true
systemctl stop httpd >/dev/null 2>&1 || true

rm -rf "$DOCROOT"
mkdir -p "$DOCROOT"
printf '<h1>Placeholder page</h1>\\n' > "$DOCROOT/index.html"
chmod 755 "$DOCROOT"
chmod 644 "$DOCROOT/index.html"
restorecon -Rv "$DOCROOT" >/dev/null 2>&1 || true

if have semanage; then semanage port -d -p tcp "$PORT" >/dev/null 2>&1 || true; fi
if firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --remove-port="$PORT/tcp" >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
fi
setenforce 1 >/dev/null 2>&1 || true
if [ -f /etc/selinux/config ] && grep -Eq '^[[:space:]]*SELINUX=disabled' /etc/selinux/config; then
  warn "SELinux is disabled in /etc/selinux/config (SELINUX=enforcing is required for this lab)."
fi
log "Restored httpd.conf from backup, cleared /var/www/html, stopped and disabled httpd.";
log "Removed the SELinux port rule for tcp/$PORT and the firewalld opening for $PORT/tcp. Student must configure Apache on port $PORT."`;
  },
  verify(p) {
    const port = Number(p.port);
    return `local PORT=${q(port)}
local DOCROOT="/var/www/html"
local CONF="/etc/httpd/conf/httpd.conf"
local EXPECT_TEXT=${q(p.siteText)}
local USE_GIT=${p.useGit ? "1" : "0"}

if rpm -q httpd >/dev/null 2>&1; then _ok "Package httpd is installed"; else _bad "Package httpd is not installed (dnf install -y httpd)"; fi
local ENFORCE
ENFORCE="$(getenforce 2>/dev/null || true)"
if [ "$ENFORCE" = "Enforcing" ]; then _ok "SELinux is Enforcing"; else _bad "SELinux is not Enforcing (found '\${ENFORCE:-unknown}'); run: setenforce 1"; fi
if have httpd && httpd -t >/dev/null 2>&1; then _ok "httpd -t reports no configuration errors"; else _bad "httpd -t reports a configuration error: $(httpd -t 2>&1 | tail -n 1)"; fi
if [ -f "$CONF" ] && grep -Eq "^[[:space:]]*Listen[[:space:]]+([0-9.]+:)?$PORT[[:space:]]*$" "$CONF"; then _ok "httpd.conf has an active Listen $PORT directive"; else _bad "httpd.conf must contain an active 'Listen $PORT' line"; fi
if [ -f "$CONF" ] && grep -Eq '^[[:space:]]*Listen[[:space:]]+80([[:space:]]|$)' "$CONF"; then _bad "httpd.conf still has an active 'Listen 80' line; change it to Listen $PORT"; else _ok "No active Listen 80 line remains in httpd.conf"; fi
if have semanage && semanage port -l 2>/dev/null | awk '$1=="http_port_t" && $2=="tcp"' | grep -Eq "(^|[[:space:],])$PORT([[:space:],]|$)"; then
  _ok "SELinux type http_port_t includes TCP port $PORT"
else
  _bad "SELinux http_port_t does not include TCP port $PORT (semanage port -a -t http_port_t -p tcp $PORT)"
fi
if firewall-cmd --state >/dev/null 2>&1; then
  if firewall-cmd --query-port="$PORT/tcp" >/dev/null 2>&1; then _ok "firewalld allows $PORT/tcp at runtime"; else _bad "firewalld does not allow $PORT/tcp at runtime (add --permanent, then --reload)"; fi
  if firewall-cmd --permanent --query-port="$PORT/tcp" >/dev/null 2>&1; then _ok "firewalld allows $PORT/tcp permanently"; else _bad "firewalld does not allow $PORT/tcp permanently (firewall-cmd --permanent --add-port=$PORT/tcp)"; fi
else
  _bad "firewalld is not running; start it with: systemctl enable --now firewalld"
fi
if systemctl is-active --quiet httpd 2>/dev/null; then _ok "httpd service is active"; else _bad "httpd service is not active (systemctl enable --now httpd)"; fi
if systemctl is-enabled --quiet httpd 2>/dev/null; then _ok "httpd service is enabled at boot"; else _bad "httpd service is not enabled (systemctl enable httpd)"; fi
local BODY
BODY="$(curl -fsS --max-time 6 "http://127.0.0.1:$PORT/" 2>/dev/null || true)"
if [ "$USE_GIT" = "1" ]; then
  if [ -n "$BODY" ]; then _ok "http://127.0.0.1:$PORT/ returns a page from the Git deployment"; else _bad "http://127.0.0.1:$PORT/ did not return a page (check httpd, port, firewall and SELinux)"; fi
  _manual "Git deployment: open the page and confirm it shows the expected repository content, including the text '$EXPECT_TEXT'."
else
  if [ -n "$BODY" ] && printf '%s' "$BODY" | grep -qF -- "$EXPECT_TEXT"; then _ok "http://127.0.0.1:$PORT/ returns the expected page text"; else _bad "http://127.0.0.1:$PORT/ did not return the text '$EXPECT_TEXT' (check content, httpd, port, firewall and SELinux)"; fi
fi
if [ -f "$DOCROOT/index.html" ]; then _ok "$DOCROOT/index.html exists"; else _bad "$DOCROOT/index.html is missing"; fi
if [ "$ENFORCE" = "Enforcing" ] && have ls && ls -Zd "$DOCROOT/index.html" 2>/dev/null | grep -q "httpd_sys_content_t"; then _ok "$DOCROOT/index.html has the SELinux type httpd_sys_content_t"; else _manual "Could not confirm the httpd_sys_content_t label on $DOCROOT/index.html; run: restorecon -Rv $DOCROOT"; fi`;
  },
};

export const taskBankPart2 = [ch10, ch11, ch12, ch13, ch14, ch15, ch1617];
