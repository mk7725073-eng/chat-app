import { execFileSync } from "node:child_process";

let input = "";
for await (const chunk of process.stdin) input += chunk;

const file = JSON.parse(input).tool_input?.file_path;
if (file && /\.(tsx?|jsx?|json|css)$/.test(file)) {
  try {
    execFileSync(
      process.execPath,
      [
        "node_modules/@biomejs/biome/bin/biome",
        "check",
        "--write",
        "--no-errors-on-unmatched",
        file,
      ],
      { cwd: process.env.CLAUDE_PROJECT_DIR, stdio: "pipe" },
    );
  } catch (error) {
    process.stderr.write(String(error.stdout ?? error.message));
    process.exit(2);
  }
}
