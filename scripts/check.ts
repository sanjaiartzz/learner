// Project checks: data counts, task parameter validation and Bash syntax of generated scripts.
import { chapters } from "../public/js/data/chapters.js";
import { dayPlans, scheduleSlots } from "../public/js/data/schedule.js";
import { quizQuestions } from "../public/js/data/quiz.js";
import { taskBank } from "../public/js/data/taskBank.js";
import {
  defaultParams,
  generatePack,
  generateRandomQueue,
  normalizeParams,
  queueMeta,
  randomizeTask,
  restoreQueue,
  starterQueue,
} from "../public/js/lib/taskEngine.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  [OK]   ${name}`);
  } else {
    failures += 1;
    console.log(`  [FAIL] ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function runBashSyntax(file: string, label: string) {
  const proc = Bun.spawnSync(["bash", "-n", file], { stdout: "pipe", stderr: "pipe" });
  const err = new TextDecoder().decode(proc.stderr);
  check(`bash -n ${label}`, proc.exitCode === 0, err.split("\n").slice(0, 3).join(" | "));
}

console.log("Data checks");
check("23 chapters", chapters.length === 23, `got ${chapters.length}`);
check("7 schedule slots", scheduleSlots.length === 7, `got ${scheduleSlots.length}`);
check("5 day plans", dayPlans.length === 5, `got ${dayPlans.length}`);
const dayChapters = new Set(dayPlans.flatMap((d) => d.chapters));
check("all chapters mapped to a day", chapters.every((c) => dayChapters.has(c.number) && c.day >= 1 && c.day <= 5));
for (const day of dayPlans) {
  const n = quizQuestions.filter((q) => q.day === day.day).length;
  check(`Day ${day.day} has 5–10 quiz questions`, n >= 5 && n <= 10, `got ${n}`);
}
check("29 lab tasks", taskBank.length === 29, `got ${taskBank.length}`);
check("unique task IDs", new Set(taskBank.map((t) => t.id)).size === taskBank.length);
const covered = new Set(taskBank.flatMap((t) => t.chapters));
check("tasks cover all 23 chapters", [...Array(23)].every((_, i) => covered.has(i + 1)), `covered ${[...covered].sort((a, b) => a - b).join(",")}`);

console.log("Default parameter validation");
for (const task of taskBank) {
  const { errors } = normalizeParams(task, defaultParams(task));
  const keys = Object.keys(errors);
  check(`${task.id} defaults valid`, keys.length === 0, keys.map((k) => `${k}: ${errors[k]}`).join("; "));
}

console.log("Randomization (30 rounds per task, 3 different task seeds)");
for (const task of taskBank) {
  for (const seed of [1, 7, 42]) {
    const rng = makeRng(seed);
    let bad = "";
    for (let i = 0; i < 30 && !bad; i += 1) {
      const params = randomizeTask(task, rng);
      const { errors } = normalizeParams(task, params);
      const keys = Object.keys(errors);
      if (keys.length) bad = `seed ${seed} round ${i}: ${keys.map((k) => `${k}=${params[k]} (${errors[k]})`).join("; ")}`;
    }
    check(`${task.id} random seed ${seed}`, !bad, bad);
  }
}

console.log("Generated scripts");
const dir = mkdtempSync(path.join(tmpdir(), "rhcsa-check-"));
try {
  // 1. Starter queue with defaults
  const starter = starterQueue();
  const meta = queueMeta(starter);
  check("starter queue has all 23 chapters", meta.chapters.length === 23, `got ${meta.chapters.join(",")}`);
  const pack = generatePack(starter);
  const files: [string, string][] = [
    ["starter-setup.sh", pack.setup],
    ["starter-verify.sh", pack.verify],
    ["starter-student.txt", pack.student],
  ];
  for (const [name, content] of files) writeFileSync(path.join(dir, name), content);
  runBashSyntax(path.join(dir, "starter-setup.sh"), "starter setup_lab.sh");
  runBashSyntax(path.join(dir, "starter-verify.sh"), "starter verify_lab.sh");
  check("student sheet mentions 29 tasks", pack.student.includes("Tasks in this pack: 29"));

  // 2. Randomized queue for every task individually (one queue per task)
  let index = 0;
  for (const task of taskBank) {
    index += 1;
    const rng = makeRng(1000 + index);
    const params = randomizeTask(task, rng);
    const queue = [
      {
        uid: `t${index}`,
        taskId: task.id,
        title: task.title,
        day: task.day,
        chapters: task.chapters,
        params,
      },
    ];
    const single = generatePack(queue);
    writeFileSync(path.join(dir, `task-${index}-setup.sh`), single.setup);
    writeFileSync(path.join(dir, `task-${index}-verify.sh`), single.verify);
    runBashSyntax(path.join(dir, `task-${index}-setup.sh`), `${task.id} randomized setup`);
    runBashSyntax(path.join(dir, `task-${index}-verify.sh`), `${task.id} randomized verify`);
  }

  // 3. Empty queue
  const empty = generatePack([]);
  writeFileSync(path.join(dir, "empty-setup.sh"), empty.setup);
  writeFileSync(path.join(dir, "empty-verify.sh"), empty.verify);
  runBashSyntax(path.join(dir, "empty-setup.sh"), "empty setup");
  runBashSyntax(path.join(dir, "empty-verify.sh"), "empty verify");

  // 4. Custom task queue
  const customPack = generatePack(
    restoreQueue([
      { uid: "c1", taskId: "custom", title: "My task", custom: { title: "My task", instructions: "Do the thing.", setupCommands: "echo setup > /tmp/rhcsa-custom-test", checkCommand: "test -f /tmp/rhcsa-custom-test", chapter: 5 } },
    ])
  );
  writeFileSync(path.join(dir, "custom-setup.sh"), customPack.setup);
  writeFileSync(path.join(dir, "custom-verify.sh"), customPack.verify);
  runBashSyntax(path.join(dir, "custom-setup.sh"), "custom setup");
  runBashSyntax(path.join(dir, "custom-verify.sh"), "custom verify");
  check("custom task included in student sheet", customPack.student.includes("Do the thing."));

  // 5. Random queue generator filters
  const rq = generateRandomQueue({ days: [1], chapters: [], count: 4, randomize: true }, () => 0.42);
  check("random queue respects day filter", rq.length === 4 && rq.every((item) => taskBank.find((t) => t.id === item.taskId)?.day === 1));
  const rq2 = generateRandomQueue({ days: [], chapters: [14, 15], count: 3, randomize: true }, () => 0.13);
  check("random queue respects chapter filter", rq2.length === 3 && rq2.every((item) => item.chapters.some((c) => c === 14 || c === 15)));
  const rq3 = generateRandomQueue({ days: [4], chapters: [], count: 8, randomize: true }, Math.random);
  check("random queue can repeat tasks when count exceeds pool", rq3.length === 8);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
