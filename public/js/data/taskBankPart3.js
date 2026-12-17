import {
  q,
  validateSafePath,
  validateUsername,
  validateIpv4,
  validateHostname,
  validateConnName,
  rngInt,
  pick,
  randDigits,
  randToken,
  randomUser,
} from "../lib/taskUtils.js";

const T = (key, label, def, extra = {}) => ({ key, label, type: "text", default: def, ...extra });
const N = (key, label, def, extra = {}) => ({ key, label, type: "number", default: def, ...extra });
const S = (key, label, def, options, extra = {}) => ({ key, label, type: "select", default: def, options, ...extra });
const escRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const validPort = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return "Use a TCP port between 1 and 65535.";
  if ([22, 80, 443, 3000].includes(n)) return "Choose a port other than 22, 80, 443 or 3000.";
  return "";
};

// ============================================================================
// CHAPTER 18 — NFS server export and persistent client mount
// ============================================================================
const ch18 = {
  id: "ch18-nfs",
  day: 4,
  chapters: [18],
  title: "NFS export with firewalld and a persistent mount at /root/data",
  summary:
    "Export /nfs to *.lab.example.com and 127.0.0.1 with rw,sync,no_root_squash, open NFS in firewalld, start nfs-server and mount the export persistently (fstab _netdev or autofs).",
  tags: ["NFS", "/etc/exports", "exportfs", "showmount", "autofs", "fstab"],
  params: [
    T("exportDir", "Directory to export", "/nfs", { wide: true, validate: validateSafePath }),
    T("network", "Client network pattern", "*.lab.example.com", {
      wide: true,
      validate: (v) => (/^[A-Za-z0-9*._-]{2,120}$/.test(v) ? "" : "Use a host pattern such as *.lab.example.com."),
    }),
    T("mountPoint", "Persistent mount point", "/root/data", { wide: true, validate: validateSafePath }),
    S("mountMethod", "Persistence method", "fstab", [
      { value: "fstab", label: "/etc/fstab entry with _netdev" },
      { value: "autofs", label: "autofs indirect map" },
    ], { wide: true }),
  ],
  randomize(rng) {
    const n = randDigits(rng, 2);
    return {
      exportDir: pick(rng, ["/nfs", `/nfs_${n}`]),
      network: "*.lab.example.com",
      mountPoint: pick(rng, ["/root/data", `/root/data_${n}`]),
      mountMethod: pick(rng, ["fstab", "fstab", "autofs"]),
    };
  },
  derived(p) {
    const parent = p.mountPoint.slice(0, p.mountPoint.lastIndexOf("/")) || "/";
    const key = p.mountPoint.slice(p.mountPoint.lastIndexOf("/") + 1);
    return {
      parent,
      key,
      masterFile: "/etc/auto.master.d/lab-nfs.autofs",
      mapFile: "/etc/auto.nfs-lab",
      exportLine: `${p.exportDir} ${p.network}(rw,sync,no_root_squash) 127.0.0.1(rw,sync,no_root_squash)`,
      fstabLine: `127.0.0.1:${p.exportDir} ${p.mountPoint} nfs defaults,_netdev 0 0`,
    };
  },
  prompt(p) {
    const d = this.derived(p);
    const clientPart =
      p.mountMethod === "fstab"
        ? `Part B — persistent mount with /etc/fstab
5. Mount the local export persistently at ${p.mountPoint} with the _netdev option:
     mkdir -p ${p.mountPoint}
     echo "${d.fstabLine}" >> /etc/fstab
     mount -a
     findmnt ${p.mountPoint}
6. Confirm the export content is visible through the mount:
     cat ${p.mountPoint}/lab-proof.txt`
        : `Part B — persistent mount with autofs (indirect map)
5. Make sure autofs is installed, enabled and active:
     dnf install -y autofs
     systemctl enable --now autofs
6. Create the master map file ${d.masterFile} with this line:
     ${d.parent} ${d.mapFile}
   Create the map file ${d.mapFile} with this line:
     ${d.key} -rw,sync,_netdev 127.0.0.1:${p.exportDir}
7. Reload autofs and trigger the mount by accessing the path:
     systemctl restart autofs
     ls ${p.mountPoint}
     findmnt ${p.mountPoint}
     cat ${p.mountPoint}/lab-proof.txt
   With autofs, ${p.mountPoint} is mounted on demand and may be empty until it is accessed.`;
    return `Configure this RHEL 10 VM as an NFS server and mount its own export persistently. Work as root.

The file ${p.exportDir}/lab-proof.txt must be readable through the mount at ${p.mountPoint}.

Part A — NFS server
1. Install the NFS utilities if needed (nfs-utils provides exportfs, showmount and the server), create the export directory and a test file:
     dnf install -y nfs-utils
     mkdir -p ${p.exportDir}
     echo "nfs export is ready" > ${p.exportDir}/lab-proof.txt
2. Export the directory to the lab network and to localhost (localhost lets you test on one VM). Add this single line to /etc/exports:
     ${d.exportLine}
3. Apply the export and enable + start the server:
     exportfs -r
     exportfs -v
     systemctl enable --now nfs-server
4. Open the NFS services in firewalld:
     firewall-cmd --permanent --add-service=nfs --add-service=mountd --add-service=rpc-bind
     firewall-cmd --reload
     firewall-cmd --list-services
   Confirm the export is visible locally:
     showmount -e localhost

${clientPart}

Final state: /etc/exports exports ${p.exportDir} to ${p.network} and 127.0.0.1 with rw, sync and no_root_squash; nfs-server is active and enabled; firewalld allows nfs, mountd and rpc-bind; ${p.mountPoint} is mounted from 127.0.0.1:${p.exportDir} through the persistent ${p.mountMethod === "fstab" ? "fstab entry" : "autofs map"}.`;
  },
  setup(p) {
    const d = this.derived(p);
    return `local EXPORT_DIR=${q(p.exportDir)}
local MOUNT_POINT=${q(p.mountPoint)}
local PARENT_DIR=${q(d.parent)}
local MASTER_FILE=${q(d.masterFile)}
local MAP_FILE=${q(d.mapFile)}

ensure_pkg exportfs nfs-utils
ensure_pkg showmount nfs-utils
ensure_pkg mount.nfs nfs-utils

if mountpoint -q "$MOUNT_POINT" 2>/dev/null; then
  umount "$MOUNT_POINT" >/dev/null 2>&1 || umount -l "$MOUNT_POINT" >/dev/null 2>&1 || warn "Could not unmount old mount at $MOUNT_POINT"
fi
if [ -f /etc/fstab ]; then
  local TMP_FSTAB
  TMP_FSTAB="$(mktemp)"
  awk -v mp="$MOUNT_POINT" -v suffix=":$EXPORT_DIR" '
    /^[[:space:]]*#/ { print; next }
    NF >= 2 {
      if ($2 == mp) next
      n = length(suffix)
      if (length($1) >= n && substr($1, length($1) - n + 1) == suffix) next
    }
    { print }
  ' /etc/fstab > "$TMP_FSTAB" && cat "$TMP_FSTAB" > /etc/fstab
  rm -f "$TMP_FSTAB"
fi
rm -f "$MASTER_FILE" "$MAP_FILE"
mkdir -p "$PARENT_DIR" /etc/auto.master.d
if systemctl is-active --quiet autofs 2>/dev/null; then
  systemctl reload autofs >/dev/null 2>&1 || systemctl restart autofs >/dev/null 2>&1 || true
fi
if [ -f /etc/exports ]; then
  local TMP_EXPORTS
  TMP_EXPORTS="$(mktemp)"
  awk -v d="$EXPORT_DIR" '
    /^[[:space:]]*#/ { print; next }
    NF >= 1 { if ($1 == d) next }
    { print }
  ' /etc/exports > "$TMP_EXPORTS" && cat "$TMP_EXPORTS" > /etc/exports
  rm -f "$TMP_EXPORTS"
fi
rm -rf "$EXPORT_DIR"
mkdir -p "$EXPORT_DIR"
chmod 755 "$EXPORT_DIR"
local TOKEN="nfs-ok-@{RANDOM}-@{RANDOM}"
printf '%s\\n' "$TOKEN" > "$EXPORT_DIR/lab-proof.txt"
printf '%s\\n' "$TOKEN" > "$LAB_STATE_DIR/ch18.token"
chmod 644 "$EXPORT_DIR/lab-proof.txt"
if have exportfs; then exportfs -ra >/dev/null 2>&1 || true; fi
systemctl restart nfs-server >/dev/null 2>&1 || systemctl enable --now nfs-server >/dev/null 2>&1 || warn "Could not start nfs-server. Install nfs-utils and run: systemctl enable --now nfs-server"
if firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --remove-service=nfs --remove-service=mountd --remove-service=rpc-bind >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
fi
log "Reset NFS lab: cleared /etc/exports entries for $EXPORT_DIR, removed the old mount for $MOUNT_POINT, recreated $EXPORT_DIR with lab-proof.txt and closed nfs/mountd/rpc-bind in firewalld.";
log "Student must configure /etc/exports and the persistent ${p.mountMethod} mount at $MOUNT_POINT."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local EXPORT_DIR=${q(p.exportDir)}
local NETWORK=${q(p.network)}
local MOUNT_POINT=${q(p.mountPoint)}
local METHOD=${q(p.mountMethod)}
local PARENT_DIR=${q(d.parent)}
local KEY=${q(d.key)}
local TOKEN=""
[ -f "$LAB_STATE_DIR/ch18.token" ] && TOKEN="$(head -n 1 "$LAB_STATE_DIR/ch18.token" 2>/dev/null || true)"

if [ -d "$EXPORT_DIR" ]; then _ok "Export directory exists: $EXPORT_DIR"; else _bad "Export directory is missing: $EXPORT_DIR"; fi
local EXPORT_LINE
EXPORT_LINE="$(awk -v d="$EXPORT_DIR" '!/^[[:space:]]*#/ && NF >= 2 && $1 == d { print; exit }' /etc/exports 2>/dev/null || true)"
if [ -n "$EXPORT_LINE" ]; then _ok "/etc/exports has an active line for $EXPORT_DIR"; else _bad "/etc/exports has no active line for $EXPORT_DIR"; fi
if [ -n "$EXPORT_LINE" ]; then
  local MISSING=""
  printf '%s\\n' "$EXPORT_LINE" | grep -qF -- "$NETWORK" || MISSING="$MISSING $NETWORK"
  printf '%s\\n' "$EXPORT_LINE" | grep -qF -- "127.0.0.1" || MISSING="$MISSING 127.0.0.1"
  if [ -z "$MISSING" ]; then _ok "Export is shared with $NETWORK and 127.0.0.1"; else _bad "The /etc/exports line is missing client pattern(s):$MISSING"; fi
  if printf '%s\\n' "$EXPORT_LINE" | grep -Eq 'rw[^)]*sync|sync[^)]*rw' && printf '%s\\n' "$EXPORT_LINE" | grep -qF -- "no_root_squash"; then
    _ok "Export options include rw, sync and no_root_squash"
  else
    _bad "Export options must include rw, sync and no_root_squash"
  fi
fi
if have exportfs && exportfs -v 2>/dev/null | grep -F -- "$EXPORT_DIR" | grep -qF -- "no_root_squash"; then _ok "exportfs -v shows $EXPORT_DIR exported with no_root_squash"; else _bad "exportfs -v does not show $EXPORT_DIR exported (run: exportfs -r)"; fi
if systemctl is-active --quiet nfs-server 2>/dev/null; then _ok "nfs-server is active"; else _bad "nfs-server is not active (systemctl enable --now nfs-server)"; fi
if systemctl is-enabled --quiet nfs-server 2>/dev/null; then _ok "nfs-server is enabled at boot"; else _bad "nfs-server is not enabled (systemctl enable nfs-server)"; fi
if have showmount && showmount -e localhost 2>/dev/null | grep -qF -- "$EXPORT_DIR"; then _ok "showmount -e localhost lists $EXPORT_DIR"; else _bad "showmount -e localhost does not list $EXPORT_DIR"; fi
if firewall-cmd --state >/dev/null 2>&1; then
  local SVC SVC_MISSING=""
  for SVC in nfs mountd rpc-bind; do
    firewall-cmd --query-service="$SVC" >/dev/null 2>&1 || SVC_MISSING="$SVC_MISSING $SVC"
  done
  if [ -z "$SVC_MISSING" ]; then _ok "firewalld allows nfs, mountd and rpc-bind"; else _bad "firewalld is missing service(s):$SVC_MISSING (add them with --permanent, then --reload)"; fi
else
  _bad "firewalld is not running (systemctl enable --now firewalld)"
fi

if [ "$METHOD" = "fstab" ]; then
  local FSTAB_LINE
  FSTAB_LINE="$(awk -v mp="$MOUNT_POINT" '!/^[[:space:]]*#/ && NF >= 4 && $2 == mp { print; exit }' /etc/fstab 2>/dev/null || true)"
  if [ -n "$FSTAB_LINE" ]; then _ok "/etc/fstab has an active entry for $MOUNT_POINT"; else _bad "/etc/fstab has no active entry for $MOUNT_POINT"; fi
  if [ -n "$FSTAB_LINE" ]; then
    if printf '%s\\n' "$FSTAB_LINE" | awk '{print $1}' | grep -qE ":$EXPORT_DIR\\$"; then _ok "fstab source is an NFS export of $EXPORT_DIR"; else _bad "fstab source must be host:$EXPORT_DIR (found: $FSTAB_LINE)"; fi
    if printf '%s\\n' "$FSTAB_LINE" | awk '{print $3}' | grep -Eq '^nfs4?$'; then _ok "fstab file system type is NFS"; else _bad "fstab third field must be nfs or nfs4 (found: $FSTAB_LINE)"; fi
    if printf '%s\\n' "$FSTAB_LINE" | awk '{print $4}' | grep -qF -- "_netdev"; then _ok "fstab options include _netdev"; else _bad "fstab options must include _netdev so the mount waits for the network"; fi
  fi
else
  local MASTER_HIT="" MAP="" MASTER_FILE LINE
  for MASTER_FILE in /etc/auto.master /etc/auto.master.d/*.autofs; do
    [ -f "$MASTER_FILE" ] || continue
    LINE="$(awk -v p="$PARENT_DIR" '!/^[[:space:]]*#/ && NF >= 2 && $1 == p { print $2; exit }' "$MASTER_FILE" 2>/dev/null || true)"
    if [ -n "$LINE" ]; then MASTER_HIT="$MASTER_FILE"; MAP="$LINE"; break; fi
  done
  if [ -n "$MAP" ]; then _ok "autofs master entry found in $MASTER_HIT ($PARENT_DIR -> $MAP)"; else _bad "No autofs master entry maps $PARENT_DIR (add '$PARENT_DIR /etc/auto.nfs-lab' to /etc/auto.master.d/lab-nfs.autofs)"; fi
  if [ -n "$MAP" ] && [ -f "$MAP" ] && awk -v k="$KEY" '!/^[[:space:]]*#/ && $1 == k' "$MAP" | grep -qF -- ":$EXPORT_DIR"; then _ok "autofs map $MAP maps $KEY to :$EXPORT_DIR"; else _bad "autofs map does not map key $KEY to :$EXPORT_DIR"; fi
  if systemctl is-active --quiet autofs 2>/dev/null; then _ok "autofs is active"; else _bad "autofs is not active (systemctl enable --now autofs)"; fi
fi

timeout 8 ls "$MOUNT_POINT" >/dev/null 2>&1 || true
local MOUNT_INFO
MOUNT_INFO="$(findmnt -rn -o SOURCE,FSTYPE --mountpoint "$MOUNT_POINT" 2>/dev/null || true)"
if [ -n "$MOUNT_INFO" ] && printf '%s\\n' "$MOUNT_INFO" | awk '{print $1}' | grep -qF -- ":$EXPORT_DIR" && printf '%s\\n' "$MOUNT_INFO" | awk '{print $2}' | grep -Eq '^nfs4?$'; then
  _ok "$MOUNT_POINT is mounted from the NFS export $EXPORT_DIR"
else
  _bad "$MOUNT_POINT is not mounted from NFS export $EXPORT_DIR (found: '\${MOUNT_INFO:-nothing}'). For fstab run mount -a; for autofs restart autofs and access the path."
fi
if [ -n "$TOKEN" ] && [ -f "$MOUNT_POINT/lab-proof.txt" ] && [ "$(head -n 1 "$MOUNT_POINT/lab-proof.txt" 2>/dev/null || true)" = "$TOKEN" ]; then
  _ok "Mounted export shows the server proof file lab-proof.txt"
else
  _bad "Could not read the expected proof file $MOUNT_POINT/lab-proof.txt from the mounted export"
fi`;
  },
};

// ============================================================================
// CHAPTER 19 — Root account rescue, root SSH login and GRUB menu timeout
// ============================================================================
const ch19 = {
  id: "ch19-troubleshooting",
  day: 4,
  chapters: [19],
  title: "Recover a locked root account and root SSH login, then make GRUB visible",
  summary:
    "The root password is locked, PermitRootLogin is no, and the GRUB menu is hidden with timeout 0. Reset root from the console with rd.break, allow root SSH login, and set GRUB_TIMEOUT to 5 plus regenerate grub.cfg.",
  tags: ["GRUB", "rd.break", "passwd root", "PermitRootLogin", "sshd -T", "grub2-mkconfig"],
  params: [
    T("newPassword", "New root password to set", "redhat", {
      validate: (v) => (/^[^\s'"]{6,64}$/.test(v) ? "" : "Use 6–64 characters with no spaces or quotes."),
    }),
    N("grubTimeout", "Visible GRUB menu timeout (seconds)", 5, { min: 1, max: 60, step: 1 }),
  ],
  randomize(rng) {
    return {
      newPassword: pick(rng, ["redhat", "rhel10lab", "ex200pass", "labreset"]),
      grubTimeout: pick(rng, [3, 5, 7, 10]),
    };
  },
  prompt(p) {
    return `Recover this RHEL 10 VM from the console. The root password is LOCKED, root SSH login is disabled, and the GRUB menu is hidden with timeout 0.

You need access to the VM console (not only SSH) for step 1.

1. Reset the root password from the GRUB console:
   a. Reboot the VM, interrupt the boot menu and press e on the kernel entry.
   b. Find the line that starts with "linux" and append this at the end of that line:
        rd.break
      (Alternative: replace "ro" with "rw init=/bin/bash".)
   c. Boot the edited entry with Ctrl+X.
   d. In the emergency shell run:
        mount -o remount,rw /sysroot
        chroot /sysroot
        passwd root
      Enter this new root password when prompted: ${p.newPassword}
        touch /.autorelabel
        exit
        exit
      The system reboots and SELinux relabels files (this can take a few minutes).
2. After the reboot, log in as root with the new password and allow root SSH login:
     vi /etc/ssh/sshd_config
   Set (or add) this active line:
     PermitRootLogin yes
   Check for drop-in overrides so none of them sets "PermitRootLogin no":
     grep -rn PermitRootLogin /etc/ssh/sshd_config /etc/ssh/sshd_config.d/
   Validate and apply:
     sshd -t
     sshd -T | grep -i permitrootlogin
     systemctl restart sshd
   The sshd -T output must show: permitrootlogin yes
3. Make the GRUB menu visible for ${p.grubTimeout} seconds:
     vi /etc/default/grub
   Set this active line and remove the hidden style:
     GRUB_TIMEOUT=${p.grubTimeout}
     GRUB_TIMEOUT_STYLE=menu
   Regenerate the GRUB configuration (use the file that exists on this VM; UEFI uses the EFI path):
     grub2-mkconfig -o /boot/grub2/grub.cfg
     # or on UEFI:
     grub2-mkconfig -o /boot/efi/EFI/redhat/grub.cfg
   Confirm the generated file contains: set timeout=${p.grubTimeout}
     grep -E "^[[:space:]]*set[[:space:]]+timeout=" /boot/grub2/grub.cfg /boot/efi/EFI/redhat/grub.cfg 2>/dev/null
4. With a real reboot the GRUB menu now shows for ${p.grubTimeout} seconds, root can log in on the console with the new password, and sshd allows "ssh root@localhost".

Notes
- RHEL 10 stores the password as a yescrypt hash. The verifier checks the hash with Python crypt or Perl crypt.
- Do not lock yourself out again: confirm "PermitRootLogin yes" with sshd -T before you close the console.`;
  },
  setup(p) {
    return `local SSH_CONF="/etc/ssh/sshd_config"
local BACKUP_DIR="$LAB_STATE_DIR/backups"
local GRUB_DEFAULTS="/etc/default/grub"
mkdir -p "$BACKUP_DIR/sshd-dropins"

# --- 1. Lock the root password ------------------------------------------------
if passwd -l root >/dev/null 2>&1; then
  log "Root password is now LOCKED."
else
  warn "Could not lock the root password on this system."
fi

# --- 2. Disable root SSH login in the main config and in every drop-in --------
if [ -f "$SSH_CONF" ]; then
  if [ ! -f "$BACKUP_DIR/sshd_config.orig" ]; then cp -a "$SSH_CONF" "$BACKUP_DIR/sshd_config.orig" || warn "Could not back up $SSH_CONF"; fi
  if [ -f "$BACKUP_DIR/sshd_config.orig" ]; then cp -a "$BACKUP_DIR/sshd_config.orig" "$SSH_CONF" || warn "Could not restore $SSH_CONF"; fi
  local TMP_SSH
  TMP_SSH="$(mktemp)"
  awk '
    tolower($1) == "permitrootlogin" && $0 !~ /^[[:space:]]*#/ { print "# (lab baseline) " $0; next }
    { print }
  ' "$SSH_CONF" > "$TMP_SSH" && cat "$TMP_SSH" > "$SSH_CONF"
  printf '\\nPermitRootLogin no\\n' >> "$SSH_CONF"
  rm -f "$TMP_SSH"
else
  warn "$SSH_CONF not found. Install openssh-server before the lab."
fi
local DROPIN
for DROPIN in /etc/ssh/sshd_config.d/*.conf; do
  [ -f "$DROPIN" ] || continue
  local DROPIN_NAME
  DROPIN_NAME="$(basename "$DROPIN")"
  if [ ! -f "$BACKUP_DIR/sshd-dropins/$DROPIN_NAME" ]; then cp -a "$DROPIN" "$BACKUP_DIR/sshd-dropins/$DROPIN_NAME" 2>/dev/null || true; fi
  local TMP_DROP
  TMP_DROP="$(mktemp)"
  awk '
    tolower($1) == "permitrootlogin" && $0 !~ /^[[:space:]]*#/ { print "# (lab baseline) " $0; next }
    { print }
  ' "$DROPIN" > "$TMP_DROP" && cat "$TMP_DROP" > "$DROPIN"
  rm -f "$TMP_DROP"
done
if have sshd && sshd -t >/dev/null 2>&1; then
  systemctl restart sshd >/dev/null 2>&1 || systemctl reload sshd >/dev/null 2>&1 || warn "Could not restart sshd; restart it before testing root SSH login."
else
  warn "sshd is missing or its configuration test failed during setup; check /etc/ssh/sshd_config."
fi

# --- 3. Hide the GRUB menu with timeout 0 -------------------------------------
if [ -f "$GRUB_DEFAULTS" ]; then
  if [ ! -f "$BACKUP_DIR/grub.orig" ]; then cp -a "$GRUB_DEFAULTS" "$BACKUP_DIR/grub.orig" || warn "Could not back up $GRUB_DEFAULTS"; fi
  if [ -f "$BACKUP_DIR/grub.orig" ]; then cp -a "$BACKUP_DIR/grub.orig" "$GRUB_DEFAULTS" || warn "Could not restore $GRUB_DEFAULTS"; fi
  if grep -Eq '^[[:space:]]*GRUB_TIMEOUT=' "$GRUB_DEFAULTS"; then
    sed -i -E 's/^[[:space:]]*GRUB_TIMEOUT=.*/GRUB_TIMEOUT=0/' "$GRUB_DEFAULTS"
  else
    printf '\\nGRUB_TIMEOUT=0\\n' >> "$GRUB_DEFAULTS"
  fi
  if grep -Eq '^[[:space:]]*GRUB_TIMEOUT_STYLE=' "$GRUB_DEFAULTS"; then
    sed -i -E 's/^[[:space:]]*GRUB_TIMEOUT_STYLE=.*/GRUB_TIMEOUT_STYLE=hidden/' "$GRUB_DEFAULTS"
  else
    printf 'GRUB_TIMEOUT_STYLE=hidden\\n' >> "$GRUB_DEFAULTS"
  fi
  local GRUB_FILE="/boot/grub2/grub.cfg"
  if [ -d /sys/firmware/efi ]; then GRUB_FILE="/boot/efi/EFI/redhat/grub.cfg"; fi
  if have grub2-mkconfig; then
    grub2-mkconfig -o "$GRUB_FILE" >/dev/null 2>&1 || warn "grub2-mkconfig could not write $GRUB_FILE"
  else
    warn "grub2-mkconfig not found; the GRUB menu timeout was not regenerated."
  fi
else
  warn "$GRUB_DEFAULTS not found; this VM does not use GRUB2 defaults."
fi
log "LAB RESET: root password is LOCKED, PermitRootLogin is disabled in the main config and drop-ins, GRUB_TIMEOUT=0 and the GRUB menu is hidden (originals in $BACKUP_DIR)."
warn "The student must recover root from the VM CONSOLE: reboot, edit GRUB, append rd.break, remount /sysroot rw, chroot /sysroot, passwd root, touch /.autorelabel, then reboot."
warn "After that: set PermitRootLogin yes in /etc/ssh/sshd_config, set GRUB_TIMEOUT=${p.grubTimeout} with GRUB_TIMEOUT_STYLE=menu or the hidden line removed, and run grub2-mkconfig."`;
  },
  verify(p) {
    return `local NEW_PASSWORD=${q(p.newPassword)}
local GRUB_TIMEOUT=${q(p.grubTimeout)}

# --- Root password ------------------------------------------------------------
local ROOT_HASH
ROOT_HASH="$(getent shadow root 2>/dev/null | cut -d: -f2)"
if [ -z "$ROOT_HASH" ]; then
  _bad "Could not read the root password hash from /etc/shadow"
else
  local LOCKED=0
  case "$ROOT_HASH" in
    \\!*|\\**) LOCKED=1 ;;
  esac
  if [ "$LOCKED" -eq 1 ]; then
    _bad "The root password is still locked (hash starts with ! or *). Reset it from the console with rd.break."
  else
    local PW_TOOL="" PW_OK=0
    if have python3 && python3 -c 'import crypt' >/dev/null 2>&1; then
      PW_TOOL="python3"
      if python3 - "$NEW_PASSWORD" "$ROOT_HASH" >/dev/null 2>&1 <<'PY'
import sys, crypt
pw, hashed = sys.argv[1], sys.argv[2]
try:
    ok = crypt.crypt(pw, hashed) == hashed
except Exception:
    ok = False
sys.exit(0 if ok else 1)
PY
      then PW_OK=1; fi
    elif have perl; then
      PW_TOOL="perl"
      if perl -e 'exit(crypt($ARGV[0], $ARGV[1]) eq $ARGV[1] ? 0 : 1)' "$NEW_PASSWORD" "$ROOT_HASH" >/dev/null 2>&1; then PW_OK=1; fi
    fi
    if [ -n "$PW_TOOL" ]; then
      if [ "$PW_OK" -eq 1 ]; then _ok "Root password is unlocked and matches the required new password"; else _bad "Root password does not match the required password '${p.newPassword}'"; fi
    else
      _manual "Root password hash is set and unlocked, but neither python3 crypt nor perl is available to verify the password itself."
    fi
  fi
fi

# --- Root SSH login -----------------------------------------------------------
local EFFECTIVE
EFFECTIVE="$(sshd -T 2>/dev/null | awk 'tolower($1) == "permitrootlogin" { print tolower($2); exit }')"
if [ "$EFFECTIVE" = "yes" ]; then _ok "Effective sshd configuration allows root login (permitrootlogin yes)"; else _bad "Effective PermitRootLogin is '\${EFFECTIVE:-unknown}' (set PermitRootLogin yes in /etc/ssh/sshd_config and check sshd_config.d)"; fi
if grep -Eq '^[[:space:]]*PermitRootLogin[[:space:]]+yes([[:space:]]|$)' /etc/ssh/sshd_config 2>/dev/null; then _ok "/etc/ssh/sshd_config has an active PermitRootLogin yes line"; else _bad "/etc/ssh/sshd_config needs an active 'PermitRootLogin yes' line"; fi
if sshd -t >/dev/null 2>&1; then _ok "sshd -t reports no configuration errors"; else _bad "sshd -t reports a configuration error"; fi

# --- GRUB menu ----------------------------------------------------------------
local GRUB_VAL
GRUB_VAL="$(awk -F= '/^[[:space:]]*GRUB_TIMEOUT=/ { v=$2; gsub(/[[:space:]]/, "", v); print v; exit }' /etc/default/grub 2>/dev/null || true)"
if [ "$GRUB_VAL" = "$GRUB_TIMEOUT" ]; then _ok "/etc/default/grub sets GRUB_TIMEOUT=$GRUB_TIMEOUT"; else _bad "GRUB_TIMEOUT in /etc/default/grub is '\${GRUB_VAL:-unset}', expected $GRUB_TIMEOUT"; fi
if grep -Eq '^[[:space:]]*GRUB_TIMEOUT_STYLE=hidden([[:space:]]|$)' /etc/default/grub 2>/dev/null; then
  _bad "GRUB_TIMEOUT_STYLE=hidden is still active in /etc/default/grub (remove it or set menu)"
else
  _ok "GRUB menu is not hidden in /etc/default/grub"
fi
local GRUB_CFG_FOUND=0 GC
for GC in /boot/grub2/grub.cfg /boot/efi/EFI/redhat/grub.cfg; do
  [ -f "$GC" ] || continue
  GRUB_CFG_FOUND=1
  if grep -Eq "^[[:space:]]*set[[:space:]]+timeout=$GRUB_TIMEOUT([[:space:]]|$)" "$GC"; then _ok "$GC contains set timeout=$GRUB_TIMEOUT"; else _bad "$GC does not contain 'set timeout=$GRUB_TIMEOUT' (run grub2-mkconfig -o $GC)"; fi
done
if [ "$GRUB_CFG_FOUND" -eq 0 ]; then _manual "No GRUB configuration file was found at /boot/grub2/grub.cfg or the EFI path; confirm grub2-mkconfig output on the VM."; fi
_manual "A real console reboot can show the GRUB menu and allow root login; the verifier grades the saved configuration and the password hash."`;
  },
};

// ============================================================================
// CHAPTER 20 — logger and journalctl priority filter
// ============================================================================
const ch20Logger = {
  id: "ch20-logger",
  day: 5,
  chapters: [20],
  title: "Send a priority err message with logger and find it in the journal",
  summary:
    "Send an error message to the user facility with logger -p user.err, then filter the journal by priority and time to confirm the entry.",
  tags: ["logger", "journalctl", "priority", "/var/log/messages"],
  params: [
    T("message", "Message to log", "Test error message", {
      wide: true,
      validate: (v) => (/^[A-Za-z0-9 ,._:@#!+/=-]{3,120}$/.test(v) && v.trim() ? "" : "Use 3–120 characters: letters, digits, spaces and , . _ : @ # ! + / = - (no quotes)."),
    }),
  ],
  randomize(rng) {
    return { message: `Test error message ${randDigits(rng, 3)}` };
  },
  prompt(p) {
    return `Write a log entry and verify how the journal filters it.

1. Send this message to rsyslog with the user facility at priority err:
     logger -p user.err "${p.message}"
2. Display only priority err (and more severe) messages from the last hour, with timestamps, and find your message:
     journalctl -p err --since "-1 hour"
3. Also display the last few lines of the classic user-facility log file that rsyslog writes on RHEL 10:
     tail -n 5 /var/log/messages
4. Explain in one sentence which journalctl option filtered the priority and which option limited the time window.

Notes
- journalctl -p err shows priorities 0 (emerg) to 3 (err).
- The exact message text must appear in the journal output.`;
  },
  setup() {
    return `if systemctl is-active --quiet rsyslog 2>/dev/null; then :; else
  systemctl enable --now rsyslog >/dev/null 2>&1 || warn "rsyslog is not active; start it with: systemctl enable --now rsyslog"
fi
log "Logger task needs no baseline reset: journal entries stay in the journal. Send a priority err message with logger and filter it with journalctl -p err --since \\"-1 hour\\"."`;
  },
  verify(p) {
    return `local MESSAGE=${q(p.message)}

if systemctl is-active --quiet rsyslog 2>/dev/null; then _ok "rsyslog is active"; else _bad "rsyslog is not active (systemctl enable --now rsyslog)"; fi
if have logger; then _ok "logger command is available"; else _bad "logger command is not available"; fi
local HITS
HITS="$(journalctl -p err --since "-2 hours" --no-pager -o cat 2>/dev/null | grep -cF -- "$MESSAGE" || true)"
if [ "\${HITS:-0}" -ge 1 ]; then
  _ok "journal has a priority err message containing \\"$MESSAGE\\" (journalctl -p err --since \\"-1 hour\\")"
else
  _bad "No priority err journal message contains \\"$MESSAGE\\" in the last 2 hours. Run: logger -p user.err \\"$MESSAGE\\""
fi
_manual "Read the explanation: -p err filters priorities 0-3 and --since \\"-1 hour\\" limits the time window. Check /var/log/messages for the classic user-facility log."`;
  },
};

// ============================================================================
// CHAPTER 20 — rsyslog central log server for remote messages
// ============================================================================
const ch20Rsyslog = {
  id: "ch20-rsyslog",
  day: 5,
  chapters: [20],
  title: "rsyslog remote log server with imudp, imtcp and per-host logs",
  summary:
    "Enable UDP and TCP inputs on port 514, store remote messages in /var/log/remote/%HOSTNAME%/%PROGRAMNAME%.log with a dynaFile rule, validate the config and test over loopback.",
  tags: ["rsyslog", "imudp", "imtcp", "omfile", "dynaFile", "514"],
  params: [
    N("port", "Syslog port", 514, { min: 1, max: 65535, step: 1, validate: validPort }),
    T("remoteDir", "Directory for remote logs", "/var/log/remote", { wide: true, validate: validateSafePath }),
  ],
  randomize(rng) {
    return {
      port: pick(rng, [514, 5514, 5140]),
      remoteDir: pick(rng, ["/var/log/remote", `/var/log/central-${randDigits(rng, 2)}`]),
    };
  },
  derived(p) {
    return { templatePath: `${p.remoteDir}/%HOSTNAME%/%PROGRAMNAME%.log` };
  },
  prompt(p) {
    const d = this.derived(p);
    return `Configure rsyslog on this RHEL 10 VM as a central log server for remote hosts, then prove it works with loopback tests.

1. Add this configuration to /etc/rsyslog.conf (for example at the top, after the existing modules; keep the existing content):
     # Remote log inputs
     module(load="imudp")
     input(type="imudp" port="${p.port}")
     module(load="imtcp")
     input(type="imtcp" port="${p.port}")

     # Store remote messages per host and program
     template(name="RemoteLogs" type="string" string="${d.templatePath}")
     if ($inputname == "imudp" or $inputname == "imtcp") then {
         action(type="omfile" dynaFile="RemoteLogs")
     }
2. Create the remote log directory:
     mkdir -p ${p.remoteDir}
     chmod 755 ${p.remoteDir}
3. Validate the configuration, restart rsyslog and confirm the listeners:
     rsyslogd -N1
     systemctl restart rsyslog
     systemctl is-active rsyslog
     ss -tulnp | grep ${p.port}
   You must see listeners for UDP and TCP on port ${p.port}.
4. Send two test messages from this same VM (loopback) and check that they were stored:
     logger -n 127.0.0.1 -P ${p.port} -d -p user.err "udp test message"
     logger -n 127.0.0.1 -P ${p.port} -T -p user.err "tcp test message"
     sleep 2
     find ${p.remoteDir} -type f
     grep -r "test message" ${p.remoteDir}
   Both messages must appear in log files named like ${d.templatePath}, where %HOSTNAME% is this machine's hostname and %PROGRAMNAME% is the program (for example logger).

Notes
- The rule uses $inputname so it matches only messages that arrive through the imudp or imtcp inputs, not local log messages.
- On the exam, also open port ${p.port} in firewalld if other machines must send logs to this server.`;
  },
  setup(p) {
    return `local CONF="/etc/rsyslog.conf"
local BACKUP="$LAB_STATE_DIR/backups/rsyslog.conf.orig"
local REMOTE_DIR=${q(p.remoteDir)}

ensure_pkg rsyslogd rsyslog
mkdir -p "$LAB_STATE_DIR/backups"
if [ -f "$CONF" ]; then
  if [ ! -f "$BACKUP" ]; then cp -a "$CONF" "$BACKUP" || warn "Could not back up $CONF"; fi
  if [ -f "$BACKUP" ]; then cp -a "$BACKUP" "$CONF" || warn "Could not restore $CONF from backup"; fi
else
  warn "$CONF not found. Install rsyslog before the lab."
fi
rm -rf "$REMOTE_DIR"
systemctl restart rsyslog >/dev/null 2>&1 || systemctl enable --now rsyslog >/dev/null 2>&1 || warn "Could not restart rsyslog"
log "Restored /etc/rsyslog.conf from backup, removed $REMOTE_DIR and restarted rsyslog (baseline: no remote inputs).";
log "Student must add imudp/imtcp on port ${p.port}, the template ${p.remoteDir}/%HOSTNAME%/%PROGRAMNAME%.log, the omfile rule, then restart rsyslog.";
log "Note: extra files that the student added under /etc/rsyslog.d are not removed by this setup."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local PORT=${q(p.port)}
local REMOTE_DIR=${q(p.remoteDir)}
local TEMPLATE_PATH=${q(d.templatePath)}

local CONFIG_ALL=""
CONFIG_ALL="$(cat /etc/rsyslog.conf /etc/rsyslog.d/*.conf 2>/dev/null || true)"
local ACTIVE_CFG
ACTIVE_CFG="$(printf '%s\\n' "$CONFIG_ALL" | grep -vE '^[[:space:]]*#')"

if printf '%s\\n' "$ACTIVE_CFG" | grep -Eq 'module[[:space:]]*\\([[:space:]]*load[[:space:]]*=[[:space:]]*"imudp"' && printf '%s\\n' "$ACTIVE_CFG" | grep -E 'input[[:space:]]*\\(' | grep -qE 'type[[:space:]]*=[[:space:]]*"imudp"' && printf '%s\\n' "$ACTIVE_CFG" | grep -E 'input[[:space:]]*\\(' | grep -E 'type[[:space:]]*=[[:space:]]*"imudp"' | grep -qE "port[[:space:]]*=[[:space:]]*\\"?$PORT\\"?"; then
  _ok "rsyslog loads imudp and listens on UDP port $PORT"
else
  _bad "rsyslog configuration is missing module(load=\\"imudp\\") and input(type=\\"imudp\\" port=\\"$PORT\\")"
fi
if printf '%s\\n' "$ACTIVE_CFG" | grep -Eq 'module[[:space:]]*\\([[:space:]]*load[[:space:]]*=[[:space:]]*"imtcp"' && printf '%s\\n' "$ACTIVE_CFG" | grep -E 'input[[:space:]]*\\(' | grep -qE 'type[[:space:]]*=[[:space:]]*"imtcp"' && printf '%s\\n' "$ACTIVE_CFG" | grep -E 'input[[:space:]]*\\(' | grep -E 'type[[:space:]]*=[[:space:]]*"imtcp"' | grep -qE "port[[:space:]]*=[[:space:]]*\\"?$PORT\\"?"; then
  _ok "rsyslog loads imtcp and listens on TCP port $PORT"
else
  _bad "rsyslog configuration is missing module(load=\\"imtcp\\") and input(type=\\"imtcp\\" port=\\"$PORT\\")"
fi
if printf '%s\\n' "$ACTIVE_CFG" | grep -qF -- "$TEMPLATE_PATH" && printf '%s\\n' "$ACTIVE_CFG" | grep -qE 'dynaFile[[:space:]]*='; then
  _ok "Template stores messages at $TEMPLATE_PATH through dynaFile"
else
  _bad "Missing the template string $TEMPLATE_PATH or the action(type=\\"omfile\\" dynaFile=...) rule"
fi
if printf '%s\\n' "$ACTIVE_CFG" | grep -E '\\$inputname' | grep -qE 'imudp|imtcp'; then
  _ok "Rule is limited to remote inputs with \\$inputname (imudp / imtcp)"
else
  _bad "Rule must be limited to remote inputs with: if (\\$inputname == \\"imudp\\" or \\$inputname == \\"imtcp\\")"
fi
if have rsyslogd && rsyslogd -N1 >/dev/null 2>&1; then _ok "rsyslogd -N1 reports no configuration errors"; else _bad "rsyslogd -N1 reports a configuration error: $(rsyslogd -N1 2>&1 | tail -n 1)"; fi
if systemctl is-active --quiet rsyslog 2>/dev/null; then _ok "rsyslog service is active"; else _bad "rsyslog service is not active (systemctl restart rsyslog)"; fi
if ss -lun 2>/dev/null | grep -Eq "[:.]$PORT[[:space:]]"; then _ok "UDP port $PORT is listening"; else _bad "No UDP listener on port $PORT (check systemctl restart rsyslog)"; fi
if ss -ltn 2>/dev/null | grep -Eq "[:.]$PORT[[:space:]]"; then _ok "TCP port $PORT is listening"; else _bad "No TCP listener on port $PORT"; fi
if [ -d "$REMOTE_DIR" ]; then _ok "Remote log directory exists: $REMOTE_DIR"; else _bad "Remote log directory is missing: $REMOTE_DIR"; fi
if [ -d "$REMOTE_DIR" ] && [ -r "$REMOTE_DIR" ]; then _ok "Remote log directory is readable"; else _bad "Remote log directory $REMOTE_DIR is not readable"; fi

local MARK="rhcsa-verify-$(date +%s)-$RANDOM"
logger -n 127.0.0.1 -P "$PORT" -d -p user.err "$MARK-udp" >/dev/null 2>&1 || logger -n 127.0.0.1 -P "$PORT" -p user.err "$MARK-udp" >/dev/null 2>&1 || true
logger -n 127.0.0.1 -P "$PORT" -T -p user.err "$MARK-tcp" >/dev/null 2>&1 || true
sleep 2
if grep -rqsF -- "$MARK-udp" "$REMOTE_DIR" 2>/dev/null; then
  _ok "UDP test message was stored under $REMOTE_DIR"
else
  _bad "UDP test message was not stored under $REMOTE_DIR (check imudp, port $PORT and the rule)"
fi
if grep -rqsF -- "$MARK-tcp" "$REMOTE_DIR" 2>/dev/null; then
  _ok "TCP test message was stored under $REMOTE_DIR"
else
  _bad "TCP test message was not stored under $REMOTE_DIR (check imtcp, port $PORT and the rule)"
fi
local STORED
STORED="$(find "$REMOTE_DIR" -type f -name '*.log' 2>/dev/null | head -n 1 || true)"
if [ -n "$STORED" ]; then
  _ok "Remote messages are stored in per-host/per-program .log files (for example \${STORED#$REMOTE_DIR/})"
else
  _bad "No .log files found under $REMOTE_DIR; expected \${TEMPLATE_PATH}"
fi`;
  },
};

// ============================================================================
// CHAPTER 21 — Process and job control plus tuned profile
// ============================================================================
const ch21 = {
  id: "ch21-processes",
  day: 5,
  chapters: [21],
  title: "Job control, signals and the tuned powersave profile",
  summary:
    "Control a background sleep job with fg, Ctrl+Z, bg, jobs and kill, then switch the tuned profile from balanced to powersave and confirm both the profile and the tuned service.",
  tags: ["jobs", "fg", "bg", "kill", "tuned-adm", "tuned"],
  params: [
    S("profile", "Target tuned profile", "powersave", [
      { value: "powersave", label: "powersave" },
      { value: "throughput-performance", label: "throughput-performance" },
      { value: "balanced", label: "balanced" },
      { value: "virtual-guest", label: "virtual-guest" },
      { value: "latency-performance", label: "latency-performance" },
    ]),
    S("baselineProfile", "Baseline profile before the task", "balanced", [
      { value: "balanced", label: "balanced" },
      { value: "virtual-guest", label: "virtual-guest" },
      { value: "throughput-performance", label: "throughput-performance" },
    ]),
    N("sleepSeconds", "Seconds for the sleep process", 300, { min: 30, max: 3600, step: 1 }),
  ],
  randomize(rng) {
    const profile = pick(rng, ["powersave", "throughput-performance", "latency-performance"]);
    const baseline = pick(rng, ["balanced", "virtual-guest"]);
    return { profile, baselineProfile: baseline, sleepSeconds: pick(rng, [180, 240, 300, 600]) };
  },
  prompt(p) {
    return `Practise process and job control and change the tuned profile on this RHEL 10 VM.

Part A — job control and signals (type these yourself in one shell)
1. Start a long-running background process and list jobs:
     sleep ${p.sleepSeconds} &
     jobs
2. Bring the job to the foreground, suspend it with Ctrl+Z, then resume it in the background:
     fg
     # press Ctrl+Z
     bg
     jobs
3. Find the process and terminate it with the default SIGTERM signal (15):
     pgrep -a sleep
     kill <PID>
     pgrep -a sleep
   If it is still running, send SIGKILL: kill -9 <PID>. Confirm it is gone with pgrep -a sleep.
4. Optional: show processes with ps aux --sort=-%cpu | head, or start top and press q to quit.

Part B — switch the tuned profile
5. Show the current profile and service state:
     tuned-adm active
     systemctl is-active tuned
6. Switch from the baseline profile ${p.baselineProfile} to ${p.profile}:
     tuned-adm profile ${p.profile}
     tuned-adm active
   The output must show: Current active profile: ${p.profile}
7. Make sure tuned is enabled and active:
     systemctl enable --now tuned

Final state: tuned-adm active reports ${p.profile} and the tuned service is active. The job-control steps are practical steps that cannot be graded after the process is killed.`;
  },
  setup(p) {
    return `local PROFILE=${q(p.profile)}
local BASELINE=${q(p.baselineProfile)}

ensure_pkg tuned tuned
ensure_pkg tuned-adm tuned
systemctl enable --now tuned >/dev/null 2>&1 || warn "Could not start tuned. Install it with: dnf install -y tuned"
if have tuned-adm; then
  tuned-adm profile "$BASELINE" >/dev/null 2>&1 || warn "Could not set baseline tuned profile $BASELINE (available profiles: $(tuned-adm list 2>/dev/null | tr '\\n' ' '))"
else
  warn "tuned-adm is not available; the task needs the tuned package."
fi
log "Baseline: tuned profile set to $BASELINE (target for the student: $PROFILE). Job-control steps are manual and leave no state."`;
  },
  verify(p) {
    return `local PROFILE=${q(p.profile)}

if systemctl is-active --quiet tuned 2>/dev/null; then _ok "tuned service is active"; else _bad "tuned service is not active (systemctl enable --now tuned)"; fi
if systemctl is-enabled --quiet tuned 2>/dev/null; then _ok "tuned service is enabled at boot"; else _bad "tuned service is not enabled (systemctl enable tuned)"; fi
if have tuned-adm; then
  local ACTIVE
  ACTIVE="$(tuned-adm active 2>/dev/null || true)"
  if printf '%s\\n' "$ACTIVE" | grep -qF -- "Current active profile: $PROFILE"; then
    _ok "tuned active profile is $PROFILE"
  else
    _bad "tuned active profile is not $PROFILE (found: '\${ACTIVE:-nothing}'); run: tuned-adm profile $PROFILE"
  fi
else
  _bad "tuned-adm command is not available (dnf install -y tuned)"
fi
if have pgrep && have ps; then _ok "Process tools (ps, pgrep) are available"; else _bad "Process tools ps/pgrep are missing"; fi
_manual "Job control (sleep &, jobs, fg, Ctrl+Z, bg, kill) is a manual exercise and leaves no state to grade. Confirm you completed all steps in the task sheet."`;
  },
};

// ============================================================================
// CHAPTER 22 — Static hostname and nmcli manual IPv4 connection
// ============================================================================
const ch22 = {
  id: "ch22-network",
  day: 5,
  chapters: [22],
  title: "Static hostname and NetworkManager manual IPv4 profile redhat",
  summary:
    "Set the static hostname to redhat.lab.example.com and create an nmcli Ethernet profile named redhat with manual IPv4 address 172.25.250.20/24, gateway and DNS 172.25.250.254, then activate it.",
  tags: ["hostnamectl", "nmcli", "IPv4", "gateway", "DNS"],
  params: [
    T("hostname", "Static hostname", "redhat.lab.example.com", { wide: true, validate: validateHostname }),
    T("connName", "Connection profile name", "redhat", { validate: validateConnName }),
    T("ip", "IPv4 address", "172.25.250.20", { validate: validateIpv4 }),
    N("prefix", "IPv4 prefix length", 24, { min: 8, max: 30, step: 1 }),
    T("gateway", "Default gateway", "172.25.250.254", { validate: validateIpv4 }),
    T("dns", "DNS server", "172.25.250.254", { validate: validateIpv4 }),
    T("interface", "Ethernet interface (optional)", "", {
      wide: true,
      help: "Leave empty to let the student choose the Ethernet interface from nmcli device status.",
      validate: (v) => (v === "" || /^[A-Za-z0-9_.:-]{1,15}$/.test(v) ? "" : "Use an interface name such as ens160, or leave empty."),
    }),
  ],
  randomize(rng) {
    const last = rngInt(10, 240);
    return {
      hostname: pick(rng, ["redhat.lab.example.com", "workstation.lab.example.com", "server.lab.example.com"]),
      connName: pick(rng, ["redhat", "lab", "static"]),
      ip: `172.25.250.${last}`,
      prefix: 24,
      gateway: "172.25.250.254",
      dns: "172.25.250.254",
      interface: "",
    };
  },
  derived(p) {
    return { cidr: `${p.ip}/${p.prefix}` };
  },
  prompt(p) {
    const d = this.derived(p);
    const iface = p.interface || "<IFACE>";
    const ifaceNote = p.interface
      ? `For this task the Ethernet interface is ${p.interface}. The command in step 3 is:
     nmcli connection add type ethernet con-name ${p.connName} ifname ${p.interface} ipv4.method manual ipv4.addresses ${d.cidr} ipv4.gateway ${p.gateway} ipv4.dns ${p.dns} connection.autoconnect yes`
      : "In step 3 replace <IFACE> with the real Ethernet interface name from: nmcli device status (for example ens160).";
    return `Configure networking with nmcli on this RHEL 10 VM. Work as root and do not edit files under /etc/sysconfig/network-scripts; use nmcli and hostnamectl.

1. Set the static hostname to ${p.hostname}:
     hostnamectl set-hostname ${p.hostname}
     hostnamectl
     hostname
2. Find the Ethernet interface name:
     nmcli device status
${ifaceNote}
3. Create a NEW NetworkManager connection profile; do not modify an existing one:
     nmcli connection add type ethernet con-name ${p.connName} ifname ${iface} ipv4.method manual ipv4.addresses ${d.cidr} ipv4.gateway ${p.gateway} ipv4.dns ${p.dns} connection.autoconnect yes
4. Activate the profile and confirm its settings:
     nmcli connection up ${p.connName}
     nmcli connection show ${p.connName}
     nmcli device status
     ip -4 addr show
5. Test connectivity to the gateway (it may not respond in the lab; the command should at least show the configured address):
     ping -c 2 ${p.gateway}

Final state: hostname is ${p.hostname}; connection ${p.connName} exists, is active, uses ipv4.method manual, address ${d.cidr}, gateway ${p.gateway}, DNS ${p.dns}, and autoconnect yes.`;
  },
  setup(p) {
    return `local CONN=${q(p.connName)}
local TARGET_HOST=${q(p.hostname)}

if have nmcli; then
  nmcli connection delete "$CONN" >/dev/null 2>&1 || true
  nmcli connection down "$CONN" >/dev/null 2>&1 || true
else
  warn "nmcli (NetworkManager) is not available on this VM."
fi
if [ "$(hostname 2>/dev/null || true)" = "$TARGET_HOST" ]; then
  hostnamectl set-hostname "workstation.lab.example.com" >/dev/null 2>&1 || true
fi
if [ "$(hostname 2>/dev/null || true)" = "$TARGET_HOST" ]; then
  hostnamectl set-hostname "workstation1.lab.example.com" >/dev/null 2>&1 || true
fi
log "Removed old NetworkManager connection $CONN (if any) and made sure the current hostname is not $TARGET_HOST.";
log "Student must set hostname $TARGET_HOST and create and activate the manual IPv4 profile $CONN."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local TARGET_HOST=${q(p.hostname)}
local CONN=${q(p.connName)}
local CIDR=${q(d.cidr)}
local GW=${q(p.gateway)}
local DNS=${q(p.dns)}

local CUR_HOST
CUR_HOST="$(hostname 2>/dev/null || true)"
if [ "$CUR_HOST" = "$TARGET_HOST" ]; then _ok "Static hostname is $TARGET_HOST"; else _bad "Hostname is '$CUR_HOST', expected $TARGET_HOST (hostnamectl set-hostname $TARGET_HOST)"; fi
if have nmcli; then _ok "nmcli is available"; else _bad "nmcli is not available (NetworkManager is required)"; fi
if have nmcli && nmcli -g connection.id connection show "$CONN" >/dev/null 2>&1; then _ok "Connection profile $CONN exists"; else _bad "Connection profile $CONN does not exist (nmcli connection add ...)"; fi
if have nmcli && nmcli -g connection.id connection show "$CONN" >/dev/null 2>&1; then
  local METHOD ADDRS GWVAL DNSVAL AUTO
  METHOD="$(nmcli -g ipv4.method connection show "$CONN" 2>/dev/null || true)"
  if [ "$METHOD" = "manual" ]; then _ok "$CONN ipv4.method is manual"; else _bad "$CONN ipv4.method is '$METHOD', expected manual"; fi
  ADDRS="$(nmcli -g ipv4.addresses connection show "$CONN" 2>/dev/null || true)"
  if printf '%s\\n' "$ADDRS" | tr ',' '\\n' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' | grep -qxF -- "$CIDR"; then _ok "$CONN has address $CIDR"; else _bad "$CONN addresses are '$ADDRS', expected $CIDR"; fi
  GWVAL="$(nmcli -g ipv4.gateway connection show "$CONN" 2>/dev/null || true)"
  if [ "$GWVAL" = "$GW" ]; then _ok "$CONN gateway is $GW"; else _bad "$CONN gateway is '$GWVAL', expected $GW"; fi
  DNSVAL="$(nmcli -g ipv4.dns connection show "$CONN" 2>/dev/null | tr ',;' '  ' || true)"
  if printf '%s\\n' "$DNSVAL" | grep -Eq "(^|[[:space:]])${escRe(p.dns)}([[:space:]]|$)"; then _ok "$CONN DNS includes $DNS"; else _bad "$CONN DNS is '$DNSVAL', expected $DNS"; fi
  AUTO="$(nmcli -g connection.autoconnect connection show "$CONN" 2>/dev/null || true)"
  if [ "$AUTO" = "yes" ]; then _ok "$CONN autoconnect is yes"; else _bad "$CONN autoconnect is '$AUTO', expected yes"; fi
  if nmcli -t -f NAME connection show --active 2>/dev/null | grep -qxF -- "$CONN"; then _ok "$CONN is active"; else _bad "$CONN is not active (nmcli connection up $CONN)"; fi
fi
if ip -4 -o addr show 2>/dev/null | awk '{print $4}' | grep -qxF -- "$CIDR"; then _ok "An interface currently has IPv4 address $CIDR"; else _bad "No interface currently has address $CIDR (activate $CONN with: nmcli connection up $CONN)"; fi`;
  },
};

// ============================================================================
// CHAPTER 23 — Rootless Podman container as a user service (Quadlet)
// ============================================================================
const ch23 = {
  id: "ch23-podman",
  day: 5,
  chapters: [23],
  title: "Rootless Podman web container managed by a Quadlet user service",
  summary:
    "As user student, run httpd:latest as web_container on 8080:80 with /srv/web:/var/www/html:Z, convert it to a Quadlet .container unit and enable lingering so it starts at boot.",
  tags: ["podman", "Quadlet", "rootless", "loginctl enable-linger", "systemctl --user"],
  params: [
    T("user", "Rootless user", "student", { validate: validateUsername }),
    T("image", "Container image", "docker.io/library/httpd:latest", { wide: true, validate: (v) => (/^[A-Za-z0-9._:/-]{3,200}$/.test(v) ? "" : "Use an image name such as docker.io/library/httpd:latest.") }),
    T("container", "Container name", "web_container", { validate: (v) => (/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(v) ? "" : "Use letters, digits, underscore, dot or hyphen.") }),
    N("hostPort", "Host port", 8080, { min: 1024, max: 65000, step: 1 }),
    T("volume", "Web content directory", "/srv/web", { wide: true, validate: validateSafePath }),
    T("siteText", "Text shown on the web page", "Rootless container is running", { wide: true, validate: (v) => (v.trim() && !/[\r\n<>]/.test(v) && v.length <= 120 ? "" : "Use one line of 1–120 characters without < or >.") }),
  ],
  randomize(rng) {
    const n = randDigits(rng, 2);
    return {
      user: randomUser(rng, "web"),
      image: "docker.io/library/httpd:latest",
      container: pick(rng, ["web_container", `web_${randToken(rng, 2)}${n}`]),
      hostPort: pick(rng, [8080, 8081, 8082, 8090]),
      volume: `/srv/web_${n}`,
      siteText: `Rootless lab page ${n}`,
    };
  },
  derived(p) {
    return {
      shortImage: p.image.replace(/^docker\.io\/library\//, ""),
      quadletDir: `/home/${p.user}/.config/containers/systemd`,
      quadletFile: `/home/${p.user}/.config/containers/systemd/${p.container}.container`,
    };
  },
  prompt(p) {
    const d = this.derived(p);
    return `Run a rootless Podman web container as user ${p.user} and manage it with a systemd user service written as a Quadlet file. Work as root only where noted.

1. The directory ${p.volume} already exists with a placeholder page owned by ${p.user}. Replace the page with content that contains this text:
     echo "<h1>${p.siteText}</h1>" > ${p.volume}/index.html
     chown -R ${p.user}:${p.user} ${p.volume}
2. Allow user ${p.user} to keep user services running after logout and at boot (linger):
     loginctl enable-linger ${p.user}
     loginctl show-user ${p.user} -p Linger
   The output must be Linger=yes.
3. Switch to the user ${p.user}, pull the image and optionally test the container once:
     su - ${p.user}
     podman pull ${p.image}
     podman run -d --name ${p.container} -p ${p.hostPort}:80 -v ${p.volume}:/var/www/html:Z ${p.image}
     curl http://localhost:${p.hostPort}/
     podman rm -f ${p.container}
4. Still as ${p.user}, create the Quadlet file ${d.quadletFile} (create the directory if needed):
     mkdir -p ${d.quadletDir}
     vi ${d.quadletFile}
   Content:
     [Unit]
     Description=Rootless httpd web container
     [Container]
     Image=${p.image}
     ContainerName=${p.container}
     PublishPort=${p.hostPort}:80
     Volume=${p.volume}:/var/www/html:Z
     [Install]
     WantedBy=default.target
5. Load and start the generated user service as ${p.user}:
     systemctl --user daemon-reload
     systemctl --user start ${p.container}.service
     systemctl --user status ${p.container}.service
   If systemctl --user reports a bus error, first run: export XDG_RUNTIME_DIR=/run/user/$(id -u)
   Do NOT run "systemctl --user enable" on this unit: Quadlet units are generated and cannot be enabled. Auto-start comes from [Install] WantedBy=default.target plus linger.
6. Confirm the final state (as ${p.user} or as root):
     podman ps
     podman port ${p.container} 80/tcp
     curl http://localhost:${p.hostPort}/
   The page must contain: ${p.siteText}

Final state: container ${p.container} runs as ${p.user} (rootless) from image ${p.image}, publishes ${p.hostPort}:80, mounts ${p.volume}:/var/www/html:Z, and its systemd user service is active with linger enabled.`;
  },
  setup(p) {
    return `local USER_NAME=${q(p.user)}
local IMAGE=${q(p.image)}
local CONTAINER=${q(p.container)}
local VOLUME=${q(p.volume)}
local HOME_DIR="" UID_NUM=""

ensure_user "$USER_NAME" /bin/bash
HOME_DIR="$(getent passwd "$USER_NAME" | cut -d: -f6)"
UID_NUM="$(id -u "$USER_NAME")"

rm -rf "$VOLUME"
mkdir -p "$VOLUME"
printf '<h1>Placeholder page</h1>\\n' > "$VOLUME/index.html"
chown -R "$USER_NAME:$USER_NAME" "$VOLUME" 2>/dev/null || chown -R "$USER_NAME" "$VOLUME"
chmod 755 "$VOLUME"
chmod 644 "$VOLUME/index.html"

XDG_DIR="/run/user/$UID_NUM"
run_user() {
  runuser -u "$USER_NAME" -- env XDG_RUNTIME_DIR="$XDG_DIR" DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_DIR/bus" "$@"
}

if have podman; then
  loginctl enable-linger "$USER_NAME" >/dev/null 2>&1 || true
  sleep 1
  if [ ! -d "$XDG_DIR" ]; then
    mkdir -p "$HOME_DIR/.run"
    chown "$USER_NAME:$USER_NAME" "$HOME_DIR/.run" 2>/dev/null || true
    XDG_DIR="$HOME_DIR/.run"
  fi
  run_user systemctl --user stop "@{CONTAINER}.service" >/dev/null 2>&1 || true
  run_user systemctl --user disable "@{CONTAINER}.service" >/dev/null 2>&1 || true
  run_user podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
  rm -f "$HOME_DIR/.config/containers/systemd/@{CONTAINER}.container"
  local F
  for F in "$HOME_DIR/.config/systemd/user/"*"$CONTAINER"*.service "$HOME_DIR/.config/systemd/user/default.target.wants/"*"$CONTAINER"*; do
    [ -e "$F" ] && rm -f "$F"
  done
  run_user systemctl --user daemon-reload >/dev/null 2>&1 || true
  run_user podman pull "$IMAGE" >/dev/null 2>&1 || warn "Could not pre-pull $IMAGE as $USER_NAME (no network or registry access). The student must pull the image."
  loginctl disable-linger "$USER_NAME" >/dev/null 2>&1 || true
  loginctl terminate-user "$USER_NAME" >/dev/null 2>&1 || true
else
  ensure_pkg podman podman
  loginctl disable-linger "$USER_NAME" >/dev/null 2>&1 || true
fi
log "Cleaned old container and units for $CONTAINER as $USER_NAME, seeded $VOLUME/index.html, and disabled linger (the student must enable it).";
log "Target: rootless podman container $CONTAINER as $USER_NAME, image $IMAGE, port ${p.hostPort}:80, volume $VOLUME:/var/www/html:Z, Quadlet file $HOME_DIR/.config/containers/systemd/@{CONTAINER}.container."`;
  },
  verify(p) {
    const d = this.derived(p);
    return `local USER_NAME=${q(p.user)}
local IMAGE=${q(p.image)}
local SHORT_IMAGE=${q(d.shortImage)}
local CONTAINER=${q(p.container)}
local HOST_PORT=${q(p.hostPort)}
local VOLUME=${q(p.volume)}
local SITE_TEXT=${q(p.siteText)}

if id "$USER_NAME" >/dev/null 2>&1; then _ok "User $USER_NAME exists"; else _bad "User $USER_NAME does not exist"; fi
local LINGER
LINGER="$(loginctl show-user "$USER_NAME" -p Linger --value 2>/dev/null || true)"
if [ "$LINGER" = "yes" ] || [ -f "/var/lib/systemd/linger/$USER_NAME" ]; then
  _ok "Linger is enabled for $USER_NAME (user services can start at boot)"
else
  _bad "Linger is not enabled for $USER_NAME (run: loginctl enable-linger $USER_NAME)"
fi

local HOME_DIR
HOME_DIR="$(getent passwd "$USER_NAME" 2>/dev/null | cut -d: -f6 || true)"
local QUADLET="" LEGACY="" F
if [ -n "$HOME_DIR" ]; then
  for F in "$HOME_DIR/.config/containers/systemd/"*.container; do
    [ -f "$F" ] || continue
    if grep -Eq "^[[:space:]]*ContainerName[[:space:]]*=[[:space:]]*${escRe(p.container)}([[:space:]]|$)" "$F" || [ "$(basename "$F" .container)" = "$CONTAINER" ]; then
      QUADLET="$F"
      break
    fi
  done
  for F in "$HOME_DIR/.config/systemd/user/"*"$CONTAINER"*.service; do
    [ -f "$F" ] || continue
    LEGACY="$F"
    break
  done
fi
local SERVICE_NAME="@{CONTAINER}.service"
if [ -n "$QUADLET" ]; then
  _ok "Quadlet file exists: $QUADLET"
  SERVICE_NAME="$(basename "$QUADLET" .container).service"
  if grep -Eq "^[[:space:]]*Image[[:space:]]*=[[:space:]]*${escRe(p.image)}([[:space:]]|$)" "$QUADLET"; then _ok "Quadlet sets Image=$IMAGE"; else _bad "Quadlet must set Image=$IMAGE"; fi
  if grep -Eq "^[[:space:]]*PublishPort[[:space:]]*=[[:space:]]*${escRe(p.hostPort)}:80([^0-9]|$)" "$QUADLET"; then _ok "Quadlet publishes ${p.hostPort}:80"; else _bad "Quadlet must set PublishPort=${p.hostPort}:80"; fi
  if grep -Eq "^[[:space:]]*Volume[[:space:]]*=[[:space:]]*${escRe(p.volume)}:/var/www/html:Z([[:space:]]|$)" "$QUADLET"; then _ok "Quadlet mounts $VOLUME:/var/www/html:Z"; else _bad "Quadlet must set Volume=$VOLUME:/var/www/html:Z"; fi
  if grep -Eq 'WantedBy[[:space:]]*=.*default\\.target' "$QUADLET"; then _ok "Quadlet has [Install] WantedBy=default.target for auto-start"; else _bad "Quadlet needs [Install] WantedBy=default.target so it starts at boot"; fi
elif [ -n "$LEGACY" ]; then
  _ok "Legacy podman generate systemd unit found: $LEGACY"
  SERVICE_NAME="$(basename "$LEGACY")"
  if grep -Eq 'WantedBy[[:space:]]*=.*default\\.target' "$LEGACY"; then _ok "Legacy unit has [Install] WantedBy=default.target"; else _manual "Legacy unit does not declare [Install] WantedBy=default.target; confirm it is enabled with systemctl --user is-enabled $SERVICE_NAME"; fi
else
  _bad "No Quadlet .container file found under $HOME_DIR/.config/containers/systemd/ for container $CONTAINER"
fi

local UID_NUM XDG_DIR
UID_NUM="$(id -u "$USER_NAME" 2>/dev/null || echo 0)"
XDG_DIR="/run/user/$UID_NUM"
user_systemctl() {
  runuser -u "$USER_NAME" -- env XDG_RUNTIME_DIR="$XDG_DIR" DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_DIR/bus" systemctl --user "$@"
}
user_podman() {
  runuser -u "$USER_NAME" -- env XDG_RUNTIME_DIR="$XDG_DIR" podman "$@"
}

if [ "$UID_NUM" != "0" ] && [ -d "$XDG_DIR" ]; then
  if user_systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
    _ok "systemd user service $SERVICE_NAME is active for $USER_NAME"
  else
    _bad "systemd user service $SERVICE_NAME is not active for $USER_NAME (systemctl --user start $SERVICE_NAME)"
  fi
else
  _bad "No runtime directory $XDG_DIR for $USER_NAME; enable linger and start the user service"
fi

if user_podman ps --filter "name=^${escRe(p.container)}$" --format '{{.Names}}' 2>/dev/null | grep -qxF -- "$CONTAINER"; then
  _ok "Container $CONTAINER is running as $USER_NAME (rootless)"
else
  _bad "Container $CONTAINER is not running as $USER_NAME (check: su - $USER_NAME -c 'podman ps')"
fi
if user_podman port "$CONTAINER" 80/tcp 2>/dev/null | grep -Eq "[:.]${p.hostPort}\\$"; then
  _ok "Container port 80 is published on host port $HOST_PORT"
else
  _bad "Container port 80 is not published on host port $HOST_PORT (expected ${p.hostPort}:80)"
fi
local MOUNTS
MOUNTS="$(user_podman inspect -f '{{range .Mounts}}{{.Source}}:{{.Destination}} {{end}}' "$CONTAINER" 2>/dev/null || true)"
if printf '%s\\n' "$MOUNTS" | grep -qF -- "$VOLUME:/var/www/html"; then
  _ok "Volume $VOLUME is mounted at /var/www/html"
else
  _bad "Container does not mount $VOLUME at /var/www/html (found: '\${MOUNTS:-nothing}')"
fi
local IMG_NAME
IMG_NAME="$(user_podman inspect -f '{{.Config.Image}}' "$CONTAINER" 2>/dev/null || true)"
if [ "$IMG_NAME" = "$IMAGE" ] || [ "$IMG_NAME" = "$SHORT_IMAGE" ]; then
  _ok "Container uses image $IMAGE"
else
  _bad "Container image is '\${IMG_NAME:-unknown}', expected $IMAGE"
fi
if [ -f "$VOLUME/index.html" ] && grep -qF -- "$SITE_TEXT" "$VOLUME/index.html"; then
  _ok "$VOLUME/index.html contains the expected page text"
else
  _bad "$VOLUME/index.html is missing or does not contain '$SITE_TEXT'"
fi
local BODY
BODY="$(curl -fsS --max-time 6 "http://127.0.0.1:${p.hostPort}/" 2>/dev/null || true)"
if [ -n "$BODY" ] && printf '%s' "$BODY" | grep -qF -- "$SITE_TEXT"; then
  _ok "http://127.0.0.1:${p.hostPort}/ serves the expected page text"
else
  _bad "http://127.0.0.1:${p.hostPort}/ did not return '$SITE_TEXT' (check the container, port mapping and $VOLUME/index.html)"
fi`;
  },
};

export const taskBankPart3 = [ch18, ch19, ch20Logger, ch20Rsyslog, ch21, ch22, ch23];
