# RHCSA Cloud Lab & Bootcamp Studio

A web app for the RHCSA EX200 (RHEL 10) 5-day bootcamp. It has:

- A bootcamp schedule, a daily flow, and a quiz.
- Notes for 23 chapters.
- A lab task and script generator (29 tasks).
- A saved pack library and custom tasks, stored in a SQLite database.

The app is plain HTML, CSS, and JavaScript on the browser side, with a small Bun server. It has no npm packages and no build step. After you install Bun, it runs offline.

---

## 1. What you need to install

| App | Needed? | Why |
| --- | --- | --- |
| **Bun** | **Yes** | Runs the server. The only required app. |
| **Git** | No (optional) | Only to download the project with `git clone` and to get updates with `git pull`. You can download the ZIP file instead. |
| **Bash** | No (optional) | Only to run `start.sh`. You can run `bun run server.ts` directly on every platform. |

You do **not** need Node.js or npm.

### Install Bun

**Windows** (open PowerShell, not `cmd`):

```powershell
powershell -c "irm bun.sh/install.ps1 | iex"
```

**RHEL 10, Fedora, and other Linux**:

```bash
curl -fsSL https://bun.sh/install | bash
source ~/.bash_profile
```

**macOS**:

```bash
curl -fsSL https://bun.sh/install | bash
```

After the install, close and open a new terminal, or load the file the installer says it changed. Then check Bun:

```
bun --version
```

#### If `bun` is not found right after the install

The installer adds `~/.bun/bin` to your PATH. It also prints the file it changed. If `bun --version` fails with `command not found` or `is not recognized`, the current terminal has not loaded that file yet. Use the fix for your platform:

| Platform | Fix |
| --- | --- |
| **Windows** (`cmd` / PowerShell) | Close the window and open a new `cmd` or PowerShell. If it still fails, call Bun by its full path (see below), or add `%USERPROFILE%\.bun\bin` to your user PATH in **Edit environment variables for your account**, then open a new terminal. |
| **RHEL 10 / Fedora / Linux** | Run `source ~/.bash_profile` (the installer adds the PATH line to `~/.bash_profile`, not `~/.bashrc`). A new terminal also works. If it still fails, call Bun by its full path. |
| **macOS** (zsh) | Run `source` on the file the installer printed (often `~/.zshrc` or `~/.zprofile`), or open a new terminal. If it still fails, call Bun by its full path. |

Full path to the Bun program, if `bun` is still not found:

| Platform | Command |
| --- | --- |
| Windows | `%USERPROFILE%\.bun\bin\bun.exe --version` (and `%USERPROFILE%\.bun\bin\bun.exe run server.ts`) |
| RHEL 10 / Linux / macOS | `~/.bun/bin/bun --version` (and `~/.bun/bin/bun run server.ts`) |

Temporary PATH fix for Linux or macOS, for the current terminal only:

```bash
export PATH="$HOME/.bun/bin:$PATH"
```

Harmless messages:

- On RHEL 10, `GDBus.Error ... PackageKit ... Could not activate remote peer` may show after `bun: command not found`. It comes from the shell looking for the missing command. It stops when `bun` works.
- On macOS, if the installer changed a different file than `~/.zshrc` (look at the `Added ... to $PATH in ...` line), source that file instead. A new terminal loads the shell profile automatically.

#### Check after the fix

```
bun --version
```

A version number like `1.4.x` means Bun is ready. You do not need to install Bun again.
### Install Git (optional)

| Platform | Command |
| --- | --- |
| Windows | `winget install --id Git.Git -e --source winget` (or download from https://git-scm.com/downloads) |
| RHEL 10 | `sudo dnf install -y git` |
| macOS | `xcode-select --install` or `brew install git` |

Git for Windows also installs **Git Bash**. On RHEL 10 and macOS, Bash is already installed.

---

## 2. Get the project

**Option A: Download the ZIP (no Git needed)**

1. Open the repository on GitHub.
2. Click **Code** > **Download ZIP**.
3. Extract the ZIP to a folder, for example `D:\RHCSA_Learner` or `~/rhcsa-studio`.
4. Make sure the folder contains `server.ts`, `package.json`, and `public/`. If the ZIP made another folder inside (like `rhcsa-studio-main`), go into that folder.

**Option B: Clone with Git (needs Git)**

```bash
git clone <repository-url> rhcsa-studio
cd rhcsa-studio
```

**From another computer:** copy the whole project folder. Copy `data/` too if you want your saved packs and custom tasks. Do not copy the `.freebuff` folder.

The database files (`data/*.sqlite*`) are in `.gitignore`, so GitHub does not keep your saved packs. A fresh clone starts with an empty database.

---

## 3. Start and stop the server

The server always listens on **http://127.0.0.1:3000** by default.

Run all commands from the project folder (the folder that contains `server.ts`).

### Start

Works on **all platforms** (Windows `cmd`, PowerShell, Git Bash, RHEL 10, macOS):

```
bun run server.ts
```

Other ways:

| Platform / terminal | Command |
| --- | --- |
| Any, using the package script | `bun run start` or `bun run dev` |
| Windows, Git Bash | `bash start.sh` |
| RHEL 10, macOS, Linux | `bash start.sh` or `./start.sh` |

`start.sh` uses `bun` from your PATH. If it does not find it, it tries the `FREEBUFF_BUN` value from Freebuff Desktop, then stops with a clear message.

When the server starts, it prints the URL and the full database path. Open **http://127.0.0.1:3000** in your browser.

> On Windows `cmd` / PowerShell, you do **not** need Bash or Git Bash. Use `bun run server.ts`.

### Stop

The normal way, on **all platforms**: press **Ctrl + C** in the same terminal window where the server is running.

- Closing the terminal window also stops the server on Windows.
- The app does not run in the background after you stop it. The browser page stops loading until you start the server again.

**If you lost the terminal window**, stop the server with these commands:

Windows (`cmd`):

```
netstat -ano | findstr :3000
taskkill /PID <process-id> /F
```

The last number in each `netstat` line is the process ID. Example: `taskkill /PID 12345 /F`.

RHEL 10, Fedora, Linux:

```
ss -ltnp | grep :3000
kill <process-id>
```

or stop it by name:

```bash
pkill -f "bun run server.ts"
```

macOS:

```bash
lsof -i :3000
kill <process-id>
```

or:

```bash
pkill -f "bun run server.ts"
```

If you started the server on another port, use that port number in the check command (for example `:3001`).

### Run in the background (optional)

RHEL 10 and macOS:

```bash
nohup bun run server.ts > studio.log 2>&1 &
```

Then stop it later with `pkill -f "bun run server.ts"`. The log is in `studio.log`.

### Change the port or the database file

| Terminal | Set the port |
| --- | --- |
| `cmd` (Windows) | `set PORT=3001` then `bun run server.ts` |
| PowerShell | `$env:PORT=3001; bun run server.ts` |
| Git Bash, RHEL 10, macOS | `PORT=3001 bun run server.ts` |
| `start.sh` | `PORT=3001 bash start.sh` |

Then open `http://127.0.0.1:3001`.

Example with a custom database path:

```
RHCSA_DB_PATH=/path/to/my-lab.sqlite PORT=3000 bun run server.ts
```

- **Host:** `127.0.0.1` only. Other machines cannot reach the server. That is on purpose, for safety in a class lab.
- **Port:** `3000` by default.
- **Database path:** `data/rhcsa-studio.sqlite` by default.

### Check the app

```
bun run check
```

This runs `scripts/check.ts`. It checks the data counts, the task parameters, the random generator, and the syntax of the generated lab scripts. It prints `[OK]` lines and exits with code 0 when all checks pass.

---

## 4. Where the database is stored

```
data/rhcsa-studio.sqlite
```

- The file is inside the project folder. The server creates `data/` on first start if it is missing.
- Set `RHCSA_DB_PATH` to use another file.
- The database stores two tables: `packs` (saved lab packs with task list and generated scripts) and `custom_tasks` (the custom task library).
- SQLite runs in WAL mode. You may see `rhcsa-studio.sqlite-wal` and `rhcsa-studio.sqlite-shm` beside the database. This is normal. Keep these files with the database when you copy it.
- The lab queue in the browser is **not** in the database. It is saved in browser local storage.

**Backup or move your data:** stop the server, then copy the whole `data/` folder.

---

## 5. How to use the generated lab scripts on the lab VMs

Each lab pack gives three files:

- `student_tasks.txt` — the task sheet for students. It is not a script. Do not run it.
- `setup_lab.sh` — prepares the VM. It creates folders, files, users, services, and loopback disks. It also installs missing packages with `dnf` when it can.
- `verify_lab.sh` — grades the VM. It prints `[PASS]` or `[FAIL]` for each check, prints a score, and exits with a non-zero code when any check fails.

Steps on the RHEL 10 lab VM:

1. Download the three files from the generator (or from a saved pack in the library).
2. Copy `setup_lab.sh`, `verify_lab.sh`, and `student_tasks.txt` to the VM, for example to `/root/`.
3. Log in to the VM named in the task sheet. Both scripts must run as root, or they stop with an error:

   ```bash
   sudo bash setup_lab.sh
   ```

4. Give `student_tasks.txt` to the student. The student does each task in order on the VM.
5. Grade the work as root:

   ```bash
   sudo bash verify_lab.sh
   ```

6. Read the `[PASS]` and `[FAIL]` lines and the score. Fix each `[FAIL]` item, then run `verify_lab.sh` again.

Notes:

- Run `setup_lab.sh` again only to reset the lab. It removes the lab state. The state folder is `/var/lib/rhcsa-lab`.
- Some tasks need network access, for example subscriptions, Flatpak, Git, and container image pulls.
- Task ch19 locks the root password on purpose. The student must use the VM console and GRUB to recover it.
- Use a test VM. Some tasks change firewall, SELinux, storage, and account settings on purpose.
- A custom task without a check command is listed for manual review by `verify_lab.sh`.
- The generated scripts were only syntax-checked with `bash -n`. They were not run on a real RHEL 10 VM. Test a pack on a copy of your lab VM before you use it in class.
- Do not run the generator scripts on the same machine that runs the studio, if that machine is not a test VM.

---

## 6. Running on RHEL 10 with Firefox

1. Install Bun (see section 1).
2. Copy the project folder or clone it with Git.
3. Run `bash start.sh` (or `bun run server.ts`).
4. Open `http://127.0.0.1:3000` in Firefox on the same machine.

The browser side needs no add-ons and no internet. The server binds to `127.0.0.1`, so Firefox on **another** machine cannot open it. The app has not been tested in Firefox or on RHEL 10 yet. Test it before class.

---

## 7. Troubleshooting

**`'bun' is not recognized` or `bun: command not found` (all platforms)**
The current terminal has not loaded the PATH change from the Bun installer yet. Close and open a new terminal, or run `source ~/.bash_profile` on RHEL 10. If it still fails, use the full path: `%USERPROFILE%\.bun\bin\bun.exe run server.ts` on Windows, or `~/.bun/bin/bun run server.ts` on RHEL 10 and macOS. See "If `bun` is not found right after the install" in section 1.

**`'bash' is not recognized` or `'git' is not recognized` (Windows)**
You do not need them. Run `bun run server.ts` instead. If you want Bash, install Git for Windows and use Git Bash.

**`Failed to start server. Is port 3000 in use?` (`EADDRINUSE`)**
Another copy of the server is already running, or another app uses port 3000.
- First try `http://127.0.0.1:3000` in your browser. It may already work.
- Or use another port: `set PORT=3001` then `bun run server.ts` (see section 3).
- To free port 3000, stop the old process (see "Stop" in section 3).

**The page does not open**
Check that the terminal still shows the server running and prints the URL. Use the exact port shown, for example `http://127.0.0.1:3001`. Do not use `https`.

**`start.sh` will not run on Windows**
Double-clicking `start.sh` does not work. Use Git Bash with `bash start.sh`, or run `bun run server.ts` in `cmd`.

**`bun run server.ts` says the file is not found**
You are not in the project folder. Go to the folder that contains `server.ts`, `package.json`, and `public/`.

**`bun run check` fails**
Send the failing `[ERROR]` line for review. Do not edit the check output to hide the error.

---

## 8. Project files

```
server.ts            Bun server: API, static files, SQLite
package.json         Scripts: dev, start, check
start.sh             One-command start script for Bash
README.md            This file
public/              Browser app: HTML, CSS, JS, data
  index.html
  styles.css
  js/app.js          App entry
  js/views/          Bootcamp, notes, generator, library
  js/lib/            DOM helpers, API client, task engine
  js/data/           Chapters, quiz, schedule, task bank
scripts/check.ts     Data and script syntax checks
data/                SQLite database (not in Git)
```

The server API:

- `GET /api/health` — health check.
- `GET /api/packs`, `POST /api/packs`, `GET /api/packs/:id`, `PUT` or `PATCH /api/packs/:id`, `DELETE /api/packs/:id` — saved packs.
- `GET /api/custom-tasks`, `POST /api/custom-tasks`, `GET /api/custom-tasks/:id`, `PUT` or `PATCH /api/custom-tasks/:id`, `DELETE /api/custom-tasks/:id` — custom tasks.
- Errors return JSON with an `error` message and the right HTTP status code (400, 404, 405, or 500).
