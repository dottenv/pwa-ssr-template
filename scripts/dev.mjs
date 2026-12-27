import { spawn } from "node:child_process";

const commands = [
  "tailwindcss -i ./app/static/src/app.css -o ./app/static/css/app.css --watch",
  "python -m app.cli styles watch",
];

const children = commands.map((command) =>
  spawn(command, { stdio: "inherit", shell: true })
);

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

for (const child of children) {
  child.on("exit", (code) => {
    if (code && code !== 0) stopAll(code);
  });
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
