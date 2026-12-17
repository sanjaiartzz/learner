import { p, cmd, table, list, tip, warn, note } from "./notesHelpers.js";

export const chaptersPart1 = [
  {
    number: 1,
    day: 1,
    title: "Basic Commands",
    shortTitle: "Basic Commands",
    summary: "Read system identity, memory and disk facts, do quick arithmetic, search text with grep, and control output with pipes and redirection.",
    objectives: [
      "Identify the host, operating system, kernel and logged-in user.",
      "Inspect memory and block devices with free and lsblk.",
      "Use man pages, grep, pipes and redirection to shape command output.",
    ],
    sections: [
      {
        heading: "1.1 System identity: who and where am I?",
        blocks: [
          p("Every lab starts with orientation. {{hostnamectl}} shows the hostname, operating system, kernel and virtualization platform. {{uname -a}} prints the kernel name, release, architecture and build. {{hostname}} prints only the hostname, and {{whoami}} prints the effective user name."),
          cmd("hostnamectl", " Static hostname: workstation.lab.example.com\n       Icon name: computer-vm\n         Chassis: vm\n      Machine ID: 4f2c9a1d7e6b4c2f9a1d7e6b4c2f9a1d\n         Boot ID: 9a7d1c3e5f204b6a8c0d2e4f6a8b0c2d\n  Virtualization: kvm\nOperating System: Red Hat Enterprise Linux 10.0 (Coughlan)\n          Kernel: Linux 6.12.0-55.9.1.el10_0.x86_64\n    Architecture: x86-64"),
          cmd("uname -a", "Linux workstation.lab.example.com 6.12.0-55.9.1.el10_0.x86_64 #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux"),
          cmd("hostname\nwhoami", "workstation.lab.example.com\nstudent"),
          tip("Exam habit", "Read the question twice. Most tasks ask you to change the hostname, create a user or mount a file system. Use hostnamectl to confirm the current state before you change it."),
        ],
      },
      {
        heading: "1.2 Memory, block devices and quick math",
        blocks: [
          p("{{free -h}} prints memory in human-readable units. Look at the Mem: row: total, used, free, shared, buff/cache and available. The available column is the best estimate of memory a new process can use. {{lsblk}} lists block devices in a tree, including disks, partitions, LVM volumes and mount points."),
          cmd("free -h", "               total        used        free      shared  buff/cache   available\nMem:           3.8Gi       1.2Gi       1.5Gi        24Mi       1.1Gi       2.3Gi\nSwap:          2.0Gi          0B       2.0Gi"),
          cmd("lsblk", "NAME          MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda             8:0    0   40G  0 disk\n├─sda1          8:1    0    1G  0 part /boot\n├─sda2          8:2    0  200M  0 part /boot/efi\n└─sda3          8:3    0 38.8G  0 part\n  ├─rhel-root 253:0    0 36.8G  0 lvm  /\n  └─rhel-swap 253:1    0    2G  0 lvm  [SWAP]\nsr0            11:0    1 1024M  0 rom"),
          cmd("echo \"scale=2; 1440 / 9\" | bc\ncal 12 2026", "160\n   December 2026\nSu Mo Tu We Th Fr Sa\n       1  2  3  4  5\n 6  7  8  9 10 11 12\n13 14 15 16 17 18 19\n20 21 22 23 24 25 26\n27 28 29 30 31"),
          p("{{bc}} is a calculator; the {{scale}} variable sets the number of decimal places. {{cal}} prints a calendar. Both are small, fast and available in the exam environment."),
        ],
      },
      {
        heading: "1.3 Manual pages and text search",
        blocks: [
          p("{{man}} opens the manual page for a command. Search inside a page with {{/keyword}}, move with {{n}} and {{N}}, and quit with {{q}}. Use {{man 5 passwd}} to read the file-format page instead of the command page."),
          cmd("man lsblk\nman 5 passwd\nman -k \"network\" | head -n 5", "LSBLK(8)                     System Administration                    LSBLK(8)\n...\nPASSWD(5)                 File Formats Manual                 PASSWD(5)"),
          p("{{grep}} prints lines that match a pattern. Use {{-i}} for case-insensitive search, {{-v}} to invert the match, {{-n}} for line numbers and {{-r}} for recursion."),
          cmd("grep -i \"Static hostname\" /tmp/host.txt\ngrep -v \"^#\" /etc/hosts | head -n 5\ngrep -n \"student\" /etc/passwd", " Static hostname: workstation.lab.example.com\n127.0.0.1   localhost localhost.localdomain\nstudent:x:1000:1000:Student User:/home/student:/bin/bash"),
        ],
      },
      {
        heading: "1.4 Pipes and redirection",
        blocks: [
          p("A pipe {{|}} sends the standard output of the left command into the standard input of the right command. Redirection writes output to a file: {{>}} replaces the file, {{>>}} appends, and {{2>}} captures errors only."),
          cmd("# Pipe: filter lsblk output\nlsblk | grep \"disk\"\n\n# Redirect stdout (replace)\nhostnamectl > /home/student/sysreport.txt\n\n# Append more output\nuname -a >> /home/student/sysreport.txt\nfree -h >> /home/student/sysreport.txt\n\n# Redirect only errors\nls /does-not-exist 2> /tmp/ls-error.txt\n\n# Discard errors\nfind /etc -name \"*.conf\" 2>/dev/null | head -n 5", "sda             8:0    0   40G  0 disk\nsr0            11:0    1 1024M  0 rom"),
          table(
            ["Operator", "What it does", "Example"],
            [
              ["|", "Sends stdout to another command", "lsblk | grep disk"],
              [">", "Overwrites a file with stdout", "hostnamectl > report.txt"],
              [">>", "Appends stdout to a file", "free -h >> report.txt"],
              ["2>", "Redirects only stderr", "ls /nope 2> err.txt"],
              ["2>/dev/null", "Discards stderr", "find / -name hosts 2>/dev/null"],
              ["&>", "Redirects stdout and stderr together", "dnf install httpd &> install.log"],
            ]
          ),
          note("File descriptors", "0 is standard input, 1 is standard output and 2 is standard error. {{2>&1}} sends errors to the same place as normal output."),
        ],
      },
      {
        heading: "1.5 Viewing files: head, tail, less and more",
        blocks: [
          p("{{head -n 5}} shows the first five lines. {{tail -n 2}} shows the last two lines; {{tail -f}} follows a growing log. {{less}} is a pager with search ({{/word}}), forward and backward movement, and {{q}} to quit. {{more}} is an older pager that only moves forward; press Space for the next page."),
          cmd("head -n 5 /etc/passwd\ntail -n 2 /etc/passwd\nless /var/log/messages\nmore /etc/services", "root:x:0:0:root:/root:/bin/bash\ndaemon:x:2:2:daemon:/sbin:/sbin/nologin\nadm:x:3:4:adm:/var/adm:/sbin/nologin\nlp:x:4:7:lp:/var/spool/lpd:/sbin/nologin\nsync:x:5:0:sync:/sbin:/bin/sync\n...\npostfix:x:89:89::/var/spool/postfix:/sbin/nologin\nchrony:x:990:990::/var/lib/chrony:/sbin/nologin"),
          tip("LAB TIP: sysreport", "To build /home/student/sysreport.txt, replace with hostnamectl, append uname -a, free -h and lsblk, then run {{grep -i linux /home/student/sysreport.txt | head -n 3}} to confirm the extraction step works."),
        ],
      },
    ],
    commands: [
      { cmd: "hostnamectl", desc: "Show or set the hostname, and display OS and kernel information." },
      { cmd: "uname -a", desc: "Print all kernel information: name, hostname, release, version, machine." },
      { cmd: "hostname", desc: "Print the current hostname." },
      { cmd: "whoami", desc: "Print the effective user name." },
      { cmd: "lsblk", desc: "List block devices in a tree." },
      { cmd: "free -h", desc: "Show memory and swap usage in human-readable units." },
      { cmd: "bc", desc: "Arbitrary-precision calculator; use scale=N for decimals." },
      { cmd: "cal 12 2026", desc: "Show the calendar for a month and year." },
      { cmd: "man lsblk", desc: "Open the manual page for a command." },
      { cmd: "grep -i \"linux\" /home/student/sysreport.txt", desc: "Print matching lines, case-insensitive." },
      { cmd: "lsblk | grep disk", desc: "Pipe output from one command into another." },
      { cmd: "hostnamectl > /home/student/sysreport.txt", desc: "Overwrite a file with command output." },
      { cmd: "free -h >> /home/student/sysreport.txt", desc: "Append command output to a file." },
      { cmd: "ls /missing 2> /tmp/error.txt", desc: "Redirect only error output." },
      { cmd: "head -n 5 /etc/passwd", desc: "Show the first five lines of a file." },
      { cmd: "tail -n 2 /etc/passwd", desc: "Show the last two lines of a file." },
      { cmd: "less /var/log/messages", desc: "Page through a file; / searches, q quits." },
      { cmd: "more /etc/services", desc: "Older pager; Space moves to the next page." },
    ],
  },

  {
    number: 2,
    day: 1,
    title: "Navigating File Systems",
    shortTitle: "File Systems",
    summary: "Move around the Filesystem Hierarchy Standard, create and copy files, remove them safely, and choose between symbolic and hard links.",
    objectives: [
      "Locate the purpose of /etc, /var, /home, /root, /tmp, /dev and /proc.",
      "Create, copy, move and delete files and directories with confidence.",
      "Explain how soft links differ from hard links and prove it at the shell.",
    ],
    sections: [
      {
        heading: "2.1 The Filesystem Hierarchy Standard (FHS)",
        blocks: [
          p("Linux starts at the root directory {{/}}. Every other path is below it. The FHS defines where each kind of file belongs, so administrators and scripts can find configuration, logs and devices in predictable places."),
          table(
            ["Path", "Purpose", "Examples"],
            [
              ["/", "Root of the entire file-system tree", "Everything"],
              ["/etc", "Static host configuration files", "/etc/passwd, /etc/fstab, /etc/ssh/sshd_config"],
              ["/var", "Variable data: logs, caches, mail, spool", "/var/log/messages, /var/spool/cron"],
              ["/home", "Home directories for regular users", "/home/student"],
              ["/root", "Home directory of the root user", "/root/.ssh, /root/.bashrc"],
              ["/tmp", "Temporary files, world-writable with sticky bit", "/tmp/report.txt; cleared on reboot"],
              ["/dev", "Device files managed by the kernel", "/dev/sda, /dev/null, /dev/tty0"],
              ["/proc", "Virtual file system for kernel and process data", "/proc/cpuinfo, /proc/meminfo"],
              ["/usr", "Installed software, libraries and shared data", "/usr/bin, /usr/lib, /usr/share"],
              ["/opt", "Optional third-party application packages", "/opt/app"],
            ]
          ),
          note("/proc is virtual", "Files in /proc and /sys are created in memory by the kernel. They are not stored on disk and change as the system runs. Never edit them as normal text files."),
        ],
      },
      {
        heading: "2.2 Moving around: pwd, cd and path types",
        blocks: [
          p("{{pwd}} prints the current working directory. {{cd}} changes it. An absolute path starts with {{/}} and works from anywhere. A relative path starts from the current directory. {{cd ..}} moves up one level, {{cd ~}} or plain {{cd}} goes home, and {{cd -}} returns to the previous directory."),
          cmd("pwd\ncd /var/log\npwd\ncd ..\npwd\ncd -\npwd\ncd ~student\npwd", "/home/student\n/var/log\n/var\n/home/student\n/home/student"),
          cmd("ls -la /etc | head -n 4\nls -ld /home /root /tmp", "total 1280\ndrwxr-xr-x. 1 root root   4096 Nov 12 09:14 .\ndrwxr-xr-x. 1 root root    244 Nov 12 09:10 ..\ndrwxr-xr-x. 2 root root    214 Nov 12 09:11 chrony.conf.d\ndrwxr-xr-x  2 student student 4096 Dec 15 09:20 student\ndr-x------  4 root    root    4096 Dec 15 09:20 root\ndrwxrwxrwt 12 root    root    4096 Dec 15 09:22 tmp"),
        ],
      },
      {
        heading: "2.3 Create, copy, move and remove",
        blocks: [
          p("{{mkdir -p}} creates a directory and any missing parents. {{touch}} creates an empty file or updates a timestamp. {{cp -r}} copies a directory recursively. {{mv}} moves or renames. {{rm -rf}} removes a directory tree without confirmation, so always check the path before you press Enter."),
          cmd("mkdir -p /sample/sample1/sample2/sample3/project\ncd /sample/sample1/sample2/sample3/project\ntouch soft hard\nls -l", "total 0\n-rw-r--r--. 1 root root 0 Dec 15 09:30 hard\n-rw-r--r--. 1 root root 0 Dec 15 09:30 soft"),
          cmd("cp -r /sample /tmp/sample-backup\nmv /tmp/sample-backup /tmp/archive-sample\nrm -rf /tmp/archive-sample", ""),
          warn("rm -rf is permanent", "There is no recycle bin. Run {{ls -ld}} on the target first. Never run {{rm -rf /}} or use a variable that can be empty without a guard such as {{rm -rf -- \"$DIR\"/}} after checking {{DIR}}."),
        ],
      },
      {
        heading: "2.4 Hard links and symbolic (soft) links",
        blocks: [
          p("A hard link is a second directory entry for the same inode and the same data on disk. A soft link is a small file that stores a path to another file. Deleting the original removes a hard link's name only if other hard links remain, while a soft link breaks when its target path disappears."),
          table(
            ["Feature", "Hard link: ln target link", "Symbolic link: ln -s target link"],
            [
              ["Points to", "The same inode (same data blocks)", "A path name (stored as text)"],
              ["Link count", "Increases for each hard link", "Target link count does not change"],
              ["Cross file systems", "No; both names must be on one file system", "Yes; the target can be on any file system"],
              ["Directories", "Normally not allowed for regular users", "Allowed"],
              ["If target is deleted", "Data is still reachable from the other hard link", "Link remains but is broken (dangling)"],
              ["If target is edited", "Both names show the new content", "Link resolves to the new content"],
              ["Typical use", "One file with two names in the same file system", "Shortcuts, versioned paths, config links"],
            ]
          ),
          cmd("cd /sample/sample1/sample2/sample3/project\necho \"soft content\" > soft\necho \"hard content\" > hard\n\n# Symbolic link in /home/student points to the path\nln -s /sample/sample1/sample2/sample3/project/soft /home/student/soft\n\n# Hard link in /home/student shares the inode\nln /sample/sample1/sample2/sample3/project/hard /home/student/hard\n\nls -li /sample/sample1/sample2/sample3/project /home/student", "1048580 -rw-r--r--. 2 root root 13 Dec 15 09:32 hard\n1050001 -rw-r--r--. 1 root root 13 Dec 15 09:31 soft\n1048580 -rw-r--r--. 2 root root 13 Dec 15 09:32 /home/student/hard\n1050002 lrwxrwxrwx. 1 root root 49 Dec 15 09:32 /home/student/soft -> /sample/sample1/sample2/sample3/project/soft"),
          cmd("# Delete the originals\nrm -rf /sample\n\n# Test both links\ncat /home/student/soft\ncat /home/student/hard\nls -l /home/student", "cat: /home/student/soft: No such file or directory\nhard content\nlrwxrwxrwx. 1 root root 49 Dec 15 09:32 soft -> /sample/sample1/sample2/sample3/project/soft\n-rw-r--r--. 2 root root 13 Dec 15 09:32 hard"),
          tip("How to read the proof", "The inode number of {{hard}} matches the original hard file and its link count stays at 2. The soft link keeps its path text, shows {{lrwxrwxrwx}}, and {{cat}} fails because the target path no longer exists."),
        ],
      },
    ],
    commands: [
      { cmd: "pwd", desc: "Print the current working directory." },
      { cmd: "cd /var/log", desc: "Change to an absolute directory path." },
      { cmd: "cd -", desc: "Return to the previous directory." },
      { cmd: "cd ~student", desc: "Go to another user's home directory." },
      { cmd: "mkdir -p /sample/sample1/sample2/sample3/project", desc: "Create nested directories; ignore existing parents." },
      { cmd: "touch soft hard", desc: "Create empty files or update timestamps." },
      { cmd: "cp -r /sample /tmp/sample-backup", desc: "Copy a directory tree recursively." },
      { cmd: "mv oldname newname", desc: "Rename or move a file or directory." },
      { cmd: "rm -rf /sample", desc: "Remove the directory and everything inside it. Use with care." },
      { cmd: "ln -s /path/to/target /path/to/link", desc: "Create a symbolic link." },
      { cmd: "ln /path/to/target /path/to/link", desc: "Create a hard link to the same inode." },
      { cmd: "ls -li /home/student", desc: "List files with inode numbers and link counts." },
      { cmd: "readlink -f /home/student/soft", desc: "Resolve the final target of a symbolic link." },
    ],
  },

  {
    number: 3,
    day: 1,
    title: "Text Editors",
    shortTitle: "Text Editors",
    summary: "Edit configuration files with nano or vim, move between vim modes, and perform fast global substitutions for exam tasks.",
    objectives: [
      "Create and save a file in nano.",
      "Switch between vim Normal, Insert, Command and Visual modes.",
      "Copy, paste, delete, undo, search and replace text, and save without leaving traps.",
    ],
    sections: [
      {
        heading: "3.1 nano: simple edits without modes",
        blocks: [
          p("{{nano}} shows its shortcuts at the bottom. The caret symbol {{^}} means the Ctrl key. It is the safest choice for a short configuration change when vim is not required."),
          table(
            ["Shortcut", "Action"],
            [
              ["Ctrl+O, Enter", "Write (save) the file"],
              ["Ctrl+X", "Exit; answer Y to save changes"],
              ["Ctrl+W", "Search for text"],
              ["Ctrl+K", "Cut the current line"],
              ["Ctrl+U", "Paste the cut line"],
              ["Ctrl+G", "Open help"],
            ]
          ),
          cmd("nano /home/student/notes.txt", "GNU nano 8.0          /home/student/notes.txt\n\n[ Welcome to nano. Type your text here. ]\n^G Help   ^O Write Out   ^W Where Is   ^K Cut   ^X Exit"),
        ],
      },
      {
        heading: "3.2 vim modes",
        blocks: [
          p("vim is modal. The same key can insert text, move the cursor or run a command depending on the current mode. Press {{Esc}} to return to Normal mode before running any command."),
          table(
            ["Mode", "How to enter", "What keys do"],
            [
              ["Normal", "Esc (from any other mode)", "Move, copy, paste, delete, undo, enter other modes"],
              ["Insert", "i (before cursor), a (after), o (new line below), A (end of line)", "Typed characters go into the file"],
              ["Command-line", ": from Normal mode", "Save, quit, set options, substitute, open tabs"],
              ["Visual", "v (characters), V (lines), Ctrl+V (block)", "Select text, then operate on the selection"],
              ["Replace", "R", "Overwrite characters until Esc"],
            ]
          ),
          cmd("vim /home/student/data", "~                              VIM - Vi IMproved\n~\n~                               version 9.1\n~\n\" /home/student/data\" [New File]"),
        ],
      },
      {
        heading: "3.3 Essential vim keys",
        blocks: [
          p("In Normal mode, {{yy}} yanks (copies) the current line and {{p}} puts (pastes) it after the cursor; {{dd}} deletes the current line. {{u}} undoes and {{Ctrl+r}} redoes. {{/search}} searches forward; {{n}} jumps to the next match and {{N}} to the previous one."),
          table(
            ["Key / command", "Action"],
            [
              ["i, a, o, A, I", "Enter Insert mode before cursor, after cursor, on a new line below, at end of line, at start of line"],
              ["yy, p, dd", "Copy current line, paste after cursor, delete current line"],
              ["u, Ctrl+r", "Undo, redo"],
              ["/pattern, n, N", "Search forward, next match, previous match"],
              [":w, :q, :wq, :q!", "Save, quit (only if no changes), save and quit, quit and discard changes"],
              [":set nu, :set nonu", "Show or hide line numbers"],
              [":X", "Encrypt the file with a password (vim prompts to set it; :X with empty input removes encryption)"],
              [":tabedit file", "Open another file in a new tab; gt and gT switch tabs"],
              [":%s/old/new/g", "Replace every match of old with new in the whole file"],
              [":%s/old/new/gc", "Same, but ask for confirmation at each match"],
              ["v, V, Ctrl+v", "Visual mode: characters, lines, block"],
            ]
          ),
          tip("Global replace with confirmation", "If you need to check each change, add the c flag: {{:%s/redhat/RHEL10/gc}}. Use {{.}} to repeat the last change in Normal mode."),
        ],
      },
      {
        heading: "3.4 Lab recipe: create /home/student/data with vim",
        blocks: [
          p("The Day 1 exercise asks you to create {{/home/student/data}}, insert two lines, replace redhat with RHEL10 everywhere, show line numbers and save. Run the keys in order:"),
          cmd("vim /home/student/data", "1. Press i to enter Insert mode.\n2. Type the two lines:\n     Learning redhat Linux\n     Welcome to redhat\n3. Press Esc to return to Normal mode.\n4. Type: :set nu        (line numbers appear)\n5. Type: :%s/redhat/RHEL10/g\n6. Type: :wq           (save and quit)"),
          cmd("cat /home/student/data", "Learning RHEL10 Linux\nWelcome to RHEL10"),
          warn("Saving mistakes", "Never press Ctrl+Z in vim and expect undo; use u. If you see a swap file warning, check whether another editor is still open, or press R and then Q to recover, or A to abort."),
        ],
      },
    ],
    commands: [
      { cmd: "nano /home/student/notes.txt", desc: "Open or create a file in nano." },
      { cmd: "vim /home/student/data", desc: "Open or create a file in vim." },
      { cmd: "vim -o file1 file2", desc: "Open two files in horizontal splits." },
      { cmd: "vim -p file1 file2", desc: "Open two files in tabs (like :tabedit)." },
      { cmd: ":set nu", desc: "Show line numbers in vim." },
      { cmd: ":%s/redhat/RHEL10/g", desc: "Replace every match in the whole file." },
      { cmd: ":wq", desc: "Save and quit vim." },
      { cmd: ":q!", desc: "Quit vim without saving." },
      { cmd: ":X", desc: "Set or remove vim file encryption." },
      { cmd: ":tabedit /etc/hosts", desc: "Open another file in a new vim tab." },
    ],
  },

  {
    number: 4,
    day: 1,
    title: "SSH",
    shortTitle: "SSH",
    summary: "Log in to remote hosts securely, create Ed25519 key pairs, copy public keys, and control root login in sshd_config.",
    objectives: [
      "Use ssh user@host to reach another lab VM over port 22.",
      "Generate passwordless, passphrase-protected and custom-named Ed25519 keys.",
      "Install a public key with ssh-copy-id and harden or enable root SSH login.",
    ],
    sections: [
      {
        heading: "4.1 Connecting with ssh",
        blocks: [
          p("OpenSSH uses TCP port {{22}}. The client is {{ssh}} and the server daemon is {{sshd}}. The basic form is {{ssh user@host}}; if the user name is the same as your local user, {{ssh host}} is enough. The first connection asks you to confirm the host key fingerprint and stores it in {{~/.ssh/known_hosts}}."),
          cmd("ssh student@servera\nssh root@172.25.250.10\nssh -p 2222 student@servera\nscp report.txt student@servera:/home/student/", "The authenticity of host 'servera (172.25.250.10)' can't be established.\nED25519 key fingerprint is SHA256:8K3...QmA.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? yes\nstudent@servera's password:\nLast login: Tue Dec 15 09:42:10 2026 from workstation.lab.example.com"),
          note("Host keys are not user keys", "{{known_hosts}} remembers servers (their public host keys). {{authorized_keys}} on the server lists the user public keys that may log in."),
        ],
      },
      {
        heading: "4.2 Creating SSH key pairs with ssh-keygen",
        blocks: [
          p("{{ssh-keygen}} creates a private key and a public key with a {{.pub}} suffix. Ed25519 is the modern default and is short, fast and strong. The private key stays on the client with mode 600; copy only the public key to servers."),
          cmd("# 4.2.1 Passwordless Ed25519 key\nssh-keygen -t ed25519 -f /home/student/.ssh/id_ed25519 -N \"\" -C \"student@workstation\"\n\n# 4.2.2 Passphrase-protected key (interactive prompt)\nssh-keygen -t ed25519 -f /home/student/.ssh/id_ed25519_secure -C \"student@workstation\"\n# Enter passphrase: redhat\n\n# 4.2.3 Custom key file name / location\nssh-keygen -t ed25519 -f /home/student/file2 -N \"\" -C \"student@workstation\"", "Generating public/private ed25519 key pair.\nEnter passphrase (empty for no passphrase):\nEnter same passphrase again:\nYour identification has been saved in /home/student/.ssh/id_ed25519\nYour public key has been saved in /home/student/.ssh/id_ed25519.pub\nThe key fingerprint is:\nSHA256:7xR2...9kQ student@workstation"),
          table(
            ["Option", "Meaning"],
            [
              ["-t ed25519", "Key type (also rsa, ecdsa; ed25519 is preferred)"],
              ["-f /path/file", "Output private key file; public key is /path/file.pub"],
              ["-N \"\"", "Empty passphrase for a fully passwordless key"],
              ["-C \"comment\"", "Comment stored in the public key, often user@host"],
              ["-i /path/key", "Used with ssh, scp or ssh-copy-id to select a private key"],
              ["-y -f key", "Print the public key from a private key (also validates the passphrase when used with -P)"],
            ]
          ),
          tip("Permissions matter", "{{~/.ssh}} should be 700 and the private key 600. If permissions are too open, ssh refuses the key and prints \"UNPROTECTED PRIVATE KEY FILE\"."),
        ],
      },
      {
        heading: "4.3 Copy the public key and test key-based login",
        blocks: [
          p("{{ssh-copy-id -i key.pub user@host}} logs in once with a password, appends the public key to the remote {{~/.ssh/authorized_keys}}, and fixes its permissions. After that, {{ssh -i key user@host}} should log in without the remote account password (a passphrase for the key may still be asked)."),
          cmd("ssh-copy-id -i /home/student/.ssh/id_ed25519.pub student@servera\nssh -i /home/student/.ssh/id_ed25519 student@servera\nssh -i /home/student/.ssh/id_ed25519_secure student@servera\nssh -i /home/student/file2 student@servera", "Number of key(s) added: 1\n\nNow try logging into the machine, with: \"ssh -i /home/student/.ssh/id_ed25519 'student@servera'\"\nand check to make sure that only the key(s) you wanted were added.\n\nLast login: Tue Dec 15 09:48:02 2026 from workstation"),
          cmd("# On the server: inspect authorized keys\nls -ld ~/.ssh\nls -l ~/.ssh/authorized_keys\ncat ~/.ssh/authorized_keys\n\n# From the client: test with batch mode (no password prompt)\nssh -o BatchMode=yes -i /home/student/.ssh/id_ed25519 student@servera hostname", "drwx------. 2 student student 700 Dec 15 09:47 .ssh\n-rw-------. 1 student student 98 Dec 15 09:47 authorized_keys\nssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... student@workstation\nservera.lab.example.com"),
          warn("Passphrase keys vs BatchMode", "A passphrase-protected key still needs its passphrase at login. To test such a key without a prompt, use an ssh-agent ({{ssh-add}}) or an askpass helper. A fully passwordless key works with {{-o BatchMode=yes}}."),
        ],
      },
      {
        heading: "4.4 Server-side SSH configuration",
        blocks: [
          p("The main server configuration is {{/etc/ssh/sshd_config}}. On RHEL 9 and 10 the first line is often {{Include /etc/ssh/sshd_config.d/*.conf}}. Because sshd uses the first value it reads for a keyword, a drop-in can override a setting in the main file. Check the effective configuration with {{sshd -T}}."),
          cmd("# Edit the main file\nvim /etc/ssh/sshd_config\n\n# Permit root login with a password or a key\nPermitRootLogin yes\n\n# Validate and reload\nsshd -t\nsystemctl reload sshd\nsshd -T | grep -i permitrootlogin", "permitrootlogin yes"),
          table(
            ["PermitRootLogin value", "Effect"],
            [
              ["yes", "Root may log in with a password or a key"],
              ["no", "Root may not log in with SSH at all"],
              ["prohibit-password", "Root may log in with a key only (common default)"],
              ["forced-commands-only", "Root key login only for keys with a forced command"],
            ]
          ),
          tip("Change the root password safely", "If root login is locked, use the console or the GRUB password-reset procedure in Chapter 19. After editing sshd_config, always run {{sshd -t}} before reloading so a typo does not lock you out."),
        ],
      },
    ],
    commands: [
      { cmd: "ssh student@servera", desc: "Log in to servera as student over SSH (port 22)." },
      { cmd: "ssh-keygen -t ed25519 -f /home/student/.ssh/id_ed25519 -N \"\" -C \"student@workstation\"", desc: "Create a passwordless Ed25519 key pair." },
      { cmd: "ssh-keygen -t ed25519 -f /home/student/.ssh/id_ed25519_secure", desc: "Create a key pair and prompt for a passphrase." },
      { cmd: "ssh-keygen -t ed25519 -f /home/student/file2 -N \"\"", desc: "Create a key pair with a custom file name." },
      { cmd: "ssh-copy-id -i /home/student/file2.pub student@servera", desc: "Install the public key on the remote host." },
      { cmd: "ssh -i /home/student/file2 student@servera", desc: "Log in using a specific private key." },
      { cmd: "cat ~/.ssh/authorized_keys", desc: "List public keys allowed to log in to this account." },
      { cmd: "sshd -t", desc: "Test the sshd configuration syntax." },
      { cmd: "sshd -T | grep -i permitrootlogin", desc: "Show the effective PermitRootLogin value." },
      { cmd: "systemctl reload sshd", desc: "Reload the SSH daemon after a configuration change." },
    ],
  },

  {
    number: 5,
    day: 1,
    title: "Subscription Manager",
    shortTitle: "Subscription Manager",
    summary: "Register a RHEL system, check subscription status, inspect enabled repositories and unregister cleanly.",
    objectives: [
      "Register RHEL with subscription-manager from the root account.",
      "Read subscription status and enabled repositories.",
      "Remove a system registration when it is no longer needed.",
    ],
    sections: [
      {
        heading: "5.1 What subscription-manager does",
        blocks: [
          p("{{subscription-manager}} connects a RHEL system to Red Hat's subscription service. Registration identifies the system and gives it access to entitled content and repositories. In many training labs the system is already registered or uses a local repository instead. In the exam, you normally use the repositories that are already provided."),
          cmd("su - root\nsubscription-manager register --username=<rhn-username> --password=<rhn-password> --auto-attach", "Registering system to Red Hat Subscription Management Server...\nThe system has been registered with ID: 6d2c1f0e-4a4d-4c1b-9b3e-1a2b3c4d5e6f\nThe registered system name is: workstation.lab.example.com"),
          warn("Credentials", "Do not save your Red Hat password in scripts or shell history on shared machines. Use the interactive prompts or the lab-provided registration command."),
        ],
      },
      {
        heading: "5.2 Check status and repositories",
        blocks: [
          cmd("subscription-manager status", "+-------------------------------------------+\n   System Status Details\n+-------------------------------------------+\nOverall Status: Current\n\nIf 'Overall Status' is not 'Current', see the reason(s) below.\n\nSystem Purpose Status: Satisfied"),
          cmd("subscription-manager repos --list-enabled", "+----------------------------------------------------------+\n    Available Repositories in /etc/yum.repos.d/redhat.repo\n+----------------------------------------------------------+\nRepo ID:   rhel-10-for-x86_64-baseos-rpms\nRepo Name: Red Hat Enterprise Linux 10 for x86_64 - BaseOS (RPMs)\nRepo URL:  https://cdn.redhat.com/content/dist/rhel10/...\nEnabled:   1\n\nRepo ID:   rhel-10-for-x86_64-appstream-rpms\nRepo Name: Red Hat Enterprise Linux 10 for x86_64 - AppStream (RPMs)\nEnabled:   1"),
          tip("Simple Content Access", "With Simple Content Access (SCA), a registered and entitled system can usually consume content without attaching a specific subscription. If {{--auto-attach}} reports nothing to attach, check {{subscription-manager status}} and {{subscription-manager repos --list-enabled}}."),
        ],
      },
      {
        heading: "5.3 Unregister and refresh",
        blocks: [
          cmd("subscription-manager unregister", "Unregistering from: subscription.rhsm.redhat.com:443/subscription\nThe system has been unregistered."),
          cmd("subscription-manager clean\nsubscription-manager identity", "All local data removed\nThis system is not yet registered. Try 'subscription-manager register'."),
          p("Disabling or removing a registration with {{unregister}} removes the system's entitlement certificates and usually disables the Red Hat CDN repositories. Use {{clean}} only when you also want to remove local subscription-manager data."),
        ],
      },
    ],
    commands: [
      { cmd: "su - root", desc: "Open a login shell as root, including root's environment." },
      { cmd: "subscription-manager register --username=<user> --password=<password> --auto-attach", desc: "Register the system and attach a suitable subscription." },
      { cmd: "subscription-manager status", desc: "Show overall subscription and system purpose status." },
      { cmd: "subscription-manager repos --list-enabled", desc: "List repositories enabled by the current entitlements." },
      { cmd: "subscription-manager unregister", desc: "Unregister this system from Red Hat Subscription Management." },
      { cmd: "subscription-manager clean", desc: "Remove all local subscription-manager data." },
    ],
  },

  {
    number: 6,
    day: 1,
    title: "RHEL Lightspeed AI",
    shortTitle: "Lightspeed AI",
    summary: "Use the RHEL Lightspeed command-line assistant to translate plain-English questions into Linux commands, while staying ready for the offline exam.",
    objectives: [
      "Install the command-line-assistant package.",
      "Ask one-shot questions with c and start a chat with c chat.",
      "Know what is and is not available in the EX200 exam room.",
    ],
    sections: [
      {
        heading: "6.1 What is RHEL Lightspeed?",
        blocks: [
          p("RHEL Lightspeed is Red Hat's generative-AI assistant for RHEL. The {{command-line-assistant}} package installs {{c}}, a terminal helper that suggests commands from natural-language questions. It is a learning and productivity tool: you still read, test and understand every command before you run it."),
          cmd("dnf install command-line-assistant -y\nrpm -q command-line-assistant", "Updating Subscription Management repositories.\n...\nInstalled:\n  command-line-assistant-1.0.0-1.el10.noarch\n\nComplete!\ncommand-line-assistant-1.0.0-1.el10.noarch"),
          note("Online service", "The assistant can use a Red Hat hosted AI service and may need registration and network access. In an offline lab, the package may be unavailable or unable to answer."),
        ],
      },
      {
        heading: "6.2 One-shot questions with c",
        blocks: [
          p("Pass a question in quotes to {{c}} for a single answer. Be specific about the distribution, the object and the result you want."),
          cmd("c \"what is the command to create directory\"", "Suggested command:\n  mkdir /path/to/directory\n\nTo create parent directories as needed:\n  mkdir -p /path/to/parent/directory\n\nExplanation: mkdir creates directories; -p creates missing parent directories\nand does not report an error if the directory already exists."),
          cmd("c \"how do I find files larger than 100M under /var\"\nc \"show enabled repos RHEL 10\"", "Suggested command:\n  find /var -type f -size +100M -exec ls -lh {} \\;\n\nSuggested command:\n  subscription-manager repos --list-enabled"),
        ],
      },
      {
        heading: "6.3 Chat mode, offline use and the EX200",
        blocks: [
          p("{{c chat \"...\"}} starts an interactive conversation where you can ask follow-up questions. Type {{exit}} or press Ctrl+D to leave. Read the suggested command, then verify it with {{man}} or {{--help}}."),
          cmd("c chat \"explain how to extend an LVM logical volume step by step\"", "You: explain how to extend an LVM logical volume step by step\n\nAssistant: 1. Check free space in the volume group: vgs\n2. Extend the logical volume and resize the file system:\n     lvextend -r -L +300M /dev/vgname/lvname\n3. Verify with lvs and df -hT\n..."),
          warn("EX200 is offline", "RHEL Lightspeed is not available in the EX200 exam environment. Practice each task without the assistant, and use {{c}} only to check your understanding while studying. In the exam, rely on {{man}}, {{--help}} and your own notes."),
        ],
      },
    ],
    commands: [
      { cmd: "dnf install command-line-assistant -y", desc: "Install the RHEL Lightspeed command-line assistant." },
      { cmd: "rpm -q command-line-assistant", desc: "Confirm the package is installed." },
      { cmd: "c \"what is the command to create directory\"", desc: "Ask a one-shot natural-language question." },
      { cmd: "c chat \"how do I extend an LVM logical volume?\"", desc: "Start an interactive assistant chat." },
      { cmd: "c --help", desc: "Show assistant options and shortcuts." },
    ],
  },

  {
    number: 7,
    day: 2,
    title: "Users & Group Management",
    shortTitle: "Users & Groups",
    summary: "Create and modify local users, manage password aging, groups and sudo rights, and control the login messages every new user sees.",
    objectives: [
      "Explain UID/GID ranges and the account databases in /etc.",
      "Create, rename, modify and delete users and groups from the command line.",
      "Set password aging, skeleton files, login banners and sudo rules.",
    ],
    sections: [
      {
        heading: "7.1 UID/GID ranges and account databases",
        blocks: [
          table(
            ["Range", "Account type", "Notes"],
            [
              ["0", "root", "The superuser; always UID 0"],
              ["1–999", "System accounts", "Daemons and services; created with useradd -r; no aging by default"],
              ["1000–60000", "Regular users", "Interactive people; UID_MIN and UID_MAX in /etc/login.defs"],
            ]
          ),
          p("Local accounts live in plain text files. {{/etc/passwd}} is world-readable and holds seven colon-separated fields. {{/etc/shadow}} is readable only by root and stores the password hash and aging data. {{/etc/group}} stores group names, GIDs and member lists."),
          cmd("grep student /etc/passwd\ngrep student /etc/group\nhead -n 1 /etc/passwd\nhead -n 2 /etc/shadow", "student:x:1000:1000:Student User:/home/student:/bin/bash\nstudent:x:1000:\nroot:x:0:0:root:/root:/bin/bash\nroot:$y$j9T$...:20400:0:99999:7:::\nbin:*:19800:0:99999:7:::"),
          table(
            ["/etc/passwd field", "Example", "Meaning"],
            [
              ["1. name", "student", "Login name"],
              ["2. password", "x", "Placeholder; the hash is in /etc/shadow"],
              ["3. UID", "1000", "Numeric user ID"],
              ["4. GID", "1000", "Primary group ID"],
              ["5. GECOS", "Student User", "Full name or comment"],
              ["6. home", "/home/student", "Home directory"],
              ["7. shell", "/bin/bash", "Login shell"],
            ]
          ),
          note("Related files", "{{/etc/skel}} is copied into every new home directory. {{/etc/login.defs}} sets defaults such as UID_MIN, PASS_MAX_DAYS and ENCRYPT_METHOD (YESCRYPT on RHEL 10). {{/etc/motd}} is shown after login; {{/etc/issue}} is shown before the login prompt."),
        ],
      },
      {
        heading: "7.2 Create and change users",
        blocks: [
          p("{{useradd}} creates the account and, by default on RHEL, the home directory and mail spool. {{passwd}} sets the password. {{usermod}} changes an existing account; {{userdel -r}} removes the account, home directory and mail spool."),
          cmd("# Create two users\nuseradd natasha\nuseradd -s /sbin/nologin harry\npasswd natasha\n\n# Set a password non-interactively (lab use only)\necho \"redhat\" | passwd --stdin natasha\n\n# Rename max to developer, change UID, comment and move the home directory\nusermod -l developer -u 1100 -c \"Developer\" -d /home/developer -m max\n\n# Remove a user and their home directory\nuserdel -r natasha", "Changing password for user natasha.\npasswd: all authentication tokens updated successfully.\npasswd: all authentication tokens updated successfully."),
          table(
            ["usermod option", "Effect"],
            [
              ["-l newname oldname", "Change the login name"],
              ["-u 1100", "Change the UID (combine with -d ... -m to move the home directory and fix ownership in one step)"],
              ["-g group", "Change the primary group"],
              ["-aG group1,group2", "Append supplementary groups; always use -a with -G or old groups are replaced"],
              ["-c \"Comment\"", "Change the GECOS comment"],
              ["-d /home/new -m", "Set a new home directory and move existing contents"],
              ["-s /sbin/nologin", "Change the login shell to a non-interactive shell"],
              ["-L / -U", "Lock / unlock the password"],
            ]
          ),
          note("Moving the home directory", "{{usermod -d /home/developer -m oldname}} moves the old home to the new path. When you combine it with {{-l developer}}, use the existing login name (max) as the final argument."),
        ],
      },
      {
        heading: "7.3 Password aging with chage",
        blocks: [
          cmd("# Set minimum 10 days, maximum 30 days, warning 5 days, expire on 2026-12-31\nchage -m 10 -M 30 -W 5 -E 2026-12-31 sample\nchage -l sample", "Last password change                                    : Dec 15, 2026\nPassword expires                                        : Jan 14, 2027\nPassword inactive                                       : never\nAccount expires                                         : Dec 31, 2026\nMinimum number of days between password change          : 10\nMaximum number of days between password change          : 30\nNumber of days of warning before password expires       : 5"),
          table(
            ["Option", "Field in /etc/shadow", "Meaning"],
            [
              ["-m N", "Minimum", "Days a user must wait before changing the password again"],
              ["-M N", "Maximum", "Days the password stays valid"],
              ["-W N", "Warning", "Days of warning before expiry"],
              ["-I N", "Inactive", "Days after expiry before the account is disabled"],
              ["-E YYYY-MM-DD", "Account expires", "Absolute account expiry date; -E -1 removes it"],
              ["-l", "Display", "Show the current aging values"],
              ["-d 0", "Last change", "Force a password change at next login (chage -d 0 user)"],
            ]
          ),
        ],
      },
      {
        heading: "7.4 Groups: groupadd, groupmod, gpasswd",
        blocks: [
          p("Each user has one primary group (field 4 of /etc/passwd) and any number of supplementary groups. Files a user creates are owned by that user's primary group unless a directory's SGID bit or another mechanism says otherwise."),
          cmd("# Create and rename a group\nuseradd user1; useradd user2; useradd user3; useradd user4\ngroupadd college\ngroupmod -n office -g 2000 college\n\n# Add four members at once (replace or set the member list)\ngpasswd -M user1,user2,user3,user4 office\n\n# Add one member / remove one member\ngpasswd -a user1 office\ngpasswd -d user2 office\n\n# Make office the primary group of sample\nusermod -g office sample\nid sample\ngetent group office", "uid=1001(sample) gid=2000(office) groups=2000(office)\noffice:x:2000:user1,user3,user4"),
          table(
            ["Command", "Purpose"],
            [
              ["groupadd office", "Create a group (use -g 2000 to choose the GID)"],
              ["groupmod -n office college", "Rename a group; the GID does not change unless -g is also given"],
              ["groupmod -g 2000 office", "Change the GID"],
              ["gpasswd -a user office", "Add a user to the supplementary member list"],
              ["gpasswd -M u1,u2,u3 office", "Replace the entire member list with the given users"],
              ["gpasswd -d user office", "Remove a user from the member list"],
              ["groupdel office", "Delete a group (must not be a primary group of any user)"],
            ]
          ),
          warn("-M replaces the member list", "{{gpasswd -M a,b office}} sets exactly a and b. It is ideal for exams that list all members in one step, but it removes any other existing members."),
        ],
      },
      {
        heading: "7.5 sudo: visudo and /etc/sudoers",
        blocks: [
          p("Edit sudo policy with {{visudo}}, never in a plain editor. visudo locks the file and checks the syntax before saving, which prevents a typo from removing all administrative access. The rule format is {{who where=(as_whom) what}}."),
          cmd("visudo", "# User privilege specification\nroot    ALL=(ALL:ALL) ALL\n\n# Lab rules\nsample  ALL=(ALL)     ALL\n%office ALL=(ALL)     NOPASSWD: ALL\n\n# Members of the wheel group can run all commands (RHEL default)\n%wheel  ALL=(ALL)     ALL"),
          table(
            ["Rule", "Meaning"],
            [
              ["sample ALL=(ALL) ALL", "User sample may run any command as any user; a password is required"],
              ["sample ALL=(ALL) NOPASSWD: ALL", "Same, without a password prompt"],
              ["%office ALL=(ALL) NOPASSWD: ALL", "Every member of group office gets passwordless sudo"],
              ["%wheel ALL=(ALL) ALL", "Default RHEL rule for administrators in the wheel group"],
            ]
          ),
          cmd("visudo -cf /etc/sudoers\ngrep -E '^(sample|%office)' /etc/sudoers\nusermod -aG wheel sample   # alternative: use the standard wheel group", "/etc/sudoers: parsed OK\nsample  ALL=(ALL)     NOPASSWD: ALL\n%office ALL=(ALL)     NOPASSWD: ALL"),
          tip("Check permissions", "Use {{sudo -l -U sample}} to see what sudo rules apply to a user. The % prefix means group. A rule written for a group only helps users who are members of that group at run time."),
        ],
      },
      {
        heading: "7.6 Login banners and skeleton files",
        blocks: [
          p("{{/etc/motd}} is printed after a successful login. {{/etc/issue}} is printed on the text console before the login prompt. Files placed in {{/etc/skel}} are copied into the home directory of every user created after the change; existing homes are not updated automatically."),
          cmd("echo \"Welcome to redhat\" > /etc/motd\necho \"Thanks for login\" > /etc/issue\n\n# Default files for all new users\ntouch /etc/skel/sample /etc/skel/test\nls -la /etc/skel\n\n# Test: create a new user and inspect the home directory\nuseradd newuser\nls -la /home/newuser", "total 8\ndrwxr-xr-x. 2 root root  4096 Dec 15 10:10 .\ndrwxr-xr-x. 1 root root  4096 Dec 15 10:10 ..\n-rw-r--r--. 1 root root    18 Dec 15 10:10 .bash_logout\n-rw-r--r--. 1 root root   141 Dec 15 10:10 .bash_profile\n-rw-r--r--. 1 root root   492 Dec 15 10:10 .bashrc\n-rw-r--r--. 1 root root     0 Dec 15 10:10 sample\n-rw-r--r--. 1 root root     0 Dec 15 10:10 test\n..."),
          note("Existing users", "To copy skeleton files into an existing home, run {{cp -r /etc/skel/. /home/user/}} and fix ownership with {{chown -R user:user /home/user}}. Do not overwrite files the user already edited without a reason."),
        ],
      },
    ],
    commands: [
      { cmd: "useradd natasha", desc: "Create a user with default home, group and shell settings." },
      { cmd: "useradd -s /sbin/nologin harry", desc: "Create a user that cannot log in interactively." },
      { cmd: "passwd natasha", desc: "Interactively set a user's password." },
      { cmd: "echo \"redhat\" | passwd --stdin natasha", desc: "Set a password non-interactively (lab use only)." },
      { cmd: "usermod -l developer -u 1100 -c \"Developer\" -d /home/developer -m max", desc: "Rename max, set UID 1100, comment and move the home directory." },
      { cmd: "usermod -aG wheel sample", desc: "Append the wheel supplementary group to sample." },
      { cmd: "usermod -L sample / usermod -U sample", desc: "Lock or unlock a user's password." },
      { cmd: "userdel -r natasha", desc: "Delete the user, home directory and mail spool." },
      { cmd: "chage -m 10 -M 30 -W 5 -E 2026-12-31 sample", desc: "Set password aging and an account expiry date." },
      { cmd: "chage -l sample", desc: "List password aging values for sample." },
      { cmd: "groupmod -n office -g 2000 college", desc: "Rename group college to office and set GID 2000." },
      { cmd: "gpasswd -M user1,user2,user3,user4 office", desc: "Set the office member list." },
      { cmd: "usermod -g office sample", desc: "Set office as sample's primary group." },
      { cmd: "visudo", desc: "Safely edit /etc/sudoers with syntax checking." },
      { cmd: "visudo -cf /etc/sudoers", desc: "Check sudoers syntax without editing." },
      { cmd: "echo \"Welcome to redhat\" > /etc/motd", desc: "Set the post-login message." },
      { cmd: "echo \"Thanks for login\" > /etc/issue", desc: "Set the pre-login console message." },
      { cmd: "touch /etc/skel/sample /etc/skel/test", desc: "Give every new user two default files." },
    ],
  },

  {
    number: 8,
    day: 2,
    title: "Files & Directory Permissions",
    shortTitle: "Permissions",
    summary: "Read and set read, write and execute permissions, change ownership, and apply SUID, SGID, sticky bit and umask correctly.",
    objectives: [
      "Decode the permission string from ls -l and ls -ld.",
      "Use chmod symbolic and numeric modes, chown and chgrp.",
      "Apply SUID, SGID and the sticky bit, and set a persistent umask.",
    ],
    sections: [
      {
        heading: "8.1 Reading permissions with ls",
        blocks: [
          p("{{ls -l}} shows a type character, three permission triples (user, group, other), the link count, owner, group, size, date and name. For directories, {{ls -ld}} shows the directory itself instead of its contents, and {{ls -lh}} makes sizes human-readable."),
          cmd("ls -l /etc/passwd /etc/shadow\nls -ld /data /shared_dir\ntouch /data/report && ls -lh /data/report", "-rw-r--r--. 1 root root  2140 Dec 15 10:24 /etc/passwd\n----------. 1 root root  1502 Dec 15 10:24 /etc/shadow\ndrwxrws---. 2 root office 4096 Dec 15 10:30 /data\ndrwxrwxrwt. 2 root root   4096 Dec 15 10:31 /shared_dir\n-rw-r--r--. 1 root office 0 Dec 15 10:31 /data/report"),
          table(
            ["Position", "Example", "Meaning"],
            [
              ["1", "-", "Type: - file, d directory, l symlink, b/c block/char device"],
              ["2–4", "rw-", "Owner (user) permissions"],
              ["5–7", "r--", "Group permissions"],
              ["8–10", "r--", "Other permissions"],
              ["11", ". or +", "SELinux context indicator (. no context, + context, or ACL)"],
            ]
          ),
          note("Directory permissions mean something different", "On a directory, r lets you list names, w lets you create or delete entries, and x lets you enter the directory and access files by name. Without x, even read permission cannot open files inside."),
        ],
      },
      {
        heading: "8.2 chmod: symbolic and numeric modes",
        blocks: [
          p("Symbolic mode uses {{u}} (user), {{g}} (group), {{o}} (other), {{a}} (all), operators {{+}}, {{-}}, {{=}}, and permissions {{r}}, {{w}}, {{x}}. Numeric (octal) mode uses 4 for read, 2 for write and 1 for execute, added for each triple."),
          table(
            ["Binary", "Octal", "Permission"],
            [
              ["100", "4", "Read (r)"],
              ["010", "2", "Write (w)"],
              ["001", "1", "Execute (x)"],
              ["110", "6", "Read + write (rw-)"],
              ["111", "7", "Read + write + execute (rwx)"],
              ["101", "5", "Read + execute (r-x)"],
            ]
          ),
          cmd("touch /data/file\nchmod u+x /data/file          # owner can execute\nchmod g-w,o= /data/file      # remove group write; give others no permissions\nchmod 640 /data/file         # rw-r-----\nchmod -R 755 /data/project   # recursive: rwxr-xr-x\nchmod 770 /data              # rwxrwx---\nls -ld /data /data/file", "drwxrwx---. 2 root office 4096 Dec 15 10:34 /data\n-rw-r-----. 1 root office    0 Dec 15 10:36 /data/file"),
          tip("Octal mental math", "For each triple, add the values: {{rwx = 4+2+1 = 7}}, {{rw- = 4+2 = 6}}, {{r-x = 4+1 = 5}}, {{r-- = 4}}. A leading digit (0–7) adds special bits: 4 SUID, 2 SGID, 1 sticky."),
        ],
      },
      {
        heading: "8.3 Ownership: chown and chgrp",
        blocks: [
          cmd("chown root:office /data\nchown student /home/student/report.txt\nchgrp office /data\nchown -R student:student /home/student/project\nchown -R :office /data\nls -ld /data", "drwxrwx---. 2 root office 4096 Dec 15 10:35 /data"),
          p("{{chown user:group path}} sets both owner and group in one command. {{chown :group path}} changes only the group. {{chgrp}} changes only the group. Use {{-R}} for a recursive change, and check the result before and after."),
        ],
      },
      {
        heading: "8.4 Special permissions: SUID, SGID and the sticky bit",
        blocks: [
          table(
            ["Special bit", "Numeric", "Symbolic", "Effect on files", "Effect on directories"],
            [
              ["SUID", "4 (4000)", "u+s", "Runs with the file owner's effective UID", "Usually ignored on Linux"],
              ["SGID", "2 (2000)", "g+s", "Runs with the file's group effective GID", "New files and subdirectories inherit the directory's group"],
              ["Sticky", "1 (1000)", "o+t", "Older systems: keep program in memory (ignored now)", "Only a file's owner, the directory owner or root may delete or rename entries"],
            ]
          ),
          cmd("# SUID: classic example is /usr/bin/passwd\nls -l /usr/bin/passwd\n-rwsr-xr-x. 1 root root 32664 Nov 12 09:14 /usr/bin/passwd\n\n# SGID on /data: new files inherit group office\nchown root:office /data\nchmod 770 /data\nchmod g+s /data            # or: chmod 2770 /data\nls -ld /data\ndrwxrws---. 2 root office 4096 Dec 15 10:38 /data\n\n# Sticky bit on /shared_dir: users cannot delete each other's files\nmkdir /shared_dir\nchmod 1777 /shared_dir     # or: chmod o+t /shared_dir\nls -ld /shared_dir\ndrwxrwxrwt. 2 root root 4096 Dec 15 10:39 /shared_dir"),
          p("In the permission string, SUID replaces the owner's x with {{s}} (or {{S}} when x is not set), SGID replaces the group's x with {{s}} (or {{S}}), and the sticky bit replaces other's x with {{t}} (or {{T}}). Numeric mode makes the bit explicit: 4755, 2770, 1777."),
          cmd("# Proof of SGID inheritance\nsu - student -c \"touch /data/from_student\"\nls -l /data/from_student\n-rw-r--r--. 1 student office 0 Dec 15 10:41 /data/from_student"),
          note("SUID on scripts", "Linux ignores SUID on shell scripts for security reasons. SUID is useful on compiled programs such as passwd, su and mount helper binaries."),
        ],
      },
      {
        heading: "8.5 umask: default permissions for new files",
        blocks: [
          p("{{umask}} is a mask that removes permission bits from new files and directories. Directories start from 777 and files from 666 (files do not get execute by default). The shell subtracts the mask bit by bit. The default on RHEL is 022, which gives directories 755 and files 644."),
          cmd("umask\numask -S\numask 012\numask\nmkdir /home/sample/newdir\ntouch /home/sample/newfile\nls -ld /home/sample/newdir /home/sample/newfile", "0022\nu=rwx,g=rx,o=rx\n0012\ndrwxr-x-wx. 2 sample sample 4096 Dec 15 10:44 /home/sample/newdir\n-rw-rw-r--. 1 sample sample    0 Dec 15 10:44 /home/sample/newfile"),
          p("With {{umask 012}}: directories use 777 minus 012 = 765 ({{rwxrw-r-x}}) and files use 666 minus 012 = 664 ({{rw-rw-r--}}). To make the mask persistent for one user, add it to {{~/.bash_profile}} (login shells) or {{~/.bashrc}} (interactive non-login shells). To make it system-wide, add it to {{/etc/profile}}."),
          cmd("# Persistent user umask\nvim /home/sample/.bash_profile\n# Add this line:\numask 012\n\n# Test in a fresh login shell\nsu - sample -c \"umask; touch umask-file; mkdir umask-dir; ls -ld umask-*\"", "0012\n-rw-rw-r--. 1 sample sample 0 Dec 15 10:47 umask-file\ndrwxr-x-wx. 2 sample sample 4096 Dec 15 10:47 umask-dir"),
          warn("Not plain subtraction with odd masks", "For {{umask 012}}, 777 - 012 = 765 works. For masks like 027, use bit logic: 777 minus bits 027 gives 750, and 666 minus bits 027 gives 640. {{umask -S}} shows the symbolic result."),
        ],
      },
    ],
    commands: [
      { cmd: "ls -l /data", desc: "Show long listing with permissions and ownership." },
      { cmd: "ls -ld /data", desc: "Show the directory entry itself, not its contents." },
      { cmd: "ls -lh /data/report", desc: "Long listing with human-readable sizes." },
      { cmd: "chmod u+x,g-w,o= /data/file", desc: "Symbolic permission change." },
      { cmd: "chmod 770 /data", desc: "Numeric mode: rwxrwx---." },
      { cmd: "chmod 2770 /data", desc: "Numeric mode with SGID: rwxrws---." },
      { cmd: "chmod g+s /data", desc: "Set SGID so new files inherit the group." },
      { cmd: "chmod 1777 /shared_dir", desc: "Set the sticky bit with world-writable permissions." },
      { cmd: "chmod o+t /shared_dir", desc: "Symbolic way to set the sticky bit." },
      { cmd: "chown root:office /data", desc: "Set owner and group together." },
      { cmd: "chgrp office /data", desc: "Change only the group owner." },
      { cmd: "chown -R student:student /home/student/project", desc: "Recursively set owner and group." },
      { cmd: "umask 012", desc: "Set the current shell's creation mask." },
      { cmd: "umask -S", desc: "Show the mask in symbolic form." },
      { cmd: "echo \"umask 012\" >> /home/sample/.bash_profile", desc: "Make the umask persistent for login shells." },
    ],
  },
];
