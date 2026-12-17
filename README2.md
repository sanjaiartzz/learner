# RHCSA Cloud Lab & Bootcamp Studio

A web app for the RHCSA EX200 (RHEL 10) 5-day bootcamp. It has a bootcamp schedule and quiz, notes for 23 chapters, a lab task and script generator, and a saved pack and custom task library.

## Start the app

The fastest way is the start script. It starts the server on port 3000:

    bash start.sh

On Linux or macOS you can also run `./start.sh`.

The start script uses `bun` from your PATH. If Bun is not on the PATH, it uses the `FREEBUFF_BUN` value from Freebuff Desktop. It stops with a clear message when Bun is not found.

You need Bun. The project has no other npm packages. You can also start the server without the script:

    bun run server.ts

Or use the package scripts:

    bun run start
    bun run dev

You can also call Bun by its full path, for example `"$FREEBUFF_BUN" run server.ts`.

Then open **http://127.0.0.1:3000** in your browser.

- **Port:** `3000` by default. Set `PORT` to change it: `PORT=8080 bun run server.ts`.
- **Host:** the server listens on `127.0.0.1` only. It is not open to other machines.
- **Database path:** set `RHCSA_DB_PATH` to use another file (see below).

Example with both values set:

    PORT=3000 RHCSA_DB_PATH=/path/to/my-lab.sqlite bun run server.ts

When the server starts, it prints the URL and the full database path.

To check the data and the script generator, run:

    bun run check

This runs `scripts/check.ts`. It checks the data counts, the task parameters, the random generator, and the syntax of the generated lab scripts.

## Where the database is stored

The database is a SQLite file stored at:

    data/rhcsa-studio.sqlite

This is inside the project folder. The server creates the `data/` folder on first start if it is missing.

To use a different file, set `RHCSA_DB_PATH` before you start the server:

    RHCSA_DB_PATH=/path/to/my-lab.sqlite bun run server.ts

The database stores two tables:

- `packs` — saved lab packs, with their task list and generated scripts.
- `custom_tasks` — the custom task library.

The database uses SQLite WAL mode. You may see `rhcsa-studio.sqlite-wal` and `rhcsa-studio.sqlite-shm` files beside it. This is normal.

The lab queue in the browser is not stored in the database. It is saved in the browser local storage.

## How to use the generated lab scripts on the lab VMs

Each lab pack gives three files:

- `student_tasks.txt` — the task sheet for students. It is not a script. Do not run it.
- `setup_lab.sh` — prepares the VM. It creates folders, files, users, services, and loopback disks. It also installs missing packages with `dnf` when it can.
- `verify_lab.sh` — grades the VM. It prints `[PASS]` or `[FAIL]` for each check, prints a score, and exits with a non-zero code when any check fails.

Steps on the RHEL 10 lab VM:

1. Download the three files from the generator (or from the saved pack in the library).
2. Copy `setup_lab.sh`, `verify_lab.sh`, and `student_tasks.txt` to the VM, for example to `/root/`.
3. Log in to the VM named in the task sheet. Both scripts must run as root, or they stop with an error:

        sudo bash setup_lab.sh

4. Give `student_tasks.txt` to the student. The student does each task in order on the VM.
5. Grade the work as root:

        sudo bash verify_lab.sh

6. Read the `[PASS]` and `[FAIL]` lines and the score. Fix each `[FAIL]` item, then run `verify_lab.sh` again.

Notes:

- Run `setup_lab.sh` again only to reset the lab. It removes the lab state. The lab state folder is `/var/lib/rhcsa-lab`.
- Some tasks need network access, for example subscriptions, Flatpak, Git, and container image pulls.
- Task ch19 locks the root password on purpose. The student must use the VM console and GRUB to recover it.
- Use a test VM. Some tasks change firewall, SELinux, storage, and account settings on purpose.
- A custom task without a check command is listed for manual review by `verify_lab.sh`.
- The generated scripts were only syntax-checked with `bash -n`. They were not run on a real RHEL 10 VM. Test a pack on a copy of your lab VM before you use it in class.
