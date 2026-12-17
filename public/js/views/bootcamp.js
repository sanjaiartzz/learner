// View 1: bootcamp flow, Day 1 foundation flowchart, 9:00–4:00 timetable, chapter map and quiz.
import { chapters, chapterByNumber } from "../data/chapters.js";
import { dayPlans, dayPlanByNumber, scheduleSlots, bootcampMeta } from "../data/schedule.js";
import { quizQuestions } from "../data/quiz.js";
import { icon } from "../lib/icons.js";
import { esc, rich, bindCodeActions, codeBlock } from "../lib/dom.js";

const DAY1_FLOW = [
  {
    title: "Know the exam & your machine",
    sub: "EX200 rules · identity commands",
    summary:
      "EX200 is a hands-on, performance-based exam. You perform real tasks on RHEL 10 machines and the result is graded. Start every task by checking where you are and which machine you are on.",
    points: [
      "Read each task twice and note the exact names: users, groups, paths, ports and sizes.",
      "{{hostnamectl}} shows the hostname, operating system, kernel and virtualization platform.",
      "{{uname -a}} prints the kernel release and architecture; {{whoami}} prints the effective user.",
      "Verify every change with a second command; never assume it worked.",
    ],
    label: "bash",
    command: "hostnamectl\nuname -a\nwhoami",
    output:
      " Static hostname: workstation.lab.example.com\nOperating System: Red Hat Enterprise Linux 10.0 (Coughlan)\n          Kernel: Linux 6.12.0-55.9.1.el10_0.x86_64\nLinux workstation.lab.example.com 6.12.0-55.9.1.el10_0.x86_64 #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux\nstudent",
  },
  {
    title: "Linux family tree & OS architecture",
    sub: "Kernel · shell · FHS · systemd",
    summary:
      "RHEL is a Linux distribution: the kernel talks to hardware, GNU utilities and shells run your commands, and systemd manages services. The Filesystem Hierarchy Standard (FHS) gives every directory a job: {{/etc}} for configuration, {{/var}} for variable data, {{/home}} for user homes and {{/mnt}} for temporary mounts.",
    points: [
      "The kernel manages CPU, memory, disks and devices; user space talks to it through system calls.",
      "systemd starts services and targets; {{systemctl}} controls them and {{journalctl}} reads their logs.",
      "Read the manual: {{man lsblk}}, {{man 5 passwd}} for file formats, {{man -k keyword}} to search.",
      "Use absolute paths in exam answers and check {{lsblk}} before you touch any disk.",
    ],
    label: "bash",
    command: "man 5 hier\nlsblk\nsystemctl is-active sshd\nfindmnt /",
    output:
      "NAME          MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda             8:0    0   40G  0 disk\n├─sda1          8:1    0    1G  0 part /boot\n└─sda3          8:3    0 38.8G  0 part\n  └─rhel-root 253:0    0 36.8G  0 lvm  /\nactive\nTARGET SOURCE           FSTYPE OPTIONS\n/      /dev/mapper/rhel-root xfs   rw,relatime",
  },
  {
    title: "Core command toolkit",
    sub: "Memory · disks · grep · pipes",
    summary:
      "Use {{free -h}} for memory, {{lsblk}} for block devices, {{bc}} and {{cal}} for quick math, and {{grep}} with pipes and redirection to shape output. {{>}} replaces a file, {{>>}} appends to it and {{2>}} captures errors only.",
    points: [
      "A pipe {{|}} sends standard output of the left command to standard input of the right command.",
      "{{grep}} options: {{-i}} ignore case, {{-v}} invert the match, {{-n}} show line numbers, {{-r}} recurse.",
      "Redirect the first write with {{>}} and every later write with {{>>}} so earlier output is kept.",
      "Use {{head -n}} and {{tail -n}} to keep output short; {{less}} pages through a file.",
    ],
    label: "bash",
    command:
      "hostnamectl > /home/student/sysreport.txt\nuname -a >> /home/student/sysreport.txt\nfree -h >> /home/student/sysreport.txt\nlsblk >> /home/student/sysreport.txt\ngrep -i linux /home/student/sysreport.txt | head -n 3",
    output:
      "Operating System: Red Hat Enterprise Linux 10.0 (Coughlan)\n      Kernel: Linux 6.12.0-55.9.1.el10_0.x86_64\nLinux workstation.lab.example.com 6.12.0-55.9.1.el10_0.x86_64 #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux",
  },
  {
    title: "Files, editors & remote access",
    sub: "Links · vim · SSH keys · subscriptions",
    summary:
      "Build nested trees with {{mkdir -p}}, prove the difference between symbolic and hard links, do a global replace in vim with {{:%s/old/new/g}}, and set up Ed25519 keys with {{ssh-keygen}} and {{ssh-copy-id}}. Finish the day with {{subscription-manager}} and RHEL Lightspeed ({{c}}).",
    points: [
      "A symbolic link stores a path and dangles when the target is deleted; a hard link shares the inode and keeps the data.",
      "In vim: {{i}} inserts, {{Esc}} returns to Normal mode, {{:set nu}} shows numbers, {{:wq}} saves and quits.",
      "{{ssh-keygen -t ed25519 -f KEY -N \"\"}} makes a passwordless key; {{ssh-copy-id -i KEY.pub user@host}} installs it.",
      "{{subscription-manager register/status/repos}} manages subscriptions; {{c \"question\"}} asks Lightspeed (online only).",
    ],
    label: "bash",
    command:
      "mkdir -p /sample/sample1/sample2/sample3/project\nln -s /sample/sample1/sample2/sample3/project/soft /home/student/soft\nssh-keygen -t ed25519 -f /home/student/.ssh/id_ed25519 -N \"\"\nssh-copy-id -i /home/student/.ssh/id_ed25519.pub student@servera",
    output: "",
  },
];

function quizForDay(day) {
  return quizQuestions.filter((q) => q.day === day);
}

function chapterChip(number) {
  const chapter = chapterByNumber.get(Number(number));
  if (!chapter) return "";
  return `<button type="button" class="chapter-chip" data-action="open-chapter" data-chapter="${chapter.number}" title="Open Chapter ${chapter.number}: ${esc(chapter.title)}">Ch ${chapter.number} · ${esc(chapter.shortTitle || chapter.title)}</button>`;
}

function renderFlowchart(state) {
  const active = Math.max(0, Math.min(DAY1_FLOW.length - 1, state.bootcamp.flowStep));
  const step = DAY1_FLOW[active];
  return `
    <div class="card" style="margin-bottom:1rem" aria-label="Day 1 foundation flowchart">
      <div class="section-head">
        <div>
          <span class="eyebrow">${icon("layers", 14)} Day 1 interactive foundation flow</span>
          <h3>Four steps from first login to remote access</h3>
          <p>Select a step to see what it covers, the commands to practise and the key exam habits.</p>
        </div>
        <span class="badge ch">Step ${active + 1} of ${DAY1_FLOW.length}</span>
      </div>
      <div class="flowchart">
        <div class="flow-track" role="group" aria-label="Day 1 flow steps">
          ${DAY1_FLOW.map(
            (s, i) => `
            <button type="button" class="flow-step" data-action="flow-step" data-step="${i}" aria-pressed="${i === active}">
              <span class="step-num">${i + 1}</span>
              <strong>${esc(s.title)}</strong>
              <span class="step-sub">${esc(s.sub)}</span>
            </button>`
          ).join("")}
        </div>
        <div class="flow-detail">
          <h3><span class="badge day">Step ${active + 1}</span> ${esc(step.title)}</h3>
          <p>${rich(step.summary)}</p>
          <ul>${step.points.map((p) => `<li>${rich(p)}</li>`).join("")}</ul>
          ${codeBlock(`flow-cmd-${active}`, step.label, step.command, step.output, { filename: `day1-step-${active + 1}.sh` })}
          <div class="flow-nav">
            <button type="button" class="btn small" data-action="flow-step" data-step="${active - 1}" ${active === 0 ? "disabled" : ""}>Previous</button>
            <button type="button" class="btn small primary" data-action="flow-step" data-step="${active + 1}" ${active === DAY1_FLOW.length - 1 ? "disabled" : ""}>Next step ${icon("arrowDown", 14)}</button>
          </div>
        </div>
      </div>
    </div>`;
}

function renderDay(plan) {
  const slots = scheduleSlots
    .map((slot) => {
      if (slot.kind === "break") {
        return `
          <div class="slot break">
            <div>
              <div class="slot-time">${esc(slot.time)}</div>
              <div class="slot-label">${esc(slot.label)}</div>
            </div>
            <div class="subtle small">${esc(slot.format)} · ${esc(slot.duration)}</div>
          </div>`;
      }
      const session = plan.sessions[slot.key];
      if (!session) return "";
      return `
        <div class="slot ${slot.kind === "capstone" ? "slot-capstone" : ""}">
          <div>
            <div class="slot-time">${esc(slot.time)}</div>
            <div class="slot-label">${esc(slot.label)} · ${esc(slot.duration)}</div>
          </div>
          <div>
            <div class="slot-title">${esc(session.title)}</div>
            <div class="subtle small" style="margin-bottom:0.4rem">${esc(slot.format)}</div>
            <p>${rich(session.description)}</p>
            <ul>${session.points.map((pt) => `<li>${rich(pt)}</li>`).join("")}</ul>
          </div>
        </div>`;
    })
    .join("");

  return `
    <div class="day-outcome">
      ${icon("check", 18)}
      <div>
        <strong>Day ${plan.day} outcome — ${esc(plan.title)}</strong><br>
        ${rich(plan.outcome)}
      </div>
    </div>
    <p class="subtle">${rich(plan.theme)}</p>
    <div class="row wrap" style="margin-bottom:0.9rem">
      <span class="badge day">Chapters today</span>
      ${plan.chapters.map(chapterChip).join("")}
    </div>
    <div class="timeline">${slots}</div>`;
}

function renderChapterMap() {
  return `
    <section class="section" aria-labelledby="chapter-map-title">
      <div class="section-head">
        <div>
          <h2 id="chapter-map-title">Day-wise chapter mapping</h2>
          <p>All 23 chapters, in the exact order they are taught across the five days. Select a chapter to open its notes.</p>
        </div>
        <span class="badge ok">${chapters.length} chapters</span>
      </div>
      <div class="table-wrap">
        <table class="data chapter-map">
          <thead>
            <tr><th>Day</th><th>Theme</th><th>Chapters (23 total)</th></tr>
          </thead>
          <tbody>
            ${dayPlans
              .map(
                (plan) => `
              <tr>
                <td class="nowrap"><strong>Day ${plan.day}</strong><br><span class="faint small">${esc(plan.title)}</span></td>
                <td class="small subtle">${esc(plan.theme)}</td>
                <td>${plan.chapters.map(chapterChip).join("")}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
}

function renderQuiz(day, state) {
  const questions = quizForDay(day);
  const answers = state.bootcamp.quizAnswers;
  const answered = questions.filter((_, i) => answers[`${day}:${i}`] !== undefined);
  const correct = questions.filter((q, i) => answers[`${day}:${i}`] === q.answer);
  const allDone = answered.length === questions.length;
  return `
    <div class="section-head">
      <div>
        <span class="eyebrow">${icon("terminal", 14)} Menti-style recap</span>
        <h2>Day ${day} quiz</h2>
        <p>${questions.length} questions for Day ${day}. Pick one answer per question to see the explanation and your score.</p>
      </div>
      <button type="button" class="btn small" data-action="quiz-reset" ${answered.length === 0 ? "disabled" : ""}>Reset Day ${day} quiz</button>
    </div>
    <div class="quiz-score">
      <span>Answered <strong>${answered.length}/${questions.length}</strong></span>
      <span>Correct <strong>${correct.length}</strong></span>
      <span>${allDone ? (correct.length === questions.length ? '<span class="chip green">Perfect score</span>' : '<span class="chip amber">Review the explanations</span>') : '<span class="chip">Keep going</span>'}</span>
    </div>
    <div class="quiz-list">
      ${questions
        .map((q, qi) => {
          const picked = answers[`${day}:${qi}`];
          const isAnswered = picked !== undefined;
          const isCorrect = isAnswered && picked === q.answer;
          const chapter = chapterByNumber.get(q.chapter);
          return `
            <div class="quiz-q ${isAnswered ? (isCorrect ? "correct" : "wrong") : ""}">
              <div class="q-meta">
                <span class="badge">Q${qi + 1}</span>
                ${chapter ? `<button type="button" class="chapter-chip" data-action="open-chapter" data-chapter="${chapter.number}">Ch ${chapter.number} · ${esc(chapter.shortTitle || chapter.title)}</button>` : ""}
              </div>
              <div class="q-text">${rich(q.question)}</div>
              <div class="quiz-options">
                ${q.options
                  .map((opt, oi) => {
                    let cls = "opt";
                    if (isAnswered) {
                      if (oi === q.answer) cls += " correct";
                      if (oi === picked && oi !== q.answer) cls += " wrong";
                    }
                    return `<button type="button" class="${cls}" data-action="quiz-answer" data-q="${qi}" data-opt="${oi}" ${isAnswered ? "disabled" : ""} aria-pressed="${picked === oi}">
                      <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
                      <span>${rich(opt)}</span>
                    </button>`;
                  })
                  .join("")}
              </div>
              ${isAnswered ? `<div class="quiz-explain ${isCorrect ? "ok" : "nope"}"><strong>${isCorrect ? "Correct." : `Not quite — the answer is ${String.fromCharCode(65 + q.answer)}.`}</strong> ${rich(q.explain)}</div>` : ""}
            </div>`;
        })
        .join("")}
    </div>`;
}

export function renderBootcamp(root, ctx) {
  const state = ctx.state;
  const day = state.bootcamp.day;
  const plan = dayPlanByNumber.get(day);

  root.innerHTML = `
    <section class="hero">
      <span class="eyebrow">${icon("calendar", 14)} ${esc(bootcampMeta.exam)}</span>
      <h1>RHCSA Cloud Lab &amp; Bootcamp Studio</h1>
      <p>A five-day, instructor-led bootcamp for ${esc(bootcampMeta.platform)}. Each day runs 09:00–16:00 with four sessions, breaks, a capstone lab and a live recap quiz.</p>
      <div class="chips">
        <span class="chip green">${icon("calendar", 14)} ${esc(bootcampMeta.duration)}</span>
        <span class="chip">${icon("book", 14)} ${bootcampMeta.chapters} chapters</span>
        <span class="chip">${icon("wand", 14)} 29 lab tasks</span>
        <span class="chip">${icon("terminal", 14)} ${quizQuestions.length} quiz questions</span>
        <span class="chip blue">${icon("server", 14)} ${esc(bootcampMeta.labs)}</span>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div>
          <h2>5-day bootcamp flow</h2>
          <p>Select a day to see its sessions, timetable, chapters and recap quiz.</p>
        </div>
        <span class="badge day">Day ${day} · ${esc(plan ? plan.shortTitle : "")}</span>
      </div>
      <div class="day-tabs" role="tablist" aria-label="Bootcamp days">
        ${dayPlans
          .map(
            (p) => `
          <button type="button" class="day-tab ${p.day === day ? "active" : ""}" role="tab" aria-selected="${p.day === day}" data-action="select-day" data-day="${p.day}">
            Day ${p.day}
            <small>${esc(p.shortTitle)}</small>
          </button>`
          )
          .join("")}
      </div>
      ${day === 1 ? renderFlowchart(state) : ""}
      ${plan ? renderDay(plan) : ""}
    </section>

    ${renderChapterMap()}

    <section class="section" id="quiz-section" aria-labelledby="quiz-title">
      <span id="quiz-title" class="eyebrow">${icon("terminal", 14)} Check your understanding</span>
      ${renderQuiz(day, state)}
    </section>
  `;

  bindCodeActions(root);

  root.onclick = (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target)) return;
    const action = target.getAttribute("data-action");
    if (action === "select-day") {
      const next = Number(target.getAttribute("data-day"));
      if (next >= 1 && next <= 5) {
        state.bootcamp.day = next;
        renderBootcamp(root, ctx);
      }
    } else if (action === "flow-step") {
      const next = Number(target.getAttribute("data-step"));
      if (Number.isInteger(next) && next >= 0 && next < DAY1_FLOW.length) {
        state.bootcamp.flowStep = next;
        renderBootcamp(root, ctx);
      }
    } else if (action === "open-chapter") {
      ctx.openChapter(Number(target.getAttribute("data-chapter")));
    } else if (action === "quiz-answer") {
      const qi = Number(target.getAttribute("data-q"));
      const oi = Number(target.getAttribute("data-opt"));
      const questions = quizForDay(state.bootcamp.day);
      if (!questions[qi] || questions[qi].answer === undefined) return;
      const key = `${state.bootcamp.day}:${qi}`;
      if (state.bootcamp.quizAnswers[key] !== undefined) return;
      state.bootcamp.quizAnswers[key] = oi;
      renderBootcamp(root, ctx);
    } else if (action === "quiz-reset") {
      for (const k of Object.keys(state.bootcamp.quizAnswers)) {
        if (k.startsWith(`${state.bootcamp.day}:`)) delete state.bootcamp.quizAnswers[k];
      }
      renderBootcamp(root, ctx);
    }
  };
}
