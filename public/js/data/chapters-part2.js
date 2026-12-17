import { p, cmd, table, list, tip, warn, note } from "./notesHelpers.js";

export const chaptersPart2 = [
  {
    number: 9,
    day: 2,
    title: "Job Scheduling",
    shortTitle: "Job Scheduling",
    summary: "Run commands once in the future with at and on a repeating schedule with cron, including allow and deny lists.",
    objectives: [
      "Schedule, list and remove one-time jobs with at, atq and atrm.",
      "Write crontab entries with the correct five time fields.",
      "Control which users may use at and cron with allow and deny files.",
    ],
    sections: [
      {
        heading: "9.1 One-time jobs with at",
        blocks: [
          p("The {{at}} command reads shell commands from standard input and runs them once at a later time. The {{atd}} service must be running. Commands entered at the {{at>}} prompt are finished with Ctrl+D. Jobs are stored in {{/var/spool/at/}} and {{atq}} lists the caller's pending jobs."),
          cmd("systemctl enable --now atd\nat now + 2 minutes\nwarning: commands will be executed using /bin/sh\nat> mkdir -p /home/student/sample\nat> <Ctrl+D>\njob 3 at Tue Dec 15 10:52:00 2026\n\natq\n3\tTue Dec 15 10:52:00 2026 a student\n\natrm 3\natq", "job 3 at Tue Dec 15 10:52:00 2026\n3\tTue Dec 15 10:52:00 2026 a student\n(no output after atrm)"),
          table(
            ["Command", "Purpose"],
            [
              ["at now + 2 minutes", "Schedule a job two minutes from now"],
              ["at 14:30", "Today at 14:30 (tomorrow if that time has passed)"],
              ["at 09:00 2026-12-20", "A specific date and time"],
              ["atq", "List pending jobs for the current user"],
              ["atrm 3", "Remove job number 3"],
              ["at -f script.sh now + 5 minutes", "Run commands from a file at the given time"],
            ]
          ),
          note("Output of an at job", "Output that the job writes to stdout or stderr is mailed to the job owner. If no mail is configured, redirect output in the job itself, for example to {{/tmp/at.log}}."),
        ],
      },
      {
        heading: "9.2 at access control: /etc/at.allow and /etc/at.deny",
        blocks: [
          p("Access control is simple and strict. If {{/etc/at.allow}} exists, only users listed there may use at, and {{/etc/at.deny}} is ignored. If at.allow does not exist, users listed in {{/etc/at.deny}} are blocked and everyone else may use at. Root can always use at."),
          cmd("echo \"harry\" >> /etc/at.deny\ncat /etc/at.deny\n\n# Test as harry\nsu - harry -c \"at now + 2 minutes\"", "harry\nYou do not have permission to use at."),
          table(
            ["at.allow exists?", "User listed in at.deny?", "Result"],
            [
              ["Yes", "Irrelevant", "Allowed only if listed in at.allow (root always allowed)"],
              ["No", "Yes", "Denied"],
              ["No", "No", "Allowed"],
            ]
          ),
        ],
      },
      {
        heading: "9.3 Repeating jobs with cron",
        blocks: [
          p("The {{crond}} service runs {{crontab}} entries on a repeating schedule. A user crontab has five time fields followed by the command. {{crontab -e}} edits your own crontab; as root, {{crontab -eu harry}} edits harry's crontab and {{crontab -lu harry}} lists it."),
          table(
            ["Field", "Values", "Example"],
            [
              ["Minute", "0–59", "*/3 means every 3 minutes"],
              ["Hour", "0–23", "8 means 08:00"],
              ["Day of month", "1–31", "1 means the first day"],
              ["Month", "1–12 or names", "12 or Dec"],
              ["Day of week", "0–7 (0 and 7 are Sunday)", "1–5 means Monday to Friday"],
            ]
          ),
          cmd("# Edit harry's crontab as root\ncrontab -eu harry\n\n# Add this line (append the message every 3 minutes)\n*/3 * * * * echo \"I am created by cron job\" >> /home/harry/output\n\n# List it back\ncrontab -lu harry", "*/3 * * * * echo \"I am created by cron job\" >> /home/harry/output"),
          cmd("# Other useful forms\n0 2 * * * /usr/local/bin/backup.sh\n30 8 * * 1-5 /usr/local/bin/morning.sh\n@reboot /usr/local/bin/startup.sh\n\n# System-wide crontab: /etc/crontab has an extra USER field\ncat /etc/crontab | tail -n 4", "30 4 * * * root /usr/bin/run-parts /etc/cron.daily\n/etc/crontab: min hour day month weekday USER command\n*/5 * * * * root /usr/local/bin/check.sh"),
          cmd("systemctl enable --now crond\nsystemctl is-active crond\nls -l /home/harry/output\ntail -n 3 /home/harry/output", "active\n-rw-r--r--. 1 harry harry 75 Dec 15 11:00 /home/harry/output\nI am created by cron job\nI am created by cron job\nI am created by cron job"),
          tip("Five fields for users, six for /etc/crontab", "A user crontab line has five time fields and then the command. {{/etc/crontab}} and files in {{/etc/cron.d}} add a user field between the time fields and the command."),
        ],
      },
      {
        heading: "9.4 cron access control: /etc/cron.allow and /etc/cron.deny",
        blocks: [
          p("cron follows the same allow-over-deny rule as at. If {{/etc/cron.allow}} exists, only the listed users may create crontabs; if it does not exist, users in {{/etc/cron.deny}} are blocked. Root is always allowed. On RHEL 8 and later, {{cron.deny}} exists by default and {{cron.allow}} does not."),
          cmd("# Allow only student (root is always allowed)\nvim /etc/cron.allow\n# Contents:\nstudent\n\n# Check\ncat /etc/cron.allow\ncrontab -eu harry   # still works for root\nsu - harry -c \"crontab -e\"", "student\nYou (harry) are not allowed to use this program (crontab)\nSee crontab(1) for more information"),
          table(
            ["File", "Purpose"],
            [
              ["/etc/cron.allow", "If present, only listed users (and root) may use crontab"],
              ["/etc/cron.deny", "Used only when cron.allow is absent; listed users are denied"],
              ["/etc/crontab", "System crontab with a USER field"],
              ["/etc/cron.d/", "Drop-in system cron jobs"],
              ["/var/spool/cron/", "Per-user crontab files (owned by each user, mode 600)"],
            ]
          ),
        ],
      },
    ],
    commands: [
      { cmd: "systemctl enable --now atd", desc: "Start and enable the at daemon." },
      { cmd: "at now + 2 minutes", desc: "Schedule a one-time job; finish with Ctrl+D." },
      { cmd: "atq", desc: "List pending at jobs for the current user." },
      { cmd: "atrm 3", desc: "Delete at job number 3." },
      { cmd: "echo \"harry\" >> /etc/at.deny", desc: "Deny harry the use of at (when at.allow is absent)." },
      { cmd: "crontab -e", desc: "Edit the current user's crontab." },
      { cmd: "crontab -l", desc: "List the current user's crontab." },
      { cmd: "crontab -eu harry", desc: "As root, edit harry's crontab." },
      { cmd: "crontab -lu harry", desc: "As root, list harry's crontab." },
      { cmd: "*/3 * * * * echo \"I am created by cron job\" >> /home/harry/output", desc: "Append a message every 3 minutes." },
      { cmd: "systemctl enable --now crond", desc: "Start and enable the cron daemon." },
    ],
  },

  {
    number: 10,
    day: 2,
    title: "Lookup Timers (systemd Timers)",
    shortTitle: "Lookup Timers",
    summary: "Build a script, pair a oneshot systemd service with a timer, and schedule a lookup job that runs every minute.",
    objectives: [
      "Install a local RPM package and make a script executable in /usr/local/bin.",
      "Write a Type=oneshot service and a matching .timer unit.",
      "Enable, start and inspect timers with systemctl and list-timers.",
    ],
    sections: [
      {
        heading: "10.1 The task and the lookup script",
        blocks: [
          p("A systemd timer needs two units: a {{.service}} unit that does the work and a {{.timer}} unit that decides when to start it. The lab provides {{lookup-1.0-1.el10.noarch.rpm}}. Install it, then create {{/usr/local/bin/lookup}} so it lists every file under {{/var/tmp/lookup_data}} and appends the long listing to {{/root/output.lookup}}."),
          cmd("# Install the local RPM\nrpm -q lookup-1.0-1.el10.noarch.rpm || dnf install -y /root/lookup-1.0-1.el10.noarch.rpm\nrpm -q lookup\n\n# Create the script\nmkdir -p /var/tmp/lookup_data\ntouch /var/tmp/lookup_data/alpha.txt\nvim /usr/local/bin/lookup\nchmod +x /usr/local/bin/lookup\ncat /usr/local/bin/lookup", "lookup-1.0-1.el10.noarch\n#!/bin/bash\nfind /var/tmp/lookup_data/ -type f -exec ls -lh {} \\; >> /root/output.lookup"),
          cmd("# Test the script manually\n/usr/local/bin/lookup\ntail -n 3 /root/output.lookup", "-rw-r--r--. 1 root root 0 Dec 15 11:10 /var/tmp/lookup_data/alpha.txt"),
          tip("The exact find command", "Write the path with a trailing slash as shown: {{find /var/tmp/lookup_data/ -type f -exec ls -lh {} \\; >> /root/output.lookup}}. The semicolon must be escaped so the shell passes it to find."),
        ],
      },
      {
        heading: "10.2 Create lookup.service",
        blocks: [
          p("The service unit lives in {{/etc/systemd/system/}}. {{Type=oneshot}} is correct for a task that runs once and exits; there is no long-running process to supervise."),
          cmd("vim /etc/systemd/system/lookup.service", "[Unit]\nDescription=Lookup files in /var/tmp/lookup_data\n\n[Service]\nType=oneshot\nExecStart=/usr/local/bin/lookup\n\n[Install]\nWantedBy=multi-user.target"),
          table(
            ["Directive", "Why it matters"],
            [
              ["Type=oneshot", "systemd waits for the command to finish and treats exit 0 as success"],
              ["ExecStart=/usr/local/bin/lookup", "Absolute path to the executable script"],
              ["WantedBy=multi-user.target", "Allows the service to be enabled; the timer is what usually triggers it"],
            ]
          ),
        ],
      },
      {
        heading: "10.3 Create lookup.timer",
        blocks: [
          p("The timer uses {{OnCalendar=}} for wall-clock schedules. {{*-*-* *:*:00}} means every minute at second 00. {{Unit=lookup.service}} tells the timer which service to start; if omitted, systemd uses a service with the same name as the timer."),
          cmd("vim /etc/systemd/system/lookup.timer", "[Unit]\nDescription=Run lookup every minute\n\n[Timer]\nOnCalendar=*-*-* *:*:00\nUnit=lookup.service\nPersistent=true\n\n[Install]\nWantedBy=timers.target"),
          cmd("# Validate the calendar expression\nsystemd-analyze calendar \"*-*-* *:*:00\"", "  Original form: *-*-* *:*:00\nNormalized form: *-*-* *:*:00\n    Next elapse: Tue 2026-12-15 11:16:00 UTC\n       (in UTC): Tue 2026-12-15 11:16:00 UTC\n       From now: 42s left"),
          table(
            ["OnCalendar value", "When it runs"],
            [
              ["*-*-* *:*:00", "Every minute"],
              ["*-*-* 02:00:00", "Every day at 02:00"],
              ["Mon..Fri *-*-* 09:00:00", "Weekdays at 09:00"],
              ["hourly / daily / weekly", "Shortcuts for common schedules"],
            ]
          ),
        ],
      },
      {
        heading: "10.4 Enable, start and inspect the timer",
        blocks: [
          cmd("systemctl daemon-reload\nsystemctl enable --now lookup.timer\nsystemctl list-timers --all | grep lookup\nsystemctl status lookup.timer --no-pager\nsystemctl start lookup.service   # optional: trigger once now\nsystemctl list-timers lookup.timer --no-pager", "NEXT                        LEFT     LAST                        PASSED   UNIT           ACTIVATES\nTue 2026-12-15 11:17:00 UTC 38s      Tue 2026-12-15 11:16:00 UTC 21s ago  lookup.timer   lookup.service\n\n● lookup.timer - Run lookup every minute\n     Loaded: loaded (/etc/systemd/system/lookup.timer; enabled; preset: disabled)\n     Active: active (waiting) since Tue 2026-12-15 11:15:32 UTC; 28s ago\n    Trigger: Tue 2026-12-15 11:17:00 UTC; 38s left\n   Triggers: ● lookup.service"),
          p("Use {{systemctl status lookup.service}} and {{journalctl -u lookup.service}} to check the last run. If you edit a unit file, always run {{systemctl daemon-reload}} before enabling or restarting it."),
          warn("Don't enable the oneshot service for this task", "The timer triggers the service. Enabling {{lookup.service}} as well is unnecessary and can start it during boot. Enable {{lookup.timer}} with {{--now}}."),
        ],
      },
    ],
    commands: [
      { cmd: "dnf install -y /root/lookup-1.0-1.el10.noarch.rpm", desc: "Install the local lookup RPM." },
      { cmd: "rpm -q lookup", desc: "Verify the lookup package is installed." },
      { cmd: "chmod +x /usr/local/bin/lookup", desc: "Make the lookup script executable." },
      { cmd: "systemd-analyze calendar \"*-*-* *:*:00\"", desc: "Test an OnCalendar expression and see the next run time." },
      { cmd: "systemctl daemon-reload", desc: "Reload unit files after creating or editing them." },
      { cmd: "systemctl enable --now lookup.timer", desc: "Enable at boot and start the timer now." },
      { cmd: "systemctl list-timers --all", desc: "List all timers with next and last trigger times." },
      { cmd: "systemctl start lookup.service", desc: "Run the oneshot service immediately." },
      { cmd: "systemctl status lookup.timer lookup.service", desc: "Inspect timer and service state." },
      { cmd: "journalctl -u lookup.service", desc: "Read logs from the lookup service." },
    ],
  },

  {
    number: 11,
    day: 3,
    title: "Package Management",
    shortTitle: "Package Management",
    summary: "Query and install RPM packages, use dnf for repositories and updates, and build a local repository file with two custom repo IDs.",
    objectives: [
      "Use rpm to query, install and erase local packages.",
      "Use dnf to install, remove, inspect, update and clean packages and metadata.",
      "Write /etc/yum.repos.d/local.repo with BaseOS and AppStream repositories.",
    ],
    sections: [
      {
        heading: "11.1 rpm: low-level package queries",
        blocks: [
          p("{{rpm}} works with one package at a time and does not resolve dependencies from repositories. Use it to query what is installed or to inspect a downloaded .rpm file. {{dnf}} is the higher-level tool that uses repositories and solves dependencies."),
          cmd("rpm -q httpd\nrpm -qa | grep -i ssh\nrpm -qi httpd\nrpm -ql httpd | head -n 5\nrpm -qf /etc/httpd/conf/httpd.conf\nrpm -qc httpd | head -n 3", "httpd-2.4.62-1.el10.x86_64\nopenssh-9.9p1-1.el10.x86_64\nopenssh-clients-9.9p1-1.el10.x86_64\nopenssh-server-9.9p1-1.el10.x86_64\nName        : httpd\nVersion     : 2.4.62\nRelease     : 1.el10\nArchitecture: x86_64\nSummary     : Apache HTTP Server\n/etc/httpd/conf/httpd.conf\n/etc/httpd/conf.d/welcome.conf"),
          table(
            ["rpm option", "What it shows or does"],
            [
              ["-q package", "Is the package installed?"],
              ["-qa", "List all installed packages"],
              ["-qi package", "Detailed package information"],
              ["-ql package", "Files owned by the package"],
              ["-qf /path/file", "Which package owns this file"],
              ["-qc package", "Configuration files owned by the package"],
              ["-ivh file.rpm", "Install a local RPM with progress"],
              ["-Uvh file.rpm", "Upgrade (or install) a local RPM"],
              ["-e package", "Erase an installed package"],
            ]
          ),
        ],
      },
      {
        heading: "11.2 dnf: repositories, queries and changes",
        blocks: [
          cmd("dnf install httpd -y\ndnf info httpd\ndnf list installed | grep httpd\ndnf check-update\ndnf update -y            # update all packages\ndnf upgrade -y           # same as update on modern dnf\ndnf remove httpd -y\ndnf clean all\ndnf repolist all", "Updating Subscription Management repositories.\nLast metadata expiration check: 0:02:11 ago on Tue 15 Dec 2026 11:20:14 UTC.\nDependencies resolved.\n================================================================================\n Package        Architecture  Version              Repository           Size\n================================================================================\nInstalling:\n httpd          x86_64        2.4.62-1.el10        rhel-10-baseos-rpms  48 k\n...\nComplete!\nrepo id                 repo name                                          status\nappstore                AppStream Local                                    enabled\nplaystore               BaseOS Local                                       enabled\nrhel-10-appstream-rpms  Red Hat Enterprise Linux 10 AppStream (RPMs)       enabled"),
          table(
            ["dnf command", "Purpose"],
            [
              ["dnf install httpd -y", "Install a package and its dependencies"],
              ["dnf remove httpd -y", "Remove a package"],
              ["dnf info httpd", "Show details about a package"],
              ["dnf list installed", "List installed packages"],
              ["dnf check-update", "Check for available updates (exit code 100 means updates exist)"],
              ["dnf update / dnf upgrade", "Install available updates"],
              ["dnf clean all", "Delete cached metadata and packages"],
              ["dnf repolist all", "List enabled and disabled repositories"],
              ["dnf repolist --enabled", "List only enabled repositories"],
              ["dnf provides /usr/bin/psql", "Find which package provides a file or command"],
            ]
          ),
          note("Exit code 100", "{{dnf check-update}} returns 100 when updates are available, 0 when none are, and 1 on an error. That is normal and not a failure."),
        ],
      },
      {
        heading: "11.3 Configure /etc/yum.repos.d/local.repo",
        blocks: [
          p("A repository file has one INI-style section per repository. The section name in brackets becomes the repo ID shown by dnf. The lab asks for two IDs: {{appstore}} pointing at AppStream content and {{playstore}} pointing at BaseOS content, with GPG checking disabled and each repo enabled."),
          cmd("vim /etc/yum.repos.d/local.repo", "[appstore]\nname=AppStream Local Repository\nbaseurl=file:///mnt/AppStream\ngpgcheck=0\nenabled=1\n\n[playstore]\nname=BaseOS Local Repository\nbaseurl=file:///mnt/BaseOS\ngpgcheck=0\nenabled=1"),
          table(
            ["Directive", "Meaning"],
            [
              ["[appstore]", "Repository ID; must be unique in the repo file set"],
              ["name=", "Human-readable description"],
              ["baseurl=", "Location of the repodata directory: file://, http://, https:// or ftp://"],
              ["gpgcheck=0", "Do not verify package signatures (lab only; use 1 with gpgkey= in production)"],
              ["enabled=1", "Enable the repository; 0 would make it visible but disabled"],
            ]
          ),
          cmd("dnf clean all\ndnf repolist all\ndnf install httpd -y\nrpm -q httpd", "repo id      repo name                    status\nappstore     AppStream Local Repository   enabled\nplaystore    BaseOS Local Repository      enabled\n...\nhttpd-2.4.62-1.el10.x86_64"),
          warn("Paths must match your VM", "{{file:///mnt/AppStream}} is the default lab layout. If your ISO is mounted elsewhere, use the actual path that contains a {{repodata/}} directory for each repo. Check with {{ls /mnt/AppStream/repodata}}."),
        ],
      },
    ],
    commands: [
      { cmd: "rpm -q httpd", desc: "Check whether a package is installed." },
      { cmd: "rpm -qa | grep ssh", desc: "List installed packages whose names contain ssh." },
      { cmd: "rpm -qi httpd", desc: "Show package details." },
      { cmd: "rpm -ql httpd", desc: "List files owned by a package." },
      { cmd: "rpm -qf /etc/httpd/conf/httpd.conf", desc: "Find the package that owns a file." },
      { cmd: "dnf install httpd -y", desc: "Install httpd and its dependencies." },
      { cmd: "dnf remove httpd -y", desc: "Remove httpd." },
      { cmd: "dnf info httpd", desc: "Show repository information about httpd." },
      { cmd: "dnf check-update", desc: "Check for package updates." },
      { cmd: "dnf update -y", desc: "Install all available updates." },
      { cmd: "dnf list installed | grep httpd", desc: "Confirm installed package and version." },
      { cmd: "dnf clean all", desc: "Clear all dnf caches." },
      { cmd: "dnf repolist all", desc: "Show enabled and disabled repositories." },
    ],
  },

  {
    number: 12,
    day: 3,
    title: "Flatpak",
    shortTitle: "Flatpak",
    summary: "Install Flatpak, add remote repositories system-wide and per user, and search, install, list and remove sandboxed desktop applications.",
    objectives: [
      "Install Flatpak and manage system and --user remotes.",
      "Find applications and install or uninstall them from a remote.",
      "Repair installations and remove remotes cleanly.",
    ],
    sections: [
      {
        heading: "12.1 Install Flatpak and add remotes",
        blocks: [
          p("Flatpak distributes desktop applications with their runtimes in sandboxed bundles. Applications come from remotes. A system remote is available to every user; a {{--user}} remote is stored in the user's home and is available only to that user."),
          cmd("dnf install flatpak -y\nflatpak --version", "Installed:\n  flatpak-1.16.0-1.el10.x86_64\n\nComplete!\nFlatpak 1.16.0"),
          cmd("# System-wide Flathub remote\nflatpak remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo\n\n# Per-user remote named repo for harry\nsu - harry\nflatpak remote-add --user --if-not-exists repo https://dl.flathub.org/repo/flathub.flatpakrepo\nexit\n\nflatpak remotes\nflatpak remotes --user", "Name     Options\nflathub  system\n\nName  Options\nrepo  user"),
          table(
            ["Command", "Scope", "What it does"],
            [
              ["flatpak remote-add --if-not-exists flathub URL", "System", "Add a remote for all users"],
              ["flatpak remote-add --user repo URL", "User", "Add a remote only for the current user"],
              ["flatpak remotes", "System", "List system remotes (add --user for user remotes)"],
              ["flatpak remote-ls flathub | head", "Remote", "List applications available in a remote"],
              ["flatpak remote-delete repo", "System or user", "Remove a remote (add --user for a user remote; --force if apps use it)"],
            ]
          ),
        ],
      },
      {
        heading: "12.2 Search, install, list and uninstall",
        blocks: [
          cmd("flatpak search calculator\nflatpak install flathub org.gnome.Calculator -y\nflatpak list\nflatpak info org.gnome.Calculator\nflatpak uninstall org.gnome.Calculator -y\nflatpak list", "Name        Description                              Application ID          Version  Branch  Remotes\nCalculator  Perform arithmetic, scientific calculations  org.gnome.Calculator  46.0     stable  flathub\n\nThe following refs will be installed:\n 1. [i] org.gnome.Calculator/x86_64/stable (flathub)\n...\nInstallation complete.\norg.gnome.Calculator  org.gnome.Calculator  46.0  stable  flathub  system\n...\nUninstall complete."),
          cmd("# Install for only the current user\nflatpak install --user repo org.gnome.Calculator -y\n\n# Clean up unused runtimes or metadata\nflatpak uninstall --unused -y\nflatpak repair", "Deleting unused refs...\nChecking remotes...\nPruning objects\n..."),
          tip("System vs user installs", "{{flatpak install flathub APP}} installs system-wide. Add {{--user}} to install for one user from a user remote. When you uninstall, add {{--user}} if the app was installed for the user only."),
        ],
      },
      {
        heading: "12.3 Remove a remote",
        blocks: [
          cmd("flatpak remote-delete repo --user\nflatpak remote-delete flathub\nflatpak remotes", "Name  Options\nrepo  user\n\n(no output when all remotes are gone)"),
          note("Repair vs reinstall", "{{flatpak repair}} checks installed runtimes and applications and fixes missing or damaged objects. It does not remove applications. Use {{flatpak uninstall --unused}} to remove runtimes that no application needs."),
        ],
      },
    ],
    commands: [
      { cmd: "dnf install flatpak -y", desc: "Install Flatpak." },
      { cmd: "flatpak remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo", desc: "Add the Flathub remote system-wide." },
      { cmd: "flatpak remote-add --user --if-not-exists repo https://dl.flathub.org/repo/flathub.flatpakrepo", desc: "Add a per-user remote named repo." },
      { cmd: "flatpak remotes", desc: "List system remotes." },
      { cmd: "flatpak remotes --user", desc: "List per-user remotes." },
      { cmd: "flatpak remote-ls flathub | head", desc: "List applications available from a remote." },
      { cmd: "flatpak search calculator", desc: "Search remotes for an application." },
      { cmd: "flatpak install flathub org.gnome.Calculator -y", desc: "Install an application system-wide." },
      { cmd: "flatpak list", desc: "List installed applications and runtimes." },
      { cmd: "flatpak uninstall org.gnome.Calculator -y", desc: "Uninstall an application." },
      { cmd: "flatpak repair", desc: "Verify and repair installed Flatpak objects." },
      { cmd: "flatpak remote-delete repo", desc: "Delete a remote (add --user for a per-user remote)." },
    ],
  },

  {
    number: 13,
    day: 3,
    title: "Service Management",
    shortTitle: "Service Management",
    summary: "Control systemd services: start, stop, restart, reload, enable, disable, mask and inspect units with systemctl.",
    objectives: [
      "Start and enable a service at boot in one command.",
      "Distinguish start/stop, restart/reload, enable/disable and mask/unmask.",
      "Inspect unit state and understand what mask really does.",
    ],
    sections: [
      {
        heading: "13.1 systemctl verbs you must know",
        blocks: [
          p("systemd manages services through units. {{systemctl start}} changes the current state only; {{systemctl enable}} changes boot behavior only. Combining them as {{systemctl enable --now httpd}} does both at once."),
          table(
            ["Command", "Effect"],
            [
              ["systemctl start httpd", "Start the service now (not persistent across reboot)"],
              ["systemctl stop httpd", "Stop the service now"],
              ["systemctl restart httpd", "Stop, then start; connections are dropped"],
              ["systemctl reload httpd", "Ask the running service to re-read its configuration without stopping"],
              ["systemctl enable httpd", "Create the boot-time wants symlink"],
              ["systemctl disable httpd", "Remove the boot-time symlink; the service keeps running"],
              ["systemctl enable --now httpd", "Enable and start in one command"],
              ["systemctl disable --now httpd", "Disable and stop in one command"],
              ["systemctl mask httpd", "Link the unit to /dev/null so it cannot be started manually or by dependency"],
              ["systemctl unmask httpd", "Remove the /dev/null link"],
              ["systemctl is-active httpd", "Print active, inactive, failed, activating… (exit 0 only if active)"],
              ["systemctl is-enabled httpd", "Print enabled, disabled, static, masked…"],
              ["systemctl list-units --type=service", "List loaded service units and their state"],
              ["systemctl list-unit-files --type=service", "List installed unit files and enablement state"],
            ]
          ),
          cmd("systemctl enable --now httpd\nsystemctl is-active httpd\nsystemctl is-enabled httpd\nsystemctl status httpd --no-pager", "Created symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\nactive\nenabled\n● httpd.service - The Apache HTTP Server\n     Loaded: loaded (/usr/lib/systemd/system/httpd.service; enabled; preset: disabled)\n     Active: active (running) since Tue 2026-12-15 11:40:02 UTC; 5s ago\n   Main PID: 48211 (httpd)"),
        ],
      },
      {
        heading: "13.2 reload, daemon-reload and mask",
        blocks: [
          p("Use {{reload}} after changing a service's own configuration when the unit supports it; for example, Apache can reload httpd.conf without killing the parent process. Use {{daemon-reload}} after you add or edit a unit file under {{/etc/systemd/system}}, because systemd must re-read its unit definitions."),
          cmd("systemctl reload httpd\nsystemctl mask postfix\nsystemctl is-enabled postfix\nsystemctl start postfix", "Created symlink /etc/systemd/system/postfix.service -> /dev/null.\nmasked\nFailed to start postfix.service: Unit postfix.service is masked.\n\n# Undo the mask\nsystemctl unmask postfix"),
          table(
            ["Situation", "Correct command"],
            [
              ["Apache config changed, keep it running", "systemctl reload httpd"],
              ["New unit file created in /etc/systemd/system", "systemctl daemon-reload"],
              ["Unit must never start, even as a dependency", "systemctl mask unit"],
              ["Service fails to start and state is confusing", "systemctl status unit; journalctl -u unit"],
              ["Show all failed units", "systemctl --failed"],
            ]
          ),
          warn("disable is not mask", "A disabled service can still be started manually or pulled in as a dependency. A masked service is linked to /dev/null and cannot be started at all until you unmask it. Do not mask a service you only want to keep from starting at boot; use disable."),
        ],
      },
      {
        heading: "13.3 Inspecting units",
        blocks: [
          cmd("systemctl list-units --type=service --state=running | head -n 8\nsystemctl list-unit-files --type=service | grep -E 'httpd|sshd|firewalld'\nsystemctl --failed\nsystemctl show httpd -p ActiveState -p UnitFileState -p MainPID", "UNIT                     LOAD   ACTIVE SUB     DESCRIPTION\nsshd.service             loaded active running OpenSSH server daemon\nfirewalld.service        loaded active running firewalld - dynamic firewall daemon\nhttpd.service            loaded active running The Apache HTTP Server\n\nhttpd.service       enabled  enabled\nsshd.service        enabled  enabled\nfirewalld.service   enabled  enabled\n\nActiveState=active\nUnitFileState=enabled\nMainPID=48211"),
          tip("Preset and static units", "{{static}} means the unit has no [Install] section and cannot be enabled; it is started by dependencies or a timer/socket. {{generated}} and {{transient}} units are created at runtime. A timer-enabled oneshot service is often static or disabled while its timer is enabled."),
        ],
      },
    ],
    commands: [
      { cmd: "systemctl start httpd", desc: "Start httpd now." },
      { cmd: "systemctl stop httpd", desc: "Stop httpd now." },
      { cmd: "systemctl restart httpd", desc: "Restart httpd." },
      { cmd: "systemctl reload httpd", desc: "Reload httpd configuration without stopping the service." },
      { cmd: "systemctl enable --now httpd", desc: "Enable at boot and start now." },
      { cmd: "systemctl disable --now httpd", desc: "Disable at boot and stop now." },
      { cmd: "systemctl mask postfix", desc: "Prevent a unit from being started at all." },
      { cmd: "systemctl unmask postfix", desc: "Undo a mask." },
      { cmd: "systemctl is-active httpd", desc: "Check whether httpd is running." },
      { cmd: "systemctl is-enabled httpd", desc: "Check whether httpd is enabled at boot." },
      { cmd: "systemctl status httpd --no-pager", desc: "Show detailed unit status and recent logs." },
      { cmd: "systemctl list-units --type=service", desc: "List loaded service units." },
      { cmd: "systemctl list-unit-files --type=service", desc: "List installed service unit files and enablement state." },
      { cmd: "systemctl daemon-reload", desc: "Reload unit files after changes." },
    ],
  },

  {
    number: 14,
    day: 3,
    title: "Basic Storage Management",
    shortTitle: "Basic Storage",
    summary: "Create GPT or MBR partitions, format them with ext4, mount them now and make the mount persistent in /etc/fstab.",
    objectives: [
      "Inspect disks and partitions with lsblk.",
      "Partition a disk with fdisk using GPT or MBR and refresh the kernel partition table.",
      "Format, mount and persistently mount a file system, with verification commands.",
    ],
    sections: [
      {
        heading: "14.1 Inspect storage and prepare the disk",
        blocks: [
          p("Start with {{lsblk}} to find the new disk (for example {{/dev/sdb}} or an attached loop device). {{lsblk -f}} also shows file systems and UUIDs. The lab attaches a secondary disk or loopback block device for this task."),
          cmd("lsblk\nlsblk -f\nsudo swapoff -a", "NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda      8:0    0   40G  0 disk\n├─sda1   8:1    0    1G  0 part /boot\n└─sda2   8:2    0 38.9G  0 part\n  ├─rhel-root 253:0 0 36.9G 0 lvm /\nsdb      8:16   0    2G  0 disk\nsr0     11:0    1 1024M  0 rom"),
          note("Why swapoff -a?", "Some lab guides disable active swap before partitioning so the kernel does not hold the old partition table busy. It is not needed on a brand-new unused disk. After the lab reboot, swap returns."),
        ],
      },
      {
        heading: "14.2 Partition with fdisk (GPT or MBR)",
        blocks: [
          p("{{fdisk}} is interactive. On a disk smaller than 2 TiB you may use DOS (MBR); the lab asks for GPT, so press {{g}} to create a new GPT disklabel. Then press {{n}} for a new partition, accept the defaults, and press {{w}} to write and exit."),
          cmd("fdisk /dev/sdb", "Welcome to fdisk (util-linux 2.40.2).\nChanges will remain in memory only, until you decide to write them.\nBe careful before using the write command.\n\nDevice does not contain a recognized partition table.\nCreated a new DOS disklabel with disk identifier 0x4a2b1c9d.\n\nCommand (m for help): g\nCreated a new GPT disklabel (GUID: 6C1A4D2E-8F3B-4A5C-9E7D-1B2C3D4E5F60).\n\nCommand (m for help): n\nPartition number (1-128, default 1): 1\nFirst sector (2048-4194303, default 2048): <Enter>\nLast sector, +/-sectors or +/-size{K,M,G,T,P} (2048-4194303, default 4194303): <Enter>\nCreated a new partition 1 of type 'Linux filesystem' and of size 2 GiB.\n\nCommand (m for help): w\nThe partition table has been altered.\nCalling ioctl() to re-read partition table.\nSyncing disks."),
          table(
            ["fdisk key", "Action"],
            [
              ["m", "Help"],
              ["g", "Create a new empty GPT partition table"],
              ["o", "Create a new empty DOS (MBR) partition table"],
              ["n", "New partition"],
              ["t", "Change partition type (for example 31 or 8e for Linux LVM)"],
              ["p", "Print the partition table"],
              ["d", "Delete a partition"],
              ["w", "Write changes and exit"],
              ["q", "Quit without saving"],
            ]
          ),
          cmd("# Make the kernel re-read the new table and inspect\npartprobe /dev/sdb\nlsblk /dev/sdb\nls -l /dev/sdb1", "NAME   MAJ:MIN RM SIZE RO TYPE MOUNTPOINTS\nsdb      8:16   0   2G  0 disk\n└─sdb1   8:17   0   2G  0 part\nbrw-rw----. 1 root disk 8, 17 Dec 15 12:10 /dev/sdb1"),
          note("Loopback devices in cloud labs", "If your setup script created the disk with fallocate and losetup, the disk may be /dev/loopN and its first partition is /dev/loopNp1 (note the p). lsblk shows the exact name."),
        ],
      },
      {
        heading: "14.3 Format with mkfs.ext4",
        blocks: [
          cmd("mkfs.ext4 /dev/sdb1", "mke2fs 1.47.1 (20-May-2024)\nCreating filesystem with 524288 4k blocks and 131072 inodes\nFilesystem UUID: 2b7c9e4a-1d2f-4a6b-8c3e-5f7a9b1c2d3e\nSuperblock backups stored on blocks:\n\t32768, 98304, 163840, 229376, 294912, 819200, 884736\n\nAllocating group tables: done\nWriting inode tables: done\nCreating journal (16384 blocks): done\nWriting superblocks and filesystem accounting information: done"),
          warn("wipefs -a removes signatures", "If a disk or partition contains an old file system signature, {{wipefs -a /dev/sdb1}} erases it. Only use it on the lab disk; it destroys the old file system. Then run mkfs again."),
        ],
      },
      {
        heading: "14.4 Mount now and mount persistently",
        blocks: [
          p("Create the mount point, capture the file system UUID with {{blkid}}, mount it, and add an entry to {{/etc/fstab}}. UUIDs are more stable than device names such as /dev/sdb1, which can change when disks are added."),
          cmd("mkdir -p /mnt/project\nblkid /dev/sdb1\nmount /dev/sdb1 /mnt/project\ndf -hT /mnt/project", "/dev/sdb1: UUID=\"2b7c9e4a-1d2f-4a6b-8c3e-5f7a9b1c2d3e\" BLOCK_SIZE=\"4096\" TYPE=\"ext4\"\nFilesystem     Type  Size  Used Avail Use% Mounted on\n/dev/sdb1      ext4  2.0G   24K  1.9G   1% /mnt/project"),
          cmd("vim /etc/fstab", "UUID=2b7c9e4a-1d2f-4a6b-8c3e-5f7a9b1c2d3e  /mnt/project  ext4  defaults  0  0"),
          table(
            ["fstab field", "Example", "Meaning"],
            [
              ["1. device", "UUID=2b7c-...", "Device spec: UUID=, LABEL=, /dev/sdb1 or an NFS source"],
              ["2. mount point", "/mnt/project", "Existing directory where the file system is attached"],
              ["3. type", "ext4", "File system type: ext4, xfs, swap, nfs, vfat…"],
              ["4. options", "defaults", "Comma-separated mount options, for example defaults,_netdev"],
              ["5. dump", "0", "Backup flag; 0 is standard"],
              ["6. fsck order", "0", "Pass number for fsck at boot; 0 for non-root and virtual file systems"],
            ]
          ),
          cmd("# Test the fstab entry without rebooting\nmount -a\ndf -hT /mnt/project\nfindmnt /mnt/project\n\n# Unmount when finished\numount /mnt/project", "Filesystem     Type  Size  Used Avail Use% Mounted on\n/dev/sdb1      ext4  2.0G   24K  1.9G   1% /mnt/project\nTARGET       SOURCE    FSTYPE OPTIONS\n/mnt/project /dev/sdb1 ext4   rw,relatime"),
          tip("If mount -a prints nothing and exits 0", "The entry is valid. If it prints an error, fix /etc/fstab before rebooting. A bad fstab entry can drop the system into emergency mode."),
        ],
      },
    ],
    commands: [
      { cmd: "lsblk", desc: "List block devices and mount points." },
      { cmd: "lsblk -f", desc: "List block devices with file systems, labels and UUIDs." },
      { cmd: "swapoff -a", desc: "Disable active swap (some lab procedures)." },
      { cmd: "fdisk /dev/sdb", desc: "Open the interactive partition editor; g creates GPT, n creates a partition, w writes." },
      { cmd: "partprobe /dev/sdb", desc: "Ask the kernel to re-read the partition table." },
      { cmd: "wipefs -a /dev/sdb1", desc: "Erase old file system signatures." },
      { cmd: "mkfs.ext4 /dev/sdb1", desc: "Create an ext4 file system." },
      { cmd: "blkid /dev/sdb1", desc: "Show the UUID and file system type." },
      { cmd: "mount /dev/sdb1 /mnt/project", desc: "Mount the file system now." },
      { cmd: "umount /mnt/project", desc: "Unmount the file system." },
      { cmd: "mount -a", desc: "Mount every entry in /etc/fstab that is not mounted yet." },
      { cmd: "df -hT /mnt/project", desc: "Show size, type and usage of the mounted file system." },
      { cmd: "findmnt /mnt/project", desc: "Show the mount source, type and options." },
    ],
  },

  {
    number: 15,
    day: 3,
    title: "Logical Volume Management (LVM)",
    shortTitle: "LVM",
    summary: "Combine a PV, VG and LV, format and persistently mount the logical volume, then extend it online with lvextend -r.",
    objectives: [
      "Explain the PV, VG, LV and physical extent model.",
      "Create a physical volume, volume group and logical volume.",
      "Format, mount persistently and extend an LV with its file system in one step.",
    ],
    sections: [
      {
        heading: "15.1 LVM concepts and workflow",
        blocks: [
          p("LVM adds a flexible layer between disks and file systems. A physical volume (PV) is a disk or partition initialized for LVM. Volume groups (VG) pool one or more PVs into storage. Logical volumes (LV) are carved from a VG and are used like partitions. Storage is allocated in physical extents (PE), usually 4 MiB."),
          cmd("fdisk /dev/sdb", "Command (m for help): g\nCreated a new GPT disklabel.\nCommand (m for help): n\nPartition number (1-128, default 1): 1\nFirst sector: <Enter>\nLast sector: <Enter>\nCreated a new partition 1 of type 'Linux filesystem' and of size 2 GiB.\nCommand (m for help): t\nSelected partition 1\nPartition type or alias (type L to list all): 31\nChanged type of partition 'Linux filesystem' to 'Linux LVM'.\nCommand (m for help): w"),
          table(
            ["Object", "Created with", "Inspect with", "Remove with"],
            [
              ["Physical volume (PV)", "pvcreate /dev/sdb1", "pvs, pvdisplay", "pvremove /dev/sdb1"],
              ["Volume group (VG)", "vgcreate redhat /dev/sdb1", "vgs, vgdisplay", "vgremove redhat"],
              ["Logical volume (LV)", "lvcreate -L 500M -n linux redhat", "lvs, lvdisplay", "lvremove /dev/redhat/linux"],
            ]
          ),
          note("Partition type codes", "In fdisk GPT, type 31 is Linux LVM. On DOS/MBR disks the code is 8e. If the alias does not work, use 31. You can also set the flag with parted: parted /dev/sdb set 1 lvm on."),
        ],
      },
      {
        heading: "15.2 Create PV, VG and LV",
        blocks: [
          cmd("partprobe /dev/sdb\npvcreate /dev/sdb1\npvs\nvgcreate redhat /dev/sdb1\nvgs\nlvcreate -L 500M -n linux redhat\nlvs", "  Physical volume \"/dev/sdb1\" successfully created.\n  PV             VG     Fmt  Attr PSize   PFree\n  /dev/sdb1      redhat lvm2 a--   <2.00g <1.51g\n  Volume group \"redhat\" successfully created\n  VG     #PV #LV #SN Attr   VSize   VFree\n  redhat   1   0   0 wz--n- <2.00g <2.00g\n  Logical volume \"linux\" created.\n  LV    VG     Attr       LSize   Pool Origin Data%  Meta%  Move Log Cpy%Sync Convert\n  linux redhat -wi-a----- 500.00m"),
          cmd("pvdisplay /dev/sdb1 | head -n 8\nvgdisplay redhat | head -n 9\nlvdisplay /dev/redhat/linux | head -n 8\nls -l /dev/redhat/linux", "  --- Physical volume ---\n  PV Name               /dev/sdb1\n  VG Name               redhat\n  PV Size               2.00 GiB / not usable 4.00 MiB\n  Allocatable           yes\n  PE Size               4.00 MiB\n  Total PE              511\n  Free PE               385\n\n  --- Volume group ---\n  VG Name               redhat\n  System ID\n  Format                lvm2\n  VG Size               <2.00 GiB\n  PE Size               4.00 MiB\n  Total PE              511\n  Alloc PE / Size       128 / 500.00 MiB\n  Free  PE / Size       383 / <1.50 GiB\n\n  --- Logical volume ---\n  LV Path               /dev/redhat/linux\n  LV Name               linux\n  VG Name               redhat\n  LV Size               500.00 MiB\nlrwxrwxrwx. 1 root root 7 Dec 15 12:30 /dev/redhat/linux -> ../dm-2"),
        ],
      },
      {
        heading: "15.3 Format, mount and make it persistent",
        blocks: [
          cmd("mkfs.ext4 /dev/redhat/linux\nmkdir -p /mnt/college\nmount /dev/redhat/linux /mnt/college\nblkid /dev/redhat/linux\ndf -hT /mnt/college", "mke2fs 1.47.1 (20-May-2024)\nCreating filesystem with 128000 4k blocks and 32000 inodes\nFilesystem UUID: 7c1e5d2a-3b4f-4c6d-9a8e-0f1b2c3d4e5f\n...\n/dev/mapper/redhat-linux: UUID=\"7c1e5d2a-3b4f-4c6d-9a8e-0f1b2c3d4e5f\" TYPE=\"ext4\"\nFilesystem          Type  Size  Used Avail Use% Mounted on\n/dev/mapper/redhat-linux ext4 436M  24K  392M   1% /mnt/college"),
          cmd("vim /etc/fstab", "UUID=7c1e5d2a-3b4f-4c6d-9a8e-0f1b2c3d4e5f  /mnt/college  ext4  defaults  0  0"),
          cmd("mount -a\nfindmnt /mnt/college", "TARGET       SOURCE                  FSTYPE OPTIONS\n/mnt/college /dev/mapper/redhat-linux ext4   rw,relatime"),
          note("Device mapper names", "/dev/redhat/linux, /dev/mapper/redhat-linux and /dev/dm-N point to the same logical volume. Either the UUID or /dev/redhat/linux works in fstab; UUID survives device renumbering."),
        ],
      },
      {
        heading: "15.4 Extend the LV and file system online",
        blocks: [
          p("{{lvextend -r}} extends the logical volume and calls the file system resize tool (fsadm) for ext4 or XFS. For XFS you can also run {{xfs_growfs /mnt/college}} after lvextend. The logical volume must stay mounted for -r to resize the file system online."),
          cmd("lvextend -r -L +300M /dev/redhat/linux\ndf -hT /mnt/college\nlvs", "  Size of logical volume redhat/linux changed from 500.00 MiB (125 extents) to 800.00 MiB (200 extents).\n  Logical volume redhat/linux successfully resized.\nresize2fs 1.47.1 (20-May-2024)\nFilesystem at /dev/mapper/redhat-linux is mounted on /mnt/college; on-line resizing required\nold_desc_blocks = 1, new_desc_blocks = 2\nThe filesystem on /dev/mapper/redhat-linux is now 204800 (4k) blocks long.\n\nFilesystem            Type  Size  Used Avail Use% Mounted on\n/dev/mapper/redhat-linux ext4 771M   24K  731M   1% /mnt/college\n  LV    VG     Attr       LSize   Pool Origin Data%  Meta%  Move Log Cpy%Sync Convert\n  linux redhat -wi-ao---- 800.00m"),
          table(
            ["Task", "Command"],
            [
              ["Add 300 MiB to an LV", "lvextend -r -L +300M /dev/redhat/linux"],
              ["Set an LV to an absolute size", "lvextend -r -L 800M /dev/redhat/linux"],
              ["Use all free space in the VG", "lvextend -r -l +100%FREE /dev/redhat/linux"],
              ["Remove an LV", "lvremove /dev/redhat/linux"],
              ["Remove a VG (no LVs may remain)", "vgremove redhat"],
              ["Remove a PV", "pvremove /dev/sdb1"],
            ]
          ),
          warn("Resize the file system too", "Without -r (or a separate xfs_growfs/resize2fs), lvs shows a larger LV but df still shows the old file system size. The exam asks for usable space, so resize the file system."),
        ],
      },
    ],
    commands: [
      { cmd: "pvcreate /dev/sdb1", desc: "Initialize a partition as an LVM physical volume." },
      { cmd: "pvs", desc: "Brief physical volume summary." },
      { cmd: "pvdisplay /dev/sdb1", desc: "Detailed physical volume information." },
      { cmd: "vgcreate redhat /dev/sdb1", desc: "Create volume group redhat from the PV." },
      { cmd: "vgs", desc: "Brief volume group summary." },
      { cmd: "vgdisplay redhat", desc: "Detailed volume group information." },
      { cmd: "lvcreate -L 500M -n linux redhat", desc: "Create a 500 MiB logical volume named linux." },
      { cmd: "lvs", desc: "Brief logical volume summary." },
      { cmd: "lvdisplay /dev/redhat/linux", desc: "Detailed logical volume information." },
      { cmd: "mkfs.ext4 /dev/redhat/linux", desc: "Create an ext4 file system on the LV." },
      { cmd: "lvextend -r -L +300M /dev/redhat/linux", desc: "Extend the LV by 300 MiB and resize the file system online." },
      { cmd: "lvremove /dev/redhat/linux", desc: "Remove a logical volume." },
      { cmd: "vgremove redhat", desc: "Remove a volume group." },
    ],
  },

  {
    number: 16,
    day: 4,
    title: "Firewall",
    shortTitle: "Firewall",
    summary: "Open and close services and ports with firewalld, making changes permanent with firewall-cmd --permanent and --reload.",
    objectives: [
      "Inspect zones, services and open ports with firewall-cmd.",
      "Open a service or a custom port at runtime and permanently.",
      "Understand why --permanent and --reload are always used together.",
    ],
    sections: [
      {
        heading: "16.1 firewalld concepts",
        blocks: [
          p("firewalld filters network traffic by zones. The default zone is usually {{public}}. A service is a named set of ports and helper modules (for example http is 80/tcp, https is 443/tcp, ssh is 22/tcp, nfs includes several ports). A port rule opens one port and protocol, such as 83/tcp."),
          cmd("systemctl status firewalld --no-pager | head -n 3\nfirewall-cmd --get-default-zone\nfirewall-cmd --get-active-zones\nfirewall-cmd --list-all", "● firewalld.service - firewalld - dynamic firewall daemon\n     Active: active (running)\npublic\npublic\n  interfaces: ens160\n  services: cockpit dhcpv6-client ssh\n  ports: 8080/tcp\n  masquerade: no\n  rich rules:"),
          cmd("firewall-cmd --list-services\nfirewall-cmd --list-ports\nfirewall-cmd --permanent --list-services", "cockpit dhcpv6-client ssh\n8080/tcp\ncockpit dhcpv6-client ssh"),
          note("Runtime vs permanent", "Commands without {{--permanent}} change only the running firewall and are lost at reload or reboot. Commands with {{--permanent}} change the saved configuration only and do not affect traffic until you run {{firewall-cmd --reload}}."),
        ],
      },
      {
        heading: "16.2 Open and remove services and ports",
        blocks: [
          cmd("# Service changes\nfirewall-cmd --permanent --add-service=http\nfirewall-cmd --permanent --add-service=https\nfirewall-cmd --reload\n\n# Custom port changes\nfirewall-cmd --permanent --add-port=83/tcp\nfirewall-cmd --reload\nfirewall-cmd --list-services\nfirewall-cmd --list-ports\n\n# Remove\nfirewall-cmd --permanent --remove-port=83/tcp\nfirewall-cmd --permanent --remove-service=http\nfirewall-cmd --reload", "success\nsuccess\nsuccess\nsuccess\ncockpit dhcpv6-client http https ssh\n83/tcp"),
          cmd("# Time-limited runtime rule (expires after 10 minutes)\nfirewall-cmd --add-port=8080/tcp --timeout=10m\n\n# Many services at once\nfirewall-cmd --permanent --add-service={nfs,mountd,rpc-bind}\nfirewall-cmd --reload", "success\nsuccess\nsuccess"),
          table(
            ["Command", "Effect"],
            [
              ["firewall-cmd --list-ports", "Show open ports in the default zone (runtime)"],
              ["firewall-cmd --list-services", "Show open services in the default zone (runtime)"],
              ["firewall-cmd --add-service=http", "Open a service now (runtime only)"],
              ["firewall-cmd --permanent --add-service=http", "Open a service in the saved configuration"],
              ["firewall-cmd --add-port=8080/tcp", "Open a port now (runtime only)"],
              ["firewall-cmd --permanent --add-port=83/tcp", "Open 83/tcp in the saved configuration"],
              ["firewall-cmd --permanent --remove-port=83/tcp", "Close 83/tcp in the saved configuration"],
              ["firewall-cmd --reload", "Load the permanent configuration into runtime"],
              ["firewall-cmd --permanent --add-service={nfs,mountd,rpc-bind}", "Brace expansion with --permanent works in bash; each service is added"],
            ]
          ),
          tip("Order that always works", "{{firewall-cmd --permanent --add-port=83/tcp && firewall-cmd --reload && firewall-cmd --query-port=83/tcp}}. The query should print {{yes}}."),
          warn("Ports are not enough for SELinux", "Opening 83/tcp in firewalld lets the packet reach Apache. SELinux must also allow httpd to bind that port (Chapter 17), or httpd fails to start with a permission denied error in its log."),
        ],
      },
    ],
    commands: [
      { cmd: "firewall-cmd --get-active-zones", desc: "Show active zones and their interfaces." },
      { cmd: "firewall-cmd --list-all", desc: "Show all settings for the default zone (runtime)." },
      { cmd: "firewall-cmd --list-ports", desc: "List open ports." },
      { cmd: "firewall-cmd --list-services", desc: "List allowed services." },
      { cmd: "firewall-cmd --permanent --add-port=83/tcp", desc: "Permanently open TCP port 83." },
      { cmd: "firewall-cmd --permanent --remove-port=83/tcp", desc: "Permanently close TCP port 83." },
      { cmd: "firewall-cmd --permanent --add-service=http", desc: "Permanently allow the http service." },
      { cmd: "firewall-cmd --permanent --add-service={nfs,mountd,rpc-bind}", desc: "Permanently allow the NFS services." },
      { cmd: "firewall-cmd --reload", desc: "Apply permanent settings to the running firewall." },
      { cmd: "firewall-cmd --query-port=83/tcp", desc: "Ask whether 83/tcp is open (prints yes or no)." },
    ],
  },
];
