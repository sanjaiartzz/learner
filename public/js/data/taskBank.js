// Combined lab task bank (29 tasks covering Chapters 1–23).
import { taskBankPart1 } from "./taskBankPart1.js";
import { taskBankPart2 } from "./taskBankPart2.js";
import { taskBankPart3 } from "./taskBankPart3.js";

export const taskBank = [...taskBankPart1, ...taskBankPart2, ...taskBankPart3];

export const taskById = new Map(taskBank.map((task) => [task.id, task]));

// Default starter queue that touches all 23 chapters.
export const starterTaskIds = [
  "ch01-sysreport",
  "ch02-links",
  "ch03-vim",
  "ch04-ssh-key",
  "ch0506-subscription-lightspeed",
  "ch07-users",
  "ch07-chage",
  "ch07-login-files",
  "ch07-groups",
  "ch07-sudo",
  "ch08-data-sgid",
  "ch08-sticky",
  "ch08-umask",
  "ch09-at",
  "ch09-cron",
  "ch10-lookup-timer",
  "ch11-local-repo",
  "ch12-flatpak",
  "ch13-services",
  "ch14-storage",
  "ch15-lvm",
  "ch1617-apache-port",
  "ch18-nfs",
  "ch19-troubleshooting",
  "ch20-logger",
  "ch20-rsyslog",
  "ch21-processes",
  "ch22-network",
  "ch23-podman",
];
