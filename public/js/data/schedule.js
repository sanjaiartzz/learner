// Five-day bootcamp structure, daily 9:00–4:00 timetable and chapter mapping.

export const scheduleSlots = [
  {
    key: "s1",
    time: "09:00 – 10:30",
    label: "Session 1",
    kind: "session",
    format: "Theory + Live Demo + Small Exercise",
    duration: "90 min",
  },
  { key: "tea", time: "10:30 – 10:45", label: "Tea Break", kind: "break", format: "Recharge and reset", duration: "15 min" },
  {
    key: "s2",
    time: "10:45 – 12:30",
    label: "Session 2",
    kind: "session",
    format: "Chapters + Morning Hands-On Task",
    duration: "105 min",
  },
  { key: "lunch", time: "12:30 – 01:30", label: "Lunch Break", kind: "break", format: "Step away from the terminal", duration: "60 min" },
  {
    key: "s3",
    time: "01:30 – 02:45",
    label: "Session 3",
    kind: "session",
    format: "Chapters + Small Exercise",
    duration: "75 min",
  },
  {
    key: "s4",
    time: "02:45 – 03:30",
    label: "Session 4",
    kind: "session",
    format: "Chapters + Guided Lab",
    duration: "45 min",
  },
  {
    key: "capstone",
    time: "03:30 – 04:00",
    label: "Capstone + Menti Quiz",
    kind: "capstone",
    format: "End-of-Day Capstone Task + Menti Live Quiz",
    duration: "30 min",
  },
];

export const dayPlans = [
  {
    day: 1,
    title: "Foundation & Remote Access",
    shortTitle: "Foundation Flow",
    theme: "Linux foundations, file systems, text editors, SSH, subscriptions and AI assistance.",
    chapters: [1, 2, 3, 4, 5, 6],
    outcome: "Move confidently around a RHEL 10 workstation, edit files, build a system report and set up SSH key access.",
    sessions: {
      s1: {
        title: "Orientation, Linux foundations & first commands",
        description:
          "Open with the Day 1 Foundation Flow: what EX200 tests, the Linux family tree, OS architecture and kernel models. Then live-demo the core commands: identity, memory, disks, man pages, grep, pipes and redirection.",
        points: ["EX200 exam format and lab rules", "Linux family tree and OS architecture", "hostnamectl, uname, lsblk, free, grep, pipes"],
      },
      s2: {
        title: "File systems, text editors & SSH",
        description:
          "Walk the FHS, practise mkdir/cp/mv/rm, then prove the difference between soft and hard links. Use vim for a global replace, and finish with Ed25519 SSH keys copied via ssh-copy-id. Morning hands-on: /sample project and /home/student/data.",
        points: ["FHS and navigation", "Soft links vs hard links", "vim modes and :%s/old/new/g", "ssh-keygen and ssh-copy-id"],
      },
      s3: {
        title: "Subscriptions & RHEL Lightspeed AI",
        description:
          "Register with subscription-manager, read status and enabled repos, and explore the command-line-assistant. Discuss how the assistant helps study and why it is not available in the offline exam.",
        points: ["subscription-manager register/status/repos", "command-line-assistant package", "c \"...\" and c chat"],
      },
      s4: {
        title: "Guided lab: Day 1 workstation setup",
        description:
          "Instructor-led build of the Day 1 workstation: system report file, nested /sample tree with both link types, the vim replacement task, and SSH key login to servera.",
        points: ["sysreport.txt with pipes", "Link survival test after rm -rf", "Passwordless SSH to servera"],
      },
      capstone: {
        title: "Day 1 capstone: sysreport, links, vim & SSH keys",
        description:
          "Students complete a timed mixed task set on their own VM, then join the live Menti recap quiz and review the answers together.",
        points: ["Mixed command-line tasks", "Peer check with verify_lab.sh", "Live quiz and wrap-up"],
      },
    },
  },
  {
    day: 2,
    title: "Users, Groups & Automation",
    shortTitle: "Identity & Automation",
    theme: "Local accounts, password aging, groups, sudo, permissions, special bits, at, cron and systemd timers.",
    chapters: [7, 8, 9, 10],
    outcome: "Provision users and groups, set precise permissions and automate recurring work with at, cron and timers.",
    sessions: {
      s1: {
        title: "Users, account databases & password policy",
        description:
          "Understand UID/GID ranges and /etc/passwd, /etc/shadow, /etc/group, /etc/skel and /etc/login.defs. Live-demo useradd, usermod, userdel, passwd and chage with the natasha/harry/developer scenario.",
        points: ["UID 0, 1–999, 1000–60000", "useradd, usermod, userdel -r", "chage aging and expiry"],
      },
      s2: {
        title: "Groups, sudo, banners & file permissions",
        description:
          "Create and rename groups with groupadd/groupmod, manage membership with gpasswd, and grant sudo with visudo. Configure motd, issue and skeleton files. Then read ls -l and practise symbolic and numeric chmod. Morning hands-on: college → office and sudo rules.",
        points: ["groupmod -n office -g 2000", "gpasswd -M and usermod -g", "visudo NOPASSWD rules", "chmod symbolic and octal"],
      },
      s3: {
        title: "Special permissions & umask",
        description:
          "Apply SUID (4), SGID (2) and the sticky bit (1), prove SGID group inheritance on /data and sticky protection on /shared_dir, then set a persistent umask 012 in .bash_profile.",
        points: ["chmod g+s / 2770", "chmod o+t / 1777", "umask 012 → dir 765, file 664"],
      },
      s4: {
        title: "Guided lab: at, cron & lookup timer",
        description:
          "Schedule a one-time at job, restrict at with at.deny, add harry's every-3-minute cron job and lock cron down with cron.allow. Then build lookup.service and lookup.timer and watch it run every minute.",
        points: ["at, atq, atrm and at.deny", "crontab -eu harry and cron.allow", "Type=oneshot + OnCalendar timer"],
      },
      capstone: {
        title: "Day 2 capstone: office group, SGID, umask, cron & timer",
        description:
          "A combined identity-and-automation challenge covering group setup, /data and /shared_dir, harry's cron job and the lookup timer, followed by the Menti recap.",
        points: ["Group and sudo policy", "SGID, sticky bit and umask", "at, cron and timer checks"],
      },
    },
  },
  {
    day: 3,
    title: "Packages, Services & Storage",
    shortTitle: "Packages & Storage",
    theme: "RPM and dnf, local repositories, Flatpak, systemctl, disks, file systems and LVM.",
    chapters: [11, 12, 13, 14, 15],
    outcome: "Install software from local repos, control services and build persistent storage on partitions and logical volumes.",
    sessions: {
      s1: {
        title: "RPM, dnf & local repositories",
        description:
          "Query packages with rpm, manage them with dnf, and write /etc/yum.repos.d/local.repo with appstore (AppStream) and playstore (BaseOS). Clean cache, verify repos and install httpd.",
        points: ["rpm -q, -qi, -ql, -qf", "dnf install, update, clean all, repolist", "local.repo with gpgcheck=0"],
      },
      s2: {
        title: "Flatpak & service management",
        description:
          "Install Flatpak, add system and per-user remotes, and install/uninstall an app. Then master systemctl: start, stop, restart, reload, enable, disable, mask and unmask. Morning hands-on: local repo plus enable --now httpd.",
        points: ["flatpak remote-add system and --user", "systemctl enable --now", "mask vs disable"],
      },
      s3: {
        title: "Basic storage management",
        description:
          "Partition a secondary disk with GPT, format it ext4, mount it now and add a UUID-based /etc/fstab entry. Validate with mount -a, findmnt and df -hT.",
        points: ["fdisk: g, n, t, w", "mkfs.ext4 and wipefs -a", "fstab fields and mount -a"],
      },
      s4: {
        title: "Guided lab: LVM from disk to grown volume",
        description:
          "Create a Linux LVM partition, then pvcreate, vgcreate redhat, lvcreate linux 500M, mkfs.ext4 and persistent mount at /mnt/college. Extend to 800M with lvextend -r -L +300M while mounted.",
        points: ["PV → VG → LV", "lvs, vgs, pvs", "lvextend -r online resize"],
      },
      capstone: {
        title: "Day 3 capstone: repo, service, storage & LVM",
        description:
          "Configure the local repo, start and enable a service, persistently mount a partition and deliver an extended logical volume, then take the Menti recap.",
        points: ["Local repo and httpd install", "Persistent ext4 mount", "800M LV at /mnt/college"],
      },
    },
  },
  {
    day: 4,
    title: "Security, NFS & Troubleshooting",
    shortTitle: "Security & Recovery",
    theme: "firewalld, SELinux, Apache on a custom port, NFS with autofs, and GRUB-based recovery.",
    chapters: [16, 17, 18, 19],
    outcome: "Publish a SELinux-safe web app on port 83, share storage with NFS, and recover a RHEL system with a locked root account.",
    sessions: {
      s1: {
        title: "Firewall with firewalld",
        description:
          "Inspect zones, services and ports. Open and close services and custom ports at runtime and permanently, and understand why --permanent is always followed by --reload.",
        points: ["firewall-cmd --list-ports/--list-services", "--add-port=83/tcp --permanent", "--add-service and --reload"],
      },
      s2: {
        title: "SELinux, custom ports & Apache lab",
        description:
          "Switch between Enforcing and Permissive, restore file contexts, and add port 83 to http_port_t with semanage. Then deploy a page or Git web app into /var/www/html and serve it on port 83. Morning hands-on: full Apache + SELinux + firewall lab.",
        points: ["getenforce, setenforce, /etc/selinux/config", "semanage port -a/-m/-d", "httpd.conf Listen 83 + curl"],
      },
      s3: {
        title: "NFS server and client with autofs",
        description:
          "Export /nfs to *.lab.example.com(rw,sync,no_root_squash), run exportfs -r, open nfs/mountd/rpc-bind in firewalld and start nfs-server. On the client, mount persistently or build an indirect autofs map.",
        points: ["/etc/exports and exportfs -r", "showmount -e", "fstab _netdev or autofs map"],
      },
      s4: {
        title: "Guided lab: root password rescue & SSH root login",
        description:
          "Work through a simulated locked root account: interrupt GRUB, reset the password with rd.break or init=/bin/bash, touch /.autorelabel, boot, then set a visible GRUB timeout and PermitRootLogin yes.",
        points: ["rd.break vs init=/bin/bash", "mount remount and passwd root", "/.autorelabel, GRUB_TIMEOUT, sshd -T"],
      },
      capstone: {
        title: "Day 4 capstone: Apache on 83, NFS & recovery scenario",
        description:
          "Deliver the port-83 Apache site, the NFS export and persistent mount, and complete the rescue checklist. Finish with the Menti recap on security and recovery.",
        points: ["curl http://localhost:83", "NFS mount at /root/data", "Password reset and SSH root login"],
      },
    },
  },
  {
    day: 5,
    title: "Logs, Processes, Network & Containers",
    shortTitle: "Operations & Containers",
    theme: "journald, rsyslog, logrotate, process and job control, nmcli networking and rootless Podman services.",
    chapters: [20, 21, 22, 23],
    outcome: "Trace problems through logs, control processes, configure networking and run a rootless web container that starts on boot.",
    sessions: {
      s1: {
        title: "Logs management with journalctl and rsyslog",
        description:
          "Read priorities 0–7, filter the journal by priority, time and unit, send messages with logger and locate the classic /var/log files. Overview rsyslog rules and logrotate.",
        points: ["journalctl -p err --since \"-1 hour\"", "logger -p user.err", "/var/log/messages, secure, maillog, cron"],
      },
      s2: {
        title: "Remote logging & process management",
        description:
          "Enable imudp and imtcp on port 514, create /var/log/remote and store incoming messages. Then inspect processes with top, ps and pgrep, manage jobs with Ctrl+Z/bg/fg, send kill signals and tune the system profile. Morning hands-on: rsyslog central log server.",
        points: ["module(load=\"imudp\") and imtcp", "top, ps aux, jobs, bg, fg, kill -9/-15", "tuned-adm profile powersave"],
      },
      s3: {
        title: "Network management",
        description:
          "Set a static FQDN hostname, inspect interfaces with ip a and hostname -I, review IPv4 classes, and create, modify, activate and delete nmcli Ethernet profiles with manual IPv4 settings.",
        points: ["hostnamectl set-hostname", "ip a, hostname -I, IPv4 classes A–E", "nmcli connection add/modify/up"],
      },
      s4: {
        title: "Guided lab: rootless Podman web container",
        description:
          "Pull an HTTP image, run web_container on 8080:80 with /srv/web:/var/www/html:Z, then convert it to a rootless systemd user service with Quadlet and enable lingering so it starts at boot.",
        points: ["podman run, ps, stop, rm, rmi", "Quadlet .container + systemctl --user", "loginctl enable-linger"],
      },
      capstone: {
        title: "Day 5 capstone: logs, network & rootless web_container",
        description:
          "Final mixed lab: filter an error log, create the static network profile, and keep web_container running under a rootless systemd user service. Close with the Day 5 Menti recap and exam checklist.",
        points: ["journalctl and rsyslog checks", "nmcli redhat profile active", "Rootless service at http://localhost:8080"],
      },
    },
  },
];

export const dayPlanByNumber = new Map(dayPlans.map((plan) => [plan.day, plan]));

export const bootcampMeta = {
  title: "RHCSA Cloud Lab & Bootcamp Studio",
  exam: "Red Hat Certified System Administrator (EX200)",
  platform: "Red Hat Enterprise Linux 10",
  duration: "5 days · 09:00 – 16:00",
  chapters: 23,
  labs: "workstation · servera · serverb",
};
