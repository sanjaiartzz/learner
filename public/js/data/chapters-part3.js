import { p, cmd, table, list, tip, warn, note } from "./notesHelpers.js";

export const chaptersPart3 = [
  {
    number: 17,
    day: 4,
    title: "SELinux",
    shortTitle: "SELinux",
    summary: "Switch SELinux modes, label web content correctly, allow Apache to bind a custom port with semanage, and deploy a web app on port 83.",
    objectives: [
      "Check and change SELinux mode with getenforce, setenforce and /etc/selinux/config.",
      "Inspect and restore file contexts for web content.",
      "Allow httpd to listen on a custom port such as 83 using semanage port.",
    ],
    sections: [
      {
        heading: "17.1 SELinux modes",
        blocks: [
          p("SELinux is a mandatory access control layer. Even when traditional permissions and firewalld allow a connection, SELinux checks a label-based policy. It has three modes: Enforcing (deny and log), Permissive (allow but log denials) and Disabled (no policy at boot)."),
          cmd("getenforce\nsestatus | head -n 5\nsetenforce 1        # or: setenforce Enforcing\ngetenforce\nsetenforce 0        # temporarily Permissive\ngetenforce", "Enforcing\nSELinux status:                 enabled\nSELinuxfs mount:                /sys/fs/selinux\nSELinux root directory:         /etc/selinux\nLoaded policy name:             targeted\nCurrent mode:                   enforcing\n\nEnforcing\nPermissive"),
          cmd("vim /etc/selinux/config", "# This file controls the state of SELinux on the system.\nSELINUX=enforcing\nSELINUXTYPE=targeted"),
          table(
            ["Mode", "setenforce value", "Behavior", "How to make it last"],
            [
              ["Enforcing", "1 or Enforcing", "Deny policy violations and audit them", "/etc/selinux/config: SELINUX=enforcing"],
              ["Permissive", "0 or Permissive", "Allow violations and log what would be denied", "SELINUX=permissive, then reboot"],
              ["Disabled", "N/A", "No SELinux checks", "SELINUX=disabled, then reboot"],
            ]
          ),
          warn("setenforce is temporary", "{{setenforce}} changes only the running mode. Edit {{/etc/selinux/config}} for persistence; changing between Enforcing/Permissive and Disabled requires a reboot and may require a full file-system relabel."),
        ],
      },
      {
        heading: "17.2 File contexts and booleans",
        blocks: [
          p("Every file and process has a context such as {{system_u:object_r:httpd_sys_content_t:s0}}. Apache can read files labeled {{httpd_sys_content_t}}. Files under {{/var/www/html}} normally get this label automatically. After copying or cloning content, run {{restorecon}} to apply the default policy label."),
          cmd("ls -Z /var/www/html\nrestorecon -Rv /var/www/html\nls -Z /var/www/html/index.html", "unconfined_u:object_r:httpd_sys_content_t:s0 index.html\nRelabeled /var/www/html/index.html from unconfined_u:object_r:user_home_t:s0 to unconfined_u:object_r:httpd_sys_content_t:s0\nunconfined_u:object_r:httpd_sys_content_t:s0 index.html"),
          cmd("# If web content lives outside /var/www/html, add a persistent rule\nsemanage fcontext -a -t httpd_sys_content_t \"/web(/.*)?\"\nrestorecon -Rv /web\n\n# Booleans: allow httpd to make outbound network connections\ngetsebool -a | grep httpd_can_network_connect\nsetsebool -P httpd_can_network_connect on", "httpd_can_network_connect --> off"),
          note("restorecon vs chcon", "{{chcon}} changes a label once and can be lost after a relabel. Prefer {{semanage fcontext}} plus {{restorecon}} for changes that must survive."),
        ],
      },
      {
        heading: "17.3 semanage: allow a custom port",
        blocks: [
          p("SELinux restricts which ports each daemon may bind. By default httpd may bind ports labeled {{http_port_t}} such as 80, 443 and 8080. To let httpd listen on another port, add that port to the {{http_port_t}} type with {{semanage port}}."),
          cmd("# List the ports httpd is allowed to bind\nsemanage port -l | grep http_port_t", "http_port_t                    tcp      80, 81, 443, 488, 8008, 8009, 8443, 9000\nhttp_port_t                    tcp      8080\nhttp_port_t                    udp      443, 488, 8008, 8009"),
          cmd("# Allow TCP port 83 for httpd\nsemanage port -a -t http_port_t -p tcp 83\n\n# Verify\nsemanage port -l | grep http_port_t\n\n# Remove the rule when it is no longer needed\nsemanage port -d -t http_port_t -p tcp 83", "http_port_t                    tcp      83, 80, 81, 443, 488, 8008, 8009, 8443, 9000\nhttp_port_t                    tcp      8080\nhttp_port_t                    udp      443, 488, 8008, 8009"),
          table(
            ["semanage port option", "Purpose"],
            [
              ["-l", "List port type definitions (pipe to grep http_port_t)"],
              ["-a -t http_port_t -p tcp 83", "Add a new allowed port"],
              ["-m -t http_port_t -p tcp 83", "Modify an existing port definition"],
              ["-d -t http_port_t -p tcp 83", "Delete an allowed port"],
            ]
          ),
          note("If -a fails", "If semanage prints \"Port tcp/83 already defined\", the port already has a type. Use {{semanage port -l | grep 83}} to see it. If it belongs to another type and is not in use, delete that rule or modify the type with {{-m}}."),
        ],
      },
      {
        heading: "17.4 Guided lab: Apache on custom port 83 with a Git web app",
        blocks: [
          p("This is the Day 4 capstone-style task. It combines SELinux, firewalld, Apache and a web deployment. Read every step before starting. The default configuration listens on port 80 and serves {{/var/www/html}}."),
          cmd("# 1. Packages and enforcing mode\nsetenforce 1\ndnf install -y httpd git policycoreutils-python-utils\n\n# 2. Change the listening port in httpd.conf\nvim /etc/httpd/conf/httpd.conf\n# Change:  Listen 80\n# To:      Listen 83\n\n# 3. Deploy the web app\ngit clone https://github.com/example/rhel-webapp.git /var/www/html\n# Or: replace the default page\necho \"<h1>RHCSA Apache on port 83</h1>\" > /var/www/html/index.html\nrestorecon -Rv /var/www/html\n\n# 4. Allow port 83 in SELinux and firewalld\nsemanage port -a -t http_port_t -p tcp 83\nfirewall-cmd --permanent --add-port=83/tcp\nfirewall-cmd --reload\n\n# 5. Validate, enable, start and test\nhttpd -t\nsystemctl enable --now httpd\ncurl http://localhost:83/", "<h1>RHCSA Apache on port 83</h1>\nSyntax OK\nCreated symlink /etc/systemd/system/multi-user.target.wants/httpd.service -> /usr/lib/systemd/system/httpd.service.\n<h1>RHCSA Apache on port 83</h1>"),
          cmd("# Troubleshooting commands\nss -ltnp | grep :83\nsystemctl status httpd --no-pager | tail -n 5\njournalctl -u httpd -n 20 --no-pager\ngetenforce\nfirewall-cmd --query-port=83/tcp\nsemanage port -l | grep http_port_t", "LISTEN 0 511 *:83 *:* users:((\"httpd\",pid=51204,fd=4))\n● httpd.service - The Apache HTTP Server\n     Active: active (running)\nhttp_port_t tcp 83, 80, 81, 443, ...\nyes"),
          tip("Check the order when Apache will not start", "1) {{httpd -t}} for syntax. 2) {{getenforce}} and {{semanage port -l | grep 83}} for SELinux. 3) {{ss -ltnp | grep :83}} for the listening socket. 4) {{journalctl -u httpd -n 30}} tells you whether the failure is a port bind, a missing module or a bad config line."),
          warn("Git clone destination", "{{git clone URL /var/www/html}} works only when {{/var/www/html}} is empty. Remove old files first. If your repository contains a subfolder with the site, copy that folder's contents into /var/www/html, run {{restorecon -Rv /var/www/html}}, and restart or reload httpd."),
        ],
      },
    ],
    commands: [
      { cmd: "getenforce", desc: "Show the current SELinux mode." },
      { cmd: "setenforce 1", desc: "Switch to Enforcing mode now (temporary)." },
      { cmd: "setenforce 0", desc: "Switch to Permissive mode now (temporary)." },
      { cmd: "sestatus", desc: "Show SELinux status, policy and mode." },
      { cmd: "ls -Z /var/www/html", desc: "Show SELinux contexts of web content." },
      { cmd: "restorecon -Rv /var/www/html", desc: "Restore default SELinux contexts recursively." },
      { cmd: "semanage port -l | grep http_port_t", desc: "List ports httpd may bind." },
      { cmd: "semanage port -a -t http_port_t -p tcp 83", desc: "Allow httpd to bind TCP port 83." },
      { cmd: "semanage port -d -t http_port_t -p tcp 83", desc: "Remove the port 83 SELinux rule." },
      { cmd: "semanage port -m -t http_port_t -p tcp 83", desc: "Modify an existing port definition." },
      { cmd: "setsebool -P httpd_can_network_connect on", desc: "Persistently allow httpd outbound network connections." },
      { cmd: "httpd -t", desc: "Test the Apache configuration syntax." },
      { cmd: "curl http://localhost:83/", desc: "Fetch the custom-port web page." },
    ],
  },

  {
    number: 18,
    day: 4,
    title: "NFS & autofs",
    shortTitle: "NFS & autofs",
    summary: "Export a directory over NFS, open the firewall services, and mount the share persistently on a client either in fstab or with autofs.",
    objectives: [
      "Export a directory with /etc/exports and exportfs.",
      "Allow NFS through firewalld and start nfs-server.",
      "Mount an NFS share persistently with /etc/fstab or an autofs indirect map.",
    ],
    sections: [
      {
        heading: "18.1 NFS server: install, export and start",
        blocks: [
          p("NFS shares directories over the network. The server runs {{nfs-server}} and reads {{/etc/exports}}. Each line is an export path followed by client specifications and options in parentheses. {{exportfs -r}} re-reads the file and applies changes."),
          cmd("dnf install -y nfs-utils\nmkdir -p /nfs\nchmod 755 /nfs\nvim /etc/exports", "/nfs  *.lab.example.com(rw,sync,no_root_squash)\n\n# For same-VM practice, also allow the local loopback client:\n/nfs  127.0.0.1(rw,sync,no_root_squash)"),
          table(
            ["Export option", "Meaning"],
            [
              ["rw", "Read-write access (ro is read-only)"],
              ["sync", "Reply only after data is written to stable storage"],
              ["no_root_squash", "A remote root user keeps root privileges on the share"],
              ["root_squash", "Map remote root to the anonymous user (default)"],
              ["no_subtree_check", "Disable subtree checking; often improves reliability"],
              ["*", "Wildcard matching any client"],
              ["*.lab.example.com", "Wildcard matching hosts in that DNS domain"],
            ]
          ),
          cmd("exportfs -r\nexportfs -v\nexportfs -s\n\n# Firewall\nfirewall-cmd --permanent --add-service={nfs,mountd,rpc-bind}\nfirewall-cmd --reload\nfirewall-cmd --list-services\n\n# Start the service\nsystemctl enable --now nfs-server\nsystemctl is-active nfs-server", "exportfs: /etc/exports:1: unknown keyword \"...\" (only if the file has a typo)\n/nfs   <world>(sync,wdelay,hide,no_subtree_check,sec=sys,rw,secure,no_root_squash,no_all_squash)\n/nfs  127.0.0.1(sync,wdelay,hide,no_subtree_check,sec=sys,rw,secure,no_root_squash,no_all_squash)\n/nfs   *.lab.example.com(rw,sync,no_root_squash)\n/nfs   127.0.0.1(rw,sync,no_root_squash)\n\ncockpit dhcpv6-client mountd nfs rpc-bind ssh\nactive"),
          cmd("# On a client, discover the exports\nshowmount -e 192.168.122.10", "Export list for 192.168.122.10:\n/nfs *.lab.example.com,127.0.0.1"),
          note("Server and client on one VM", "The lab generator creates a single-VM version of this task: it exports /nfs to *.lab.example.com as required and adds 127.0.0.1(rw,sync,no_root_squash) so the same machine can mount its own share for automatic grading. In a two-VM class, run the server steps on servera and the client steps on serverb."),
        ],
      },
      {
        heading: "18.2 NFS client: persistent mount with /etc/fstab",
        blocks: [
          cmd("dnf install -y nfs-utils\nmkdir -p /root/data\nmount -t nfs 192.168.122.10:/nfs /root/data\ndf -hT /root/data\nls /root/data", "Filesystem            Type  Size  Used Avail Use% Mounted on\n192.168.122.10:/nfs   nfs4  2.0G   24K  1.9G   1% /root/data\nproof.txt"),
          cmd("vim /etc/fstab", "192.168.122.10:/nfs  /root/data  nfs  defaults,_netdev  0  0\n# For the single-VM lab:\n127.0.0.1:/nfs        /root/data  nfs  defaults,_netdev  0  0"),
          cmd("mount -a\nfindmnt /root/data\numount /root/data", "TARGET     SOURCE                FSTYPE OPTIONS\n/root/data 192.168.122.10:/nfs   nfs4   rw,relatime,vers=4.2,..."),
          p("{{_netdev}} tells systemd that the mount needs the network, so it is not attempted before networking is available. {{defaults}} covers read-write, suid, exec, auto and nouser."),
        ],
      },
      {
        heading: "18.3 autofs: mount on demand",
        blocks: [
          p("autofs mounts an NFS share when a user accesses its mount point, and unmounts it after an idle timeout. An indirect map mounts keys under a base directory. The master file names the base directory and the map file; the map file lists each key and its NFS source."),
          cmd("dnf install -y autofs\n\n# Master file: base directory /root uses map /etc/auto.nfs\nvim /etc/auto.master.d/nfs.autofs\n/root  /etc/auto.nfs\n\n# Map file: key data becomes /root/data\nvim /etc/auto.nfs\ndata  -fstype=nfs,rw,vers=4  127.0.0.1:/nfs\n\nsystemctl enable --now autofs\nls /root/data\nfindmnt /root/data", "proof.txt\nTARGET     SOURCE           FSTYPE OPTIONS\n/root/data 127.0.0.1:/nfs    nfs4   rw,relatime,vers=4.2,..."),
          table(
            ["File", "Example line", "Meaning"],
            [
              ["/etc/auto.master.d/nfs.autofs", "/root  /etc/auto.nfs", "Mount keys from /etc/auto.nfs under /root"],
              ["/etc/auto.nfs", "data -fstype=nfs,rw 127.0.0.1:/nfs", "Accessing /root/data triggers the mount"],
              ["Direct map alternative", "/- /etc/auto.direct", "Map entries contain full paths such as /root/data"],
            ]
          ),
          tip("Indirect vs direct map", "Indirect map: the master file gives a base directory and each map key is relative to it. Direct map: master uses {{/-}} and every map key is an absolute path. The lab uses the indirect map."),
        ],
      },
    ],
    commands: [
      { cmd: "dnf install -y nfs-utils", desc: "Install NFS server and client tools." },
      { cmd: "systemctl enable --now nfs-server", desc: "Enable and start the NFS server." },
      { cmd: "exportfs -r", desc: "Re-read /etc/exports and apply changes." },
      { cmd: "exportfs -v", desc: "Show active exports and their options." },
      { cmd: "showmount -e 192.168.122.10", desc: "List exports offered by an NFS server." },
      { cmd: "firewall-cmd --permanent --add-service={nfs,mountd,rpc-bind}", desc: "Allow NFS-related services through the firewall." },
      { cmd: "mount -t nfs 192.168.122.10:/nfs /root/data", desc: "Mount an NFS export manually." },
      { cmd: "findmnt /root/data", desc: "Verify the NFS mount and its options." },
      { cmd: "dnf install -y autofs", desc: "Install autofs for on-demand mounts." },
      { cmd: "systemctl enable --now autofs", desc: "Enable and start autofs." },
    ],
  },

  {
    number: 19,
    day: 4,
    title: "Troubleshooting (Root Password Break & Boot Rescue)",
    shortTitle: "Troubleshooting",
    summary: "Recover a forgotten root password from the GRUB menu, relabel SELinux, make the GRUB menu visible and enable SSH root login.",
    objectives: [
      "Interrupt GRUB and boot with rd.break or init=/bin/bash.",
      "Reset the root password and schedule an SELinux relabel.",
      "Set GRUB_TIMEOUT persistently and enable PermitRootLogin yes for sshd.",
    ],
    sections: [
      {
        heading: "19.1 When you cannot log in as root",
        blocks: [
          p("If the root password is unknown or root is locked, and you have console access to the VM, you can boot into a rescue shell from the GRUB menu. You must be at the VM console or a serial console; SSH is not available for this procedure. Reboot the system and interrupt GRUB."),
          list(
            [
              "Reboot with {{reboot}} (or use the cloud console's reset button).",
              "At the GRUB boot menu, highlight the RHEL entry and press {{e}} to edit it.",
              "Find the line that starts with {{linux}} (or {{linuxefi}}) and move to its end.",
              "Add {{rd.break}} (initramfs break) or replace {{ro}} with {{rw init=/bin/bash}} (early shell).",
              "Press {{Ctrl+X}} or {{F10}} to boot with the edited entry.",
            ],
            true
          ),
          tip("Key difference", "{{rd.break}} stops in the initramfs before the real root is mounted, so you must remount and chroot through /sysroot. {{init=/bin/bash}} starts bash as PID 1 with the real root mounted at /, usually read-only; remount it read-write."),
        ],
      },
      {
        heading: "19.2 Method A: rd.break through /sysroot",
        blocks: [
          p("With {{rd.break}}, the real root file system is mounted read-only at {{/sysroot}}. Remount it read-write, chroot into it, reset the password, create the autorelabel marker and exit cleanly."),
          cmd("# GRUB: append rd.break to the linux line, then Ctrl+X\nswitch_root:/# mount -o remount,rw /sysroot\nswitch_root:/# chroot /sysroot\nsh-5.2# passwd root\nChanging password for user root.\nNew password: redhat\nRetype new password: redhat\npasswd: all authentication tokens updated successfully.\nsh-5.2# touch /.autorelabel\nsh-5.2# exit\nexit", "switch_root:/# mount -o remount,rw /sysroot\nswitch_root:/# chroot /sysroot\nsh-5.2# passwd root\nNew password: \nRetype new password: \npasswd: all authentication tokens updated successfully.\nsh-5.2# touch /.autorelabel\nsh-5.2# exit\nexit"),
          note("Why /.autorelabel?", "With SELinux enforcing, the new /etc/shadow may get the wrong label because SELinux is not active in the rescue environment. Creating /.autorelabel makes the next boot relabel every file before login is allowed. The reboot can take several minutes; be patient."),
        ],
      },
      {
        heading: "19.3 Method B: init=/bin/bash",
        blocks: [
          p("Replace {{ro}} with {{rw init=/bin/bash}} on the kernel line. The kernel starts bash as PID 1. The root file system is normally mounted read-only, so remount it read-write. After changing the password, create the relabel marker and continue with the normal init process."),
          cmd("bash-5.2# mount -o remount,rw /\nbash-5.2# passwd root\nbash-5.2# touch /.autorelabel\nbash-5.2# exec /sbin/init", "bash-5.2# mount -o remount,rw /\nbash-5.2# passwd root\nNew password: \nRetype new password: \npasswd: all authentication tokens updated successfully.\nbash-5.2# touch /.autorelabel\nbash-5.2# exec /sbin/init"),
          warn("No reboot command needed here", "In a bash-as-PID-1 shell there is no service manager running. {{exec /sbin/init}} replaces bash with systemd and continues the boot. If you reboot immediately without relabeling, login may fail under enforcing SELinux."),
          cmd("# After boot: verify the password works and root is not locked\nsu - root\npasswd -S root\nlast reboot | head -n 2", "Password: \nroot PS 2026-12-15 0 99999 7 -1 (Password set.)\nreboot   system boot  6.12.0-55.9.1.el10_0.x86_64 Tue Dec 15 13:02   still running"),
        ],
      },
      {
        heading: "19.4 Make the GRUB menu visible and enable SSH root login",
        blocks: [
          p("{{/etc/default/grub}} controls the boot menu. {{GRUB_TIMEOUT}} is the number of seconds the menu waits; {{GRUB_TIMEOUT_STYLE=hidden}} hides it until a key is pressed. To give yourself time to press {{e}}, set a timeout such as 5 seconds and remove or comment out the hidden style. Then regenerate the GRUB configuration."),
          cmd("vim /etc/default/grub", "GRUB_TIMEOUT=5\nGRUB_DISTRIBUTOR=\"Red Hat Enterprise Linux\"\nGRUB_DEFAULT=saved\nGRUB_DISABLE_SUBMENU=true\n# GRUB_TIMEOUT_STYLE=hidden   # keep the menu visible\nGRUB_TERMINAL_OUTPUT=\"console\"\nGRUB_CMDLINE_LINUX=\"crashkernel=1G-4G:192M,4G-64G:256M,64G-:512M resume=/dev/mapper/rhel-swap rd.lvm.lv=rhel/root rd.lvm.lv=rhel/swap rhgb quiet\""),
          cmd("# BIOS/legacy boot\ngrub2-mkconfig -o /boot/grub2/grub.cfg\n\n# UEFI boot\ngrub2-mkconfig -o /boot/efi/EFI/redhat/grub.cfg\n\n# Check the generated timeout\ngrep -E \"^[[:space:]]*set timeout=\" /boot/grub2/grub.cfg", "Generating grub configuration file ...\nFound linux image: /boot/vmlinuz-6.12.0-55.9.1.el10_0.x86_64\nFound initrd image: /boot/initramfs-6.12.0-55.9.1.el10_0.x86_64.img\nAdding boot menu entry for UEFI Firmware Settings ...\ndone\nset timeout=5"),
          cmd("# SSH root login\nvim /etc/ssh/sshd_config\n# Set: PermitRootLogin yes\n\nsshd -t\nsystemctl reload sshd\nsshd -T | grep -i permitrootlogin\n\n# Check drop-ins that might override the main file\ngrep -Rni \"PermitRootLogin\" /etc/ssh/sshd_config /etc/ssh/sshd_config.d/", "permitrootlogin yes\n/etc/ssh/sshd_config:PermitRootLogin yes"),
          tip("Drop-ins win when they come first", "RHEL 9 and 10 sshd_config often starts with {{Include /etc/ssh/sshd_config.d/*.conf}}. sshd uses the first value it reads, so a cloud-init drop-in that says PermitRootLogin no will override your edit in the main file. Change or remove that drop-in too, then reload sshd and confirm with {{sshd -T}}."),
        ],
      },
    ],
    commands: [
      { cmd: "mount -o remount,rw /sysroot", desc: "In rd.break, make the real root file system writable." },
      { cmd: "chroot /sysroot", desc: "Enter the real root file system from the initramfs rescue shell." },
      { cmd: "passwd root", desc: "Set a new root password." },
      { cmd: "touch /.autorelabel", desc: "Schedule an SELinux relabel on the next boot." },
      { cmd: "mount -o remount,rw /", desc: "In init=/bin/bash, remount the root file system writable." },
      { cmd: "exec /sbin/init", desc: "Replace the rescue bash with systemd to continue booting." },
      { cmd: "grub2-mkconfig -o /boot/grub2/grub.cfg", desc: "Regenerate GRUB config on BIOS systems." },
      { cmd: "grub2-mkconfig -o /boot/efi/EFI/redhat/grub.cfg", desc: "Regenerate GRUB config on UEFI systems." },
      { cmd: "sshd -t", desc: "Test sshd configuration syntax." },
      { cmd: "sshd -T | grep -i permitrootlogin", desc: "Show the effective SSH root login setting." },
      { cmd: "systemctl reload sshd", desc: "Apply sshd_config changes." },
    ],
  },

  {
    number: 20,
    day: 5,
    title: "Logs Management",
    shortTitle: "Log Management",
    summary: "Read the journal with journalctl, send custom messages, find syslog files, receive remote logs on port 514 and rotate logs.",
    objectives: [
      "Filter journal entries by priority, time, unit and count.",
      "Send messages with logger and find them in journalctl and rsyslog files.",
      "Configure rsyslog to receive UDP and TCP syslog on port 514 and rotate logs with logrotate.",
    ],
    sections: [
      {
        heading: "20.1 Syslog severity levels",
        blocks: [
          p("syslog priorities are numbered from 0 (most severe) to 7 (debug). The numbered levels 1–7 cover alert through debug; level 0 is emergency. When you filter with {{-p err}}, journalctl includes err and every level more severe than err (0 through 3)."),
          table(
            ["Number", "Name", "Keyword", "Meaning"],
            [
              ["0", "Emergency", "emerg", "System is unusable"],
              ["1", "Alert", "alert", "Action must be taken immediately"],
              ["2", "Critical", "crit", "Critical conditions"],
              ["3", "Error", "err", "Error conditions"],
              ["4", "Warning", "warning", "Warning conditions"],
              ["5", "Notice", "notice", "Normal but significant condition"],
              ["6", "Informational", "info", "Informational messages"],
              ["7", "Debug", "debug", "Debug-level messages"],
            ]
          ),
          cmd("man 3 syslog\nman journalctl", ""),
        ],
      },
      {
        heading: "20.2 journalctl: reading the systemd journal",
        blocks: [
          p("The journal collects messages from the kernel, early boot, systemd units and services that log to the journal. By default on RHEL it is stored in {{/run/log/journal}}, which is volatile; create {{/var/log/journal}} and restart journald if you need logs to survive a reboot."),
          cmd("journalctl -n 5\njournalctl -f\njournalctl -p err --since today\njournalctl -p err --since \"-1 hour\"\njournalctl -u sshd --since today\njournalctl -b -1 -p err\njournalctl --disk-usage", "Dec 15 13:10:01 workstation systemd[1]: Starting dnf makecache...\nDec 15 13:10:02 workstation dnf[52110]: Metadata cache refreshed recently.\n...\nDec 15 13:15:22 workstation student[52201]: Test error message\n-- Logs begin at Tue 2026-12-15 08:01:12 UTC. --\nDec 15 13:15:22 workstation student[52201]: Test error message\n-- No entries --\nArchive: 18.2M"),
          table(
            ["journalctl option", "Effect"],
            [
              ["-n 5", "Show the last 5 entries"],
              ["-f", "Follow new entries (like tail -f); press Ctrl+C to stop"],
              ["-p err", "Show priority err and more severe (0–3); also emerg, alert, crit"],
              ["--since today", "Entries since 00:00 today"],
              ["--since \"-1 hour\"", "Entries from the last hour"],
              ["--since \"2026-12-15 09:00\" --until \"2026-12-15 10:00\"", "Entries in a time window"],
              ["-u sshd", "Entries for one systemd unit"],
              ["-b", "Entries from the current boot; -b -1 is the previous boot"],
              ["-k", "Kernel messages only"],
              ["-o verbose / -o json-pretty", "Detailed or JSON output"],
              ["--no-pager", "Print directly instead of opening less"],
            ]
          ),
        ],
      },
      {
        heading: "20.3 logger: create a log entry and filter it",
        blocks: [
          cmd("logger -p user.err \"Test error message\"\njournalctl -p err --since \"-1 hour\" | grep \"Test error message\"\njournalctl -p err -n 5 --no-pager", "Dec 15 13:15:22 workstation student[52201]: Test error message\nDec 15 13:15:22 workstation student[52201]: Test error message\nDec 15 13:15:22 workstation student[52201]: Test error message"),
          cmd("# Other logger options\nlogger -p local0.notice -t rhcsa-lab \"Lab started\"\nlogger --server 127.0.0.1 --port 514 --udp \"UDP test message\"\nlogger --server 127.0.0.1 --port 514 --tcp \"TCP test message\"", ""),
          p("{{-p facility.severity}} sets the syslog facility and priority. {{-t tag}} sets the program tag shown in brackets. {{user.err}} means facility user and severity err, so the entry appears in {{journalctl -p err}}."),
        ],
      },
      {
        heading: "20.4 rsyslog and the classic log files",
        blocks: [
          p("rsyslog writes text log files from rules in {{/etc/rsyslog.conf}} and drop-ins in {{/etc/rsyslog.d/}}. The main configuration loads modules, receives messages from the journal or sockets, and routes them by facility and priority."),
          table(
            ["File", "Typical contents"],
            [
              ["/var/log/messages", "Most general system messages"],
              ["/var/log/secure", "Authentication, sshd and sudo messages"],
              ["/var/log/maillog", "Mail server messages"],
              ["/var/log/cron", "Cron job execution messages"],
              ["/var/log/boot.log", "Boot messages from services"],
              ["/var/log/audit/audit.log", "SELinux and auditd events"],
              ["/etc/rsyslog.conf", "Main rsyslog configuration"],
              ["/etc/rsyslog.d/*.conf", "Drop-in configuration files"],
            ]
          ),
          cmd("grep -vE '^\\s*(#|$)' /etc/rsyslog.conf | head -n 20\nsystemctl status rsyslog --no-pager | head -n 3\nlogger -p user.err \"Test error message\"\ngrep \"Test error message\" /var/log/messages | tail -n 1", "*.info;mail.none;authpriv.none;cron.none                /var/log/messages\nauthpriv.*                                              /var/log/secure\nmail.*                                                  -/var/log/maillog\ncron.*                                                  /var/log/cron\n\n● rsyslog.service - System Logging Service\n     Active: active (running)\nDec 15 13:16:10 workstation student[52231]: Test error message"),
        ],
      },
      {
        heading: "20.5 Receive remote logs on UDP and TCP port 514",
        blocks: [
          p("To act as a central log server, rsyslog must load the UDP and TCP input modules and listen on port 514. Then add a rule that stores messages received through those inputs. The default RHEL {{/etc/rsyslog.conf}} already contains commented examples for imudp and imtcp."),
          cmd("vim /etc/rsyslog.conf", "# Load and start the UDP and TCP listeners on port 514\nmodule(load=\"imudp\")\ninput(type=\"imudp\" port=\"514\")\nmodule(load=\"imtcp\")\ninput(type=\"imtcp\" port=\"514\")\n\n# Store logs that arrive over the network under /var/log/remote/<host>/<program>.log\ntemplate(name=\"RemoteLogs\" type=\"string\" string=\"/var/log/remote/%HOSTNAME%/%PROGRAMNAME%.log\")\nif ($inputname == \"imudp\" or $inputname == \"imtcp\") then {\n    action(type=\"omfile\" dynaFile=\"RemoteLogs\")\n    stop\n}"),
          cmd("mkdir -p /var/log/remote\nchmod 755 /var/log/remote\nrsyslogd -N1\nsystemctl restart rsyslog\nss -lntu | grep \":514\"", "rsyslogd: version 8.2506.0, config validation run (level 1), master config /etc/rsyslog.conf\nrsyslogd: End of config validation run. Bye.\nudp   UNCONN 0 0 0.0.0.0:514 0.0.0.0:*\ntcp   LISTEN 0 25 0.0.0.0:514 0.0.0.0:*"),
          cmd("# Test from the same host\nlogger --server 127.0.0.1 --port 514 --udp \"UDP remote test\"\nlogger --server 127.0.0.1 --port 514 --tcp \"TCP remote test\"\nsleep 1\ngrep -R \"remote test\" /var/log/remote", "/var/log/remote/workstation/logger: ... UDP remote test\n/var/log/remote/workstation/logger: ... TCP remote test"),
          tip("Clients and firewalld", "On each client, add {{*.* @@servera.lab.example.com:514}} for TCP or {{*.* @servera.lab.example.com:514}} for UDP to forward all logs. On the server, allow 514/udp and 514/tcp in firewalld if remote clients must reach it: {{firewall-cmd --permanent --add-port={514/udp,514/tcp} && firewall-cmd --reload}}. The lab's local test uses 127.0.0.1, so this is optional for grading."),
          note("Config check safety", "{{rsyslogd -N1}} validates the configuration without starting the daemon. If it reports an error, fix the line before restarting so you do not lose logging."),
        ],
      },
      {
        heading: "20.6 logrotate",
        blocks: [
          p("logrotate prevents log files from filling the disk. The main file is {{/etc/logrotate.conf}}; package drop-ins live in {{/etc/logrotate.d/}}. A typical stanza names the log file and a block of directives. The {{cron.daily}} job runs logrotate once per day."),
          cmd("cat /etc/logrotate.d/httpd\nlogrotate -d /etc/logrotate.conf 2>&1 | head -n 10\nlogrotate -f /etc/logrotate.d/httpd", "/var/log/httpd/*log {\n    missingok\n    notifempty\n    sharedscripts\n    postrotate\n        /bin/systemctl reload httpd.service > /dev/null 2>&1 || true\n    endscript\n}"),
          table(
            ["Directive", "Meaning"],
            [
              ["daily / weekly / monthly", "How often to rotate"],
              ["rotate 4", "Keep this many old versions"],
              ["compress", "Compress rotated files with gzip"],
              ["missingok", "Do not report an error if the log file is missing"],
              ["notifempty", "Do not rotate an empty file"],
              ["create 0640 root adm", "Create a new empty log with these mode, owner and group"],
              ["postrotate … endscript", "Commands to run after rotation, often reload the service"],
            ]
          ),
          cmd("logrotate -d /etc/logrotate.d/httpd     # debug: no changes\nlogrotate -f /etc/logrotate.d/httpd     # force rotation now", ""),
        ],
      },
    ],
    commands: [
      { cmd: "journalctl -n 5", desc: "Show the five most recent journal entries." },
      { cmd: "journalctl -f", desc: "Follow the journal live." },
      { cmd: "journalctl -p err --since today", desc: "Show errors and more severe messages since midnight." },
      { cmd: "journalctl -p err --since \"-1 hour\"", desc: "Show errors from the last hour." },
      { cmd: "journalctl -u sshd --no-pager", desc: "Show journal entries for one unit." },
      { cmd: "logger -p user.err \"Test error message\"", desc: "Write a user.err message to the journal." },
      { cmd: "logger --server 127.0.0.1 --port 514 --udp \"test\"", desc: "Send a UDP syslog test message." },
      { cmd: "logger --server 127.0.0.1 --port 514 --tcp \"test\"", desc: "Send a TCP syslog test message." },
      { cmd: "rsyslogd -N1", desc: "Validate /etc/rsyslog.conf syntax." },
      { cmd: "systemctl restart rsyslog", desc: "Restart rsyslog after a configuration change." },
      { cmd: "ss -lntu | grep \":514\"", desc: "Confirm TCP and UDP listeners on port 514." },
      { cmd: "logrotate -d /etc/logrotate.conf", desc: "Dry-run logrotate and show debug output." },
      { cmd: "logrotate -f /etc/logrotate.d/httpd", desc: "Force rotation for a logrotate stanza now." },
    ],
  },

  {
    number: 21,
    day: 5,
    title: "Process Management",
    shortTitle: "Process Management",
    summary: "Inspect processes and load, control foreground and background jobs, send the right signals, and tune the system profile.",
    objectives: [
      "Read process states, top and load averages, and ps output.",
      "Manage jobs with &, Ctrl+Z, jobs, bg and fg.",
      "Send signals with kill and change the tuned profile.",
    ],
    sections: [
      {
        heading: "21.1 Process states, top and ps",
        blocks: [
          p("Every running program is a process with a PID, a parent PID, an owner and a state. {{top}} shows a live view with load averages at the top: 1-minute, 5-minute and 15-minute averages of runnable plus uninterruptible tasks. Compare them with the number of CPUs; a load near the CPU count is normal."),
          table(
            ["State", "Letter", "Meaning"],
            [
              ["Running", "R", "Running on a CPU or waiting in the run queue"],
              ["Sleeping", "S / D", "Waiting for an event (S interruptible, D uninterruptible I/O)"],
              ["Stopped", "T", "Suspended by a job-control signal (Ctrl+Z or SIGSTOP)"],
              ["Zombie", "Z", "Finished but its parent has not collected the exit status"],
            ]
          ),
          cmd("top", "top - 13:24:01 up 3:22,  2 users,  load average: 0.12, 0.08, 0.03\nTasks: 214 total,   1 running, 213 sleeping,   0 stopped,   0 zombie\n%Cpu(s):  0.3 us,  0.2 sy,  0.0 ni, 99.4 id,  0.1 wa\nMiB Mem :   3892.0 total,   1520.4 free,   1180.2 used,   1191.4 buff/cache\nMiB Swap:   2048.0 total,   2048.0 free,      0.0 used.\n\n    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n   1204 root      20   0  684120  42912  29120 S   0.3   1.1   0:04.21 tuned\n      1 root      20   0  172340  14880  10240 S   0.0   0.4   0:03.12 systemd"),
          cmd("ps aux | head -n 6\nps -ef | grep sshd | grep -v grep\npgrep -u student -l\npgrep -l sleep\nps -o pid,ppid,stat,%cpu,%mem,comm -p 1204", "USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\nroot         1  0.0  0.4 172340 14880 ?        Ss   10:02   0:03 /usr/lib/systemd/systemd --switched-root --system\nroot      1204  0.0  1.1 684120 42912 ?        Ssl  10:02   0:04 /usr/bin/python3 -Es /usr/sbin/tuned -l -P\nroot      1310  0.0  0.2  15420  9120 ?        Ss   10:02   0:00 sshd: /usr/sbin/sshd -D\nroot      52011  0.0  0.0  14200  5420 ?        Ss   13:20   0:00 sshd: student [priv]\nstudent   52013  0.0  0.0  15420  6200 ?        S    13:20   0:00 sshd: student@pts/0\nsshd\nsleep\n\n    PID  PPID STAT %CPU %MEM COMMAND\n   1204     1 Ssl   0.0  1.1 tuned"),
          table(
            ["Command", "Use"],
            [
              ["top", "Live process view; press P for CPU sort, M for memory, k to kill, q to quit"],
              ["ps aux", "All processes, BSD style: user, PID, CPU, memory, state, command"],
              ["ps -ef", "All processes, System V style with PPID and full command"],
              ["pgrep -l pattern", "Find PIDs by process name"],
              ["pgrep -u student -l", "Find PIDs owned by a user"],
              ["pidof httpd", "PIDs of a program by exact name"],
              ["pstree -p", "Process tree with PIDs"],
            ]
          ),
        ],
      },
      {
        heading: "21.2 Job control: &, Ctrl+Z, jobs, bg, fg",
        blocks: [
          p("A command ending with {{&}} starts in the background immediately. {{Ctrl+Z}} suspends the foreground job and gives you the shell prompt back. {{jobs}} lists jobs for the current shell. {{bg %1}} resumes job 1 in the background; {{fg %1}} brings it to the foreground. {{Ctrl+C}} sends SIGINT to the foreground job."),
          cmd("sleep 300 &\n[1] 52340\nsleep 400\n# Press Ctrl+Z\n[2]+  Stopped                 sleep 400\njobs\n[1]-  Running                 sleep 300 &\n[2]+  Stopped                 sleep 400\nbg %2\n[2]+ sleep 400 &\njobs\nfg %1\n# Press Ctrl+C to interrupt sleep 300\njobs", "[1] 52340\n[2]+  Stopped                 sleep 400\n[1]-  Running                 sleep 300 &\n[2]+  Stopped                 sleep 400\n[2]+ sleep 400 &\n[1]-  Running                 sleep 300 &\n[2]+  Running                 sleep 400 &\nsleep 300\n^C\n[2]+  Running                 sleep 400 &"),
          tip("jobs is per shell", "Background jobs belong to the shell that started them. If you close that terminal, the shell sends SIGHUP to its jobs. Use {{nohup command &}} or a systemd service for work that must survive logout."),
        ],
      },
      {
        heading: "21.3 Signals and kill",
        blocks: [
          p("{{kill -SIGNAL PID}} sends a signal to a process. The default signal is 15 (TERM), which asks the process to clean up and exit. Signal 9 (KILL) cannot be caught and should be the last resort. Use {{kill -l}} to list signal names and numbers."),
          table(
            ["Number", "Name", "Key", "Effect"],
            [
              ["1", "SIGHUP", "HUP", "Hang up; many daemons reload their configuration"],
              ["2", "SIGINT", "INT", "Interrupt from keyboard (Ctrl+C)"],
              ["9", "SIGKILL", "KILL", "Force termination; cannot be caught or ignored"],
              ["15", "SIGTERM", "TERM", "Polite termination request (default for kill)"],
              ["18", "SIGCONT", "CONT", "Continue a stopped process (bg and fg use it)"],
              ["19", "SIGSTOP", "STOP", "Stop (suspend) a process; cannot be caught"],
              ["20", "SIGTSTP", "TSTP", "Terminal stop (Ctrl+Z); can be caught"],
            ]
          ),
          cmd("pgrep -l sleep\nkill -15 52340\nkill -9 52341\nkill -19 52342     # suspend\nkill -18 52342     # resume\nkill %2            # send TERM to job 2\nkill -l | head -n 2", "52340 sleep\n52341 sleep\n52342 sleep\n 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\t 5) SIGTRAP"),
          warn("Try TERM before KILL", "A process killed with -9 cannot flush files or remove lock files. Send -15 first, wait a moment, and use -9 only if it does not exit."),
        ],
      },
      {
        heading: "21.4 tuned: performance profiles",
        blocks: [
          p("{{tuned}} adjusts kernel, disk, CPU and network settings for a workload. {{tuned-adm list}} shows available profiles, {{tuned-adm active}} shows the current one, {{tuned-adm recommend}} suggests one for this system based on detection, and {{tuned-adm profile NAME}} switches to a profile immediately."),
          cmd("dnf install -y tuned\nsystemctl enable --now tuned\ntuned-adm recommend\ntuned-adm active\ntuned-adm profile powersave\ntuned-adm active\ntuned-adm list | head -n 12", "virtual-guest\nCurrent active profile: virtual-guest\n\nCurrent active profile: powersave\n\nAvailable profiles:\n- balanced\n- desktop\n- latency-performance\n- network-latency\n- network-throughput\n- powersave\n- throughput-performance\n- virtual-guest\n- virtual-host"),
          table(
            ["Profile", "Typical use"],
            [
              ["balanced", "Default compromise between performance and power use"],
              ["powersave", "Keeps CPU frequency low to save power"],
              ["throughput-performance", "Maximum performance for servers"],
              ["virtual-guest", "Optimized for virtual machines running as guests"],
              ["virtual-host", "Optimized for virtualization hosts"],
              ["latency-performance", "Low latency for time-sensitive workloads"],
            ]
          ),
          note("Profiles are not services", "Switching with {{tuned-adm profile}} takes effect at once. The tuned service saves the chosen profile so it is restored after reboot."),
        ],
      },
    ],
    commands: [
      { cmd: "top", desc: "Live process list and load averages." },
      { cmd: "ps aux", desc: "List all processes in BSD format." },
      { cmd: "ps -ef", desc: "List all processes with PPID in System V format." },
      { cmd: "pgrep -l sleep", desc: "Find PIDs of processes named sleep." },
      { cmd: "pgrep -u student -l", desc: "Find PIDs owned by student." },
      { cmd: "sleep 300 &", desc: "Start a command in the background." },
      { cmd: "jobs", desc: "List background and stopped jobs in this shell." },
      { cmd: "bg %1", desc: "Resume stopped job 1 in the background." },
      { cmd: "fg %1", desc: "Bring job 1 to the foreground." },
      { cmd: "kill -15 PID", desc: "Send SIGTERM (polite termination)." },
      { cmd: "kill -9 PID", desc: "Send SIGKILL (force termination)." },
      { cmd: "kill -19 PID / kill -18 PID", desc: "Suspend / resume a process with SIGSTOP / SIGCONT." },
      { cmd: "kill -l", desc: "List signal names and numbers." },
      { cmd: "tuned-adm active", desc: "Show the active tuned profile." },
      { cmd: "tuned-adm recommend", desc: "Show the recommended profile for this system." },
      { cmd: "tuned-adm list", desc: "List available tuned profiles." },
      { cmd: "tuned-adm profile powersave", desc: "Switch to the powersave profile now." },
    ],
  },

  {
    number: 22,
    day: 5,
    title: "Network Management",
    shortTitle: "Network Management",
    summary: "Set the static hostname, inspect addresses and IPv4 classes, and create or modify NetworkManager connections with nmcli.",
    objectives: [
      "Set and verify a persistent static hostname.",
      "Inspect interfaces and addresses with ip and hostname -I.",
      "Create a manual IPv4 connection with nmcli, bring it up and test it.",
    ],
    sections: [
      {
        heading: "22.1 Hostname configuration",
        blocks: [
          p("{{hostname}} prints the current name and {{hostname -I}} prints the IPv4 addresses of the host, except loopback. {{hostnamectl set-hostname}} changes the static hostname immediately and writes {{/etc/hostname}} so it survives reboot. Use a fully qualified domain name when the lab asks for one."),
          cmd("hostnamectl set-hostname redhat.lab.example.com\nhostnamectl --static\nhostname\nhostname -I\ncat /etc/hostname", "redhat.lab.example.com\nredhat.lab.example.com\n172.25.250.20 192.168.122.45\nredhat.lab.example.com"),
          cmd("vim /etc/hosts", "127.0.0.1   localhost localhost.localdomain localhost4 localhost4.localdomain4\n::1         localhost localhost.localdomain localhost6 localhost6.localdomain6\n172.25.250.20 redhat.lab.example.com redhat"),
          note("hostnamectl vs hostname", "{{hostname NAME}} changes only the runtime name until reboot. Use {{hostnamectl set-hostname NAME}} for a persistent change."),
        ],
      },
      {
        heading: "22.2 ip and IPv4 address classes",
        blocks: [
          cmd("ip a\nip -br a\nip route\nhostname -I", "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    inet 127.0.0.1/8 scope host lo\n2: ens160: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    inet 192.168.122.45/24 brd 192.168.122.255 scope global dynamic noprefixroute ens160\n3: ens224: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    inet 172.25.250.20/24 brd 172.25.250.255 scope global noprefixroute ens224\n\nlo               UNKNOWN        127.0.0.1/8 ::1/128\nens160           UP             192.168.122.45/24\nens224           UP             172.25.250.20/24\ndefault via 192.168.122.1 dev ens160 proto dhcp src 192.168.122.45 metric 100\n192.168.122.0/24 dev ens160 proto kernel scope link src 192.168.122.45\n172.25.250.0/24 dev ens224 proto kernel scope link src 172.25.250.20"),
          table(
            ["Class", "First octet", "Default mask", "Purpose"],
            [
              ["A", "0–127 (usable networks 1–126)", "/8 (255.0.0.0)", "Very large networks"],
              ["B", "128–191", "/16 (255.255.0.0)", "Medium networks"],
              ["C", "192–223", "/24 (255.255.255.0)", "Small networks"],
              ["D", "224–239", "N/A", "Multicast"],
              ["E", "240–255", "N/A", "Experimental / reserved"],
            ]
          ),
          note("Classes are historic", "Classful addressing is mainly exam theory now. Modern networks use CIDR prefixes such as /24, /26 or /30, and private ranges 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16."),
        ],
      },
      {
        heading: "22.3 nmcli: inspect and create connections",
        blocks: [
          p("NetworkManager stores connection profiles. {{nmcli connection show}} lists them and {{nmcli device status}} shows which device each profile is using. A new Ethernet profile can set a static IPv4 address, gateway and DNS with {{ipv4.method manual}}."),
          cmd("nmcli device status\nnmcli connection show", "DEVICE   TYPE      STATE      CONNECTION\nens160   ethernet  connected  ens160\nens224   ethernet  connected  ens224\nlo       loopback  unmanaged  lo\n\nNAME    UUID                                  TYPE      DEVICE\nens160  4d2a1f3e-0b6c-4a7d-9e1f-2a3b4c5d6e7f  ethernet  ens160\nens224  9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d  ethernet  ens224"),
          cmd("# Create a new manual IPv4 Ethernet connection (lab)\nnmcli connection add type ethernet con-name redhat ipv4.addresses 172.25.250.20/24 ipv4.gateway 172.25.250.254 ipv4.dns 172.25.250.254 ipv4.method manual\n\n# Bring it up\nnmcli connection up redhat\nnmcli connection show redhat\nip a show", "Connection 'redhat' (3f6c2a10-8b4d-4e1a-9c7f-0d2e4f6a8b1c) successfully added.\nConnection successfully activated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/5)\nconnection.id:                          redhat\nconnection.type:                        ethernet\nipv4.method:                            manual\nipv4.addresses:                         172.25.250.20/24\nipv4.gateway:                           172.25.250.254\nipv4.dns:                               172.25.250.254"),
          table(
            ["nmcli command", "Purpose"],
            [
              ["nmcli connection show", "List saved connection profiles"],
              ["nmcli connection show redhat", "Show all settings for the redhat profile"],
              ["nmcli connection add type ethernet con-name redhat ...", "Create a new profile; add ifname ens224 to bind a specific NIC"],
              ["nmcli connection modify redhat ipv4.addresses 172.25.250.20/24", "Change the address"],
              ["nmcli connection modify redhat ipv4.gateway 172.25.250.254", "Change the gateway"],
              ["nmcli connection modify redhat ipv4.dns 172.25.250.254", "Change DNS servers (comma-separate multiple)"],
              ["nmcli connection modify redhat ipv4.method manual", "Use a static address instead of DHCP"],
              ["nmcli connection up redhat", "Activate the profile"],
              ["nmcli connection down redhat", "Deactivate the profile"],
              ["nmcli connection delete redhat", "Delete the profile"],
            ]
          ),
          warn("Be careful with your management NIC", "If the VM has a single Ethernet device, creating and activating a manual profile can replace the address you use to reach it. In the classroom lab, bind the profile to the lab NIC (for example {{ifname ens224}}) or use the VM console. The generated verify script checks both the saved profile and the active state."),
          cmd("# Modify an existing profile and re-activate it\nnmcli connection modify redhat ipv4.addresses 172.25.250.21/24 ipv4.gateway 172.25.250.254 ipv4.dns 172.25.250.254 ipv4.method manual\nnmcli connection up redhat\nnmcli -g ipv4.addresses,ipv4.gateway,ipv4.dns,ipv4.method connection show redhat\n\n# Remove a profile\nnmcli connection delete redhat", "172.25.250.21/24,172.25.250.254,172.25.250.254,manual\nConnection 'redhat' (3f6c2a10-8b4d-4e1a-9c7f-0d2e4f6a8b1c) successfully deleted."),
          tip("Static DNS is not automatic", "With ipv4.method manual, NetworkManager does not learn DNS from DHCP. Set {{ipv4.dns}} and, if needed, {{ipv4.dns-search}}. Verify with {{resolvectl status}} or {{cat /etc/resolv.conf}}."),
        ],
      },
    ],
    commands: [
      { cmd: "hostname", desc: "Print the current hostname." },
      { cmd: "hostname -I", desc: "Print the IPv4 addresses of the host." },
      { cmd: "hostnamectl set-hostname redhat.lab.example.com", desc: "Set the static hostname immediately and persistently." },
      { cmd: "hostnamectl --static", desc: "Show the static hostname." },
      { cmd: "ip a", desc: "Show interfaces and addresses." },
      { cmd: "ip -br a", desc: "Show a brief interface summary." },
      { cmd: "ip route", desc: "Show the routing table." },
      { cmd: "nmcli device status", desc: "Show devices known to NetworkManager." },
      { cmd: "nmcli connection show", desc: "List saved connection profiles." },
      { cmd: "nmcli connection add type ethernet con-name redhat ipv4.addresses 172.25.250.20/24 ipv4.gateway 172.25.250.254 ipv4.dns 172.25.250.254 ipv4.method manual", desc: "Create a static IPv4 Ethernet profile." },
      { cmd: "nmcli connection modify redhat ipv4.addresses 172.25.250.20/24 ipv4.gateway 172.25.250.254 ipv4.dns 172.25.250.254 ipv4.method manual", desc: "Set static IPv4 values on an existing profile." },
      { cmd: "nmcli connection up redhat", desc: "Activate the redhat profile." },
      { cmd: "nmcli connection down redhat", desc: "Deactivate the redhat profile." },
      { cmd: "nmcli connection delete redhat", desc: "Delete the redhat profile." },
    ],
  },

  {
    number: 23,
    day: 5,
    title: "Containers (Podman)",
    shortTitle: "Containers",
    summary: "Run rootless containers with Podman, publish ports and persistent volumes, and make a web container start at boot as a systemd user service.",
    objectives: [
      "Use Podman to log in, search, pull, run, inspect and remove containers and images.",
      "Run a named detached container with a published port and an SELinux-labelled volume.",
      "Create a rootless systemd user service (Quadlet or legacy generator) and enable lingering.",
    ],
    sections: [
      {
        heading: "23.1 Podman basics",
        blocks: [
          p("Podman is a daemonless container engine that runs containers as ordinary processes. Rootless containers run under a regular user without the root daemon used by Docker. Images come from registries such as {{docker.io}} or {{registry.access.redhat.com}}. Rootless containers can only publish ports above 1024."),
          cmd("podman login registry.access.redhat.com\npodman search httpd\npodman pull docker.io/library/httpd:latest\npodman images", "Authenticating for registry.access.redhat.com...\nLogin Succeeded!\nINDEX       NAME                                 DESCRIPTION                                      STARS OFFICIAL\nredhat.io   registry.access.redhat.com/ubi10/httpd-24  Red Hat UBI 10 httpd-24 container image          0\n\ndocker.io   library/httpd                        The Apache HTTP Server Project                   4312  [OK]\nTrying to pull docker.io/library/httpd:latest...\nGetting image source signatures\nCopying blob ... done\nCopying config ... done\nWriting manifest to image destination\nStored digests in /home/student/.local/share/containers/storage\nlatest\nREPOSITORY             TAG      IMAGE ID       CREATED      SIZE\ndocker.io/library/httpd latest   3c1e9b7a2f10   2 weeks ago  148 MB"),
          table(
            ["Command", "Purpose"],
            [
              ["podman login registry.example.com", "Authenticate to a registry"],
              ["podman search term", "Search a registry for images"],
              ["podman pull IMAGE", "Download an image"],
              ["podman images", "List local images"],
              ["podman run -d --name NAME -p HOST:CONTAINER -v HOSTDIR:CONTAINERDIR:Z IMAGE", "Run a detached named container with port mapping and a labelled volume"],
              ["podman ps", "List running containers (add -a for stopped ones too)"],
              ["podman stop NAME", "Stop a container"],
              ["podman rm NAME", "Remove a stopped container (use -f to force)"],
              ["podman rmi IMAGE", "Remove a local image"],
              ["podman inspect NAME", "Show detailed container configuration"],
              ["podman logs NAME", "Show container output"],
            ]
          ),
          note("Rootless prerequisites", "The user needs subordinate UID/GID ranges in /etc/subuid and /etc/subgid (the useradd command sets these by default on RHEL) and cgroup v2. Podman uses {{fuse-overlayfs}} or a user namespace for storage without root."),
        ],
      },
      {
        heading: "23.2 Run the web container with a persistent volume",
        blocks: [
          p("Run a container named {{web_container}} from an HTTP image in detached mode. Map host port 8080 to container port 80. Mount {{/srv/web}} at {{/var/www/html}} with {{:Z}} so SELinux relabels the host directory for the container and Apache serves your page."),
          cmd("# As root: prepare the host content and give it to the rootless user\nmkdir -p /srv/web\nchown student:student /srv/web\necho \"<h1>RHCSA rootless Podman web lab</h1>\" > /srv/web/index.html\nchown student:student /srv/web/index.html\n\n# As student: run the container\nsu - student\npodman pull docker.io/library/httpd:latest\npodman run -d --name web_container -p 8080:80 -v /srv/web:/var/www/html:Z docker.io/library/httpd:latest\npodman ps\ncurl http://localhost:8080/", "bf7a2c4e9d10...\nCONTAINER ID  IMAGE                           COMMAND           CREATED        STATUS        PORTS                 NAMES\nbf7a2c4e9d10  docker.io/library/httpd:latest  httpd-foreground  5 seconds ago  Up 5 seconds  0.0.0.0:8080->80/tcp  web_container\n<h1>RHCSA rootless Podman web lab</h1>"),
          cmd("podman inspect web_container --format '{{.HostConfig.PortBindings}}'\npodman inspect web_container --format '{{range .Mounts}}{{.Source}}:{{.Destination}} {{end}}'\npodman port web_container 80/tcp", "map[80/tcp:[{ 8080}]]\n/srv/web:/var/www/html \n0.0.0.0:8080"),
          warn("You cannot hand the same name to systemd twice", "If you started web_container manually, the systemd service cannot create a second container with the same name. Stop and remove the manual container before you start the user service: {{podman stop web_container && podman rm web_container}}."),
        ],
      },
      {
        heading: "23.3 Rootless systemd user service with Quadlet (RHEL 10)",
        blocks: [
          p("On RHEL 10, Red Hat recommends Quadlet. You write a declarative {{.container}} file in {{~/.config/containers/systemd/}}. The Quadlet generator turns it into a systemd user service when you run {{systemctl --user daemon-reload}}. {{[Install] WantedBy=default.target}} plus lingering starts the container at boot."),
          cmd("# As root: allow student's user manager to run at boot and after logout\nloginctl enable-linger student\nloginctl show-user student -p Linger\n\n# As student: remove the manual container, then create the Quadlet file\npodman stop web_container && podman rm web_container\nmkdir -p ~/.config/containers/systemd\nvim ~/.config/containers/systemd/web_container.container", "[Container]\nContainerName=web_container\nImage=docker.io/library/httpd:latest\nPublishPort=8080:80\nVolume=/srv/web:/var/www/html:Z\n\n[Unit]\nDescription=RHCSA rootless web container\nAfter=network-online.target\n\n[Install]\nWantedBy=default.target"),
          cmd("systemctl --user daemon-reload\nsystemctl --user start web_container.service\nsystemctl --user status web_container.service --no-pager\nsystemctl --user is-enabled web_container.service\npodman ps\ncurl http://localhost:8080/", "● web_container.service - RHCSA rootless web container\n     Loaded: loaded (/home/student/.config/containers/systemd/web_container.container; generated)\n     Active: active (running) since Tue 2026-12-15 13:52:41 UTC; 3s ago\n   Main PID: 53102 (conmon)\n\nenabled\nCONTAINER ID  IMAGE                           COMMAND           CREATED        STATUS        PORTS                 NAMES\n0f2e1a7b9c34  docker.io/library/httpd:latest  httpd-foreground  6 seconds ago  Up 6 seconds  0.0.0.0:8080->80/tcp  web_container\n<h1>RHCSA rootless Podman web lab</h1>"),
          note("Quadlet commands", "After daemon-reload, start {{web_container.service}}. Because the .container file has an [Install] section, the generator marks the unit enabled for boot (is-enabled may print generated or enabled). {{loginctl enable-linger student}} is still required so the user manager starts at boot without a login."),
        ],
      },
      {
        heading: "23.4 Legacy alternative: podman generate systemd",
        blocks: [
          p("Older RHEL 9 material uses {{podman generate systemd}}. It still exists in many Podman builds but is deprecated in favor of Quadlet. The verifier accepts either method as long as the rootless container is running, enabled and managed by a systemd user service."),
          cmd("# As student, after running the container manually\nmkdir -p ~/.config/systemd/user\ncd ~/.config/systemd/user\npodman generate systemd --new --files --name web_container\nls\nsystemctl --user daemon-reload\nsystemctl --user enable --now container-web_container.service\nsystemctl --user status container-web_container.service --no-pager\n\n# As root, for boot without login\nloginctl enable-linger student", "container-web_container.service\n● container-web_container.service - Podman container-web_container.service\n     Loaded: loaded (/home/student/.config/systemd/user/container-web_container.service; enabled)\n     Active: active (running)\n\n# Cleanup when finished\nsystemctl --user disable --now container-web_container.service\nrm ~/.config/systemd/user/container-web_container.service\npodman rm -f web_container\npodman rmi docker.io/library/httpd:latest"),
          table(
            ["Task", "Quadlet (preferred on RHEL 10)", "Legacy generator"],
            [
              ["Describe", "~/.config/containers/systemd/NAME.container", "podman generate systemd --new --files --name NAME"],
              ["Unit name", "web_container.service", "container-web_container.service"],
              ["Reload", "systemctl --user daemon-reload", "systemctl --user daemon-reload"],
              ["Start and enable", "start web_container.service (enabled by [Install])", "systemctl --user enable --now container-web_container.service"],
              ["Boot without login", "loginctl enable-linger student", "loginctl enable-linger student"],
            ]
          ),
        ],
      },
    ],
    commands: [
      { cmd: "podman login registry.access.redhat.com", desc: "Log in to a container registry." },
      { cmd: "podman search httpd", desc: "Search a registry for images." },
      { cmd: "podman pull docker.io/library/httpd:latest", desc: "Download an image." },
      { cmd: "podman images", desc: "List local images." },
      { cmd: "podman run -d --name web_container -p 8080:80 -v /srv/web:/var/www/html:Z docker.io/library/httpd:latest", desc: "Run a detached web container with port and volume mapping." },
      { cmd: "podman ps -a", desc: "List running and stopped containers." },
      { cmd: "podman stop web_container", desc: "Stop the container." },
      { cmd: "podman rm web_container", desc: "Remove the container." },
      { cmd: "podman rmi docker.io/library/httpd:latest", desc: "Remove the local image." },
      { cmd: "loginctl enable-linger student", desc: "Start student's systemd user manager at boot without login." },
      { cmd: "systemctl --user daemon-reload", desc: "Reload systemd user units (after adding a Quadlet or unit file)." },
      { cmd: "systemctl --user start web_container.service", desc: "Start the Quadlet-managed container service." },
      { cmd: "systemctl --user enable --now container-web_container.service", desc: "Legacy: enable and start a generated systemd user unit." },
      { cmd: "podman generate systemd --new --files --name web_container", desc: "Legacy: generate a user unit file from the running container." },
    ],
  },
];
