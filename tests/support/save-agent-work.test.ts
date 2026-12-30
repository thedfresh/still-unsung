import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The safety net of an agent run (scripts/save-agent-work.mjs): no work is lost when a run ends
// badly, and no private file reaches the public repository. Real git, in a folder of its own.

const script = join(process.cwd(), "scripts", "save-agent-work.mjs");
let root: string;
let work: string;
let remote: string;
let start: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.test", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function write(path: string, text: string) {
  mkdirSync(join(work, path, ".."), { recursive: true });
  writeFileSync(join(work, path), text);
}
function commit(path: string, text = path) {
  write(path, text);
  git(work, "add", path);
  git(work, "commit", "-qm", `Add ${path}`);
}
const push = () => git(work, "push", "-q", remote, "HEAD:refs/heads/hsa-9");
const branches = () => git(remote, "for-each-ref", "--format=%(refname:short)").split("\n").filter(Boolean);
const files = (branch = "hsa-9") => git(remote, "ls-tree", "-r", "--name-only", branch).split("\n");

function save(env: Record<string, string> = {}) {
  const run = spawnSync("node", [script], {
    cwd: work,
    encoding: "utf8",
    env: { ...process.env, REMOTE: remote, BRANCH: "hsa-9", TICKET: "HSA-9", START_SHA: start, RUN_ID: "77", AGENT_TMP: join(root, "tmp"), REFERENCE_DIR: join(root, "reference"), PR_FOUND: "", GITHUB_OUTPUT: join(root, "output"), RETRY_MS: "1", ...env },
  });
  return { code: run.status, out: run.stdout + run.stderr };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "save-agent-work-"));
  work = join(root, "work");
  remote = join(root, "remote.git");
  mkdirSync(join(root, "tmp"));
  git(root, "init", "-q", "--bare", remote);
  git(root, "init", "-q", "-b", "hsa-9", work);
  commit("first.txt");
  start = git(work, "rev-parse", "HEAD");
  const reference = join(root, "reference");
  git(root, "init", "-q", reference);
  writeFileSync(join(reference, "plan.md"), "An invented private plan.\n");
  git(reference, "add", ".");
  git(reference, "commit", "-qm", "Plan");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("save-agent-work", () => {
  it("pushes commits that never reached GitHub", () => {
    commit("work.txt");
    expect(save().code).toBe(0);
    expect(files()).toEqual(["first.txt", "work.txt"]);
  });

  it("saves commits and uncommitted files when a run is cut short, also with a left index.lock", () => {
    commit("one.txt");
    push();
    commit("two.txt");
    write("src/new.txt", "new");
    write("one.txt", "changed");
    writeFileSync(join(work, ".git", "index.lock"), "");
    expect(save().code).toBe(0);
    expect(files()).toEqual(["first.txt", "one.txt", "src/new.txt", "two.txt"]);
    expect(git(remote, "show", "hsa-9:one.txt")).toBe("changed");
    expect(git(remote, "log", "-1", "--format=%an %s", "hsa-9")).toBe("Claude Unfinished work, saved when the run ended");
  });

  it("does nothing when all the work is on GitHub, or there is none", () => {
    expect(save().out).toContain("Every commit is on GitHub");
    expect(branches()).toEqual([]);
    commit("work.txt");
    push();
    expect(save().code).toBe(0);
    expect(branches()).toEqual(["hsa-9"]);
  });

  it("names uncommitted files, and does not add them, when a pull request is ready", () => {
    commit("work.txt");
    push();
    write("stray.txt", "stray");
    expect(save({ PR_FOUND: "https://example.test/pull/1" }).out).toContain("stray.txt");
    expect(files()).toEqual(["first.txt", "work.txt"]);
  });

  it("never overwrites other commits: the work goes to a branch of its own", () => {
    commit("other.txt");
    push();
    git(work, "reset", "-q", "--hard", start);
    commit("mine.txt");
    write("loose.txt", "loose");
    expect(save().code).toBe(0);
    expect(files()).toEqual(["first.txt", "other.txt"]);
    expect(files("hsa-9-saved-77")).toEqual(["first.txt", "loose.txt", "mine.txt"]);
  });

  it("leaves out private files, workflow files and large files, and saves the rest", () => {
    write("notes/copy.md", "An invented private plan.\n");
    write("reference/plan.md", "An invented private plan, changed.\n");
    write("data.dump", "x");
    write(".env.local", "x");
    write("big.txt", "x".repeat(600_000));
    write(".github/workflows/ci.yml", "x");
    write("a name.txt", "fine");
    const { code, out } = save();
    expect(code).toBe(0);
    expect(files()).toEqual(["a name.txt", "first.txt"]);
    expect(out).toContain("notes/copy.md (a copy of a private file)");
  });

  it("saves the commits, and no loose file, when it cannot tell what is private", () => {
    commit("work.txt");
    write("loose.txt", "loose");
    expect(save({ REFERENCE_DIR: join(root, "missing") }).code).toBe(0);
    expect(files()).toEqual(["first.txt", "work.txt"]);
  });

  it("keeps the work in a bundle when GitHub takes no push, and does not print the login", () => {
    commit("work.txt");
    const address = `file://${root}/no-such-secret.git`;
    const { code, out } = save({ REMOTE: address });
    expect(code).toBe(1);
    expect(out).not.toContain(address);
    const bundle = readFileSync(join(root, "output"), "utf8").trim().replace("bundle=", "");
    expect(git(work, "bundle", "list-heads", bundle)).toContain(git(work, "rev-parse", "HEAD"));
  });
});
