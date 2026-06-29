#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { fileURLToPath } from "node:url";
import {
  intro,
  outro,
  select,
  confirm,
  spinner,
  log,
  cancel,
  isCancel,
} from "@clack/prompts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_NAME = "claude-model-orchestrator";
const SKILL_FILE = "SKILL.md";

const GLOBAL_SKILLS_DIR = path.join(os.homedir(), ".claude", "skills");
const GLOBAL_CLAUDE_MD = path.join(os.homedir(), ".claude", "CLAUDE.md");

function findLocalClaudeMd(): string | null {
  const home = os.homedir();
  let dir = process.cwd();
  while (dir !== home) {
    const candidate = path.join(dir, ".claude", "CLAUDE.md");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

function findLocalSkillsDir(): string {
  const home = os.homedir();
  let dir = process.cwd();
  while (dir !== home) {
    const claudeMd = path.join(dir, ".claude", "CLAUDE.md");
    if (fs.existsSync(claudeMd)) return path.join(dir, ".claude", "skills");
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), ".claude", "skills");
}

function patchClaudeMd(claudeMdPath: string, skillPath: string): void {
  const skillEntry = `| Multi-model orchestration, Opus+Sonnet+Haiku delegation | \`${skillPath}\` |`;

  if (!fs.existsSync(claudeMdPath)) {
    const content = `## Skills (Auto-load based on context)\n\nIMPORTANT: When you detect any of these contexts, IMMEDIATELY read the corresponding skill file BEFORE writing any code.\n\n### Framework/Library Detection\n\n| Context | Read this file |\n| ------- | -------------- |\n${skillEntry}\n`;
    fs.mkdirSync(path.dirname(claudeMdPath), { recursive: true });
    fs.writeFileSync(claudeMdPath, content, "utf8");
    return;
  }

  let content = fs.readFileSync(claudeMdPath, "utf8");

  if (content.includes(SKILL_NAME)) {
    const lines = content.split("\n");
    const updated = lines.map((line) =>
      line.includes(SKILL_NAME) ? skillEntry : line
    );
    fs.writeFileSync(claudeMdPath, updated.join("\n"), "utf8");
    return;
  }

  const tableHeaderPattern = /\| Context\s*\| Read this file \|/;
  if (tableHeaderPattern.test(content)) {
    content = content.replace(
      /((?:\|[^\n]+\|\n)+)/,
      (match) => match + skillEntry + "\n"
    );
  } else {
    content += `\n## Skills (Auto-load based on context)\n\n| Context | Read this file |\n| ------- | -------------- |\n${skillEntry}\n`;
  }

  fs.writeFileSync(claudeMdPath, content, "utf8");
}

async function main(): Promise<void> {
  intro("claude-model-orchestrator — skill installer");

  const scope = await select({
    message: "Install scope?",
    options: [
      {
        value: "global",
        label: "Global",
        hint: "~/.claude/skills/ — available in every project",
      },
      {
        value: "local",
        label: "Local",
        hint: ".claude/skills/ — current project only",
      },
    ],
  });

  if (isCancel(scope)) {
    cancel("Cancelled.");
    process.exit(0);
  }

  const isGlobal = scope === "global";
  const skillsDir = isGlobal ? GLOBAL_SKILLS_DIR : findLocalSkillsDir();
  const claudeMdPath = isGlobal
    ? GLOBAL_CLAUDE_MD
    : (findLocalClaudeMd() ??
      path.join(process.cwd(), ".claude", "CLAUDE.md"));

  const targetDir = path.join(skillsDir, SKILL_NAME);
  const targetFile = path.join(targetDir, SKILL_FILE);
  const skillRef = isGlobal
    ? `~/.claude/skills/${SKILL_NAME}/${SKILL_FILE}`
    : `.claude/skills/${SKILL_NAME}/${SKILL_FILE}`;

  const alreadyInstalled = fs.existsSync(targetFile);
  if (alreadyInstalled) {
    const overwrite = await confirm({
      message: `Skill already installed at ${targetFile}. Overwrite?`,
    });
    if (isCancel(overwrite) || !overwrite) {
      cancel("Cancelled.");
      process.exit(0);
    }
  }

  const s = spinner();
  s.start("Installing skill...");

  const sourceFile = path.resolve(__dirname, "..", SKILL_FILE);
  if (!fs.existsSync(sourceFile)) {
    s.stop("Error");
    log.error(`SKILL.md not found at ${sourceFile}`);
    process.exit(1);
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(sourceFile, targetFile);
  patchClaudeMd(claudeMdPath, skillRef);

  s.stop("Done.");

  log.success(`Skill installed → ${targetFile}`);
  log.success(`CLAUDE.md updated → ${claudeMdPath}`);
  log.info('Invoke with /claude-model-orchestrator in any Claude Code session.');

  outro("Happy orchestrating.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
