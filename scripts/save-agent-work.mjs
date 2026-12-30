// The safety net of a Claude agent ticket run: pushes the work that is not on GitHub yet, because
// the run's machine is deleted when the job ends. The workflow runs it last, also after an error, a
// time limit or a cancel (.github/workflows/claude-agent.yml).
//
// 1. It pushes the commits first, so nothing that fails later can lose them.
// 2. Then it commits the files that Claude had not committed, and pushes them. Not when a pull
//    request is ready (PR_FOUND): a stray file must not go into it. This repository is public, so
//    it leaves out private and large files (`refusal`).
// 3. When GitHub takes no push, it writes the commits to a git bundle, which the workflow keeps.
//
// It never overwrites commits on GitHub: then the work goes to `<branch>-saved-<run id>`. It uses an
// index of its own, so a git command that was cut short (a left index.lock) does not stop it.
//
// Needs: REMOTE, BRANCH, TICKET, START_SHA, RUN_ID, AGENT_TMP, REFERENCE_DIR; PR_FOUND may be empty.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";

const { REMOTE, BRANCH, TICKET, START_SHA, RUN_ID, AGENT_TMP, REFERENCE_DIR, PR_FOUND, GITHUB_OUTPUT } = process.env;
for (const [name, value] of Object.entries({ REMOTE, BRANCH, TICKET, START_SHA, RUN_ID, AGENT_TMP, REFERENCE_DIR })) {
  if (!value) {
    console.error(`save-agent-work: ${name} is not set`);
    process.exit(1);
  }
}

const RETRY_MS = Number(process.env.RETRY_MS ?? 5000);
/** The largest new file that the safety net commits. */
const MAX_BYTES = 500_000;
const PRIVATE_NAME = /(^|\/)(\.env[^/]*|[^/]*\.(dump|sql|pem|key))$/i;

/** Runs git with hooks off: a hook from the checkout must not run with the workflow's token. Prints no address, which holds the token. */
function git(args, env = {}) {
  const run = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "safe.directory=*", ...args], { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 28 });
  return { ok: run.status === 0, out: (run.stdout ?? "").trim(), err: (run.stderr ?? "").trim().replaceAll(REMOTE, "GitHub") };
}

function wait(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** The commit on GitHub's branch: null when there is no branch, undefined when GitHub does not answer. */
function onGitHub() {
  const found = git(["ls-remote", REMOTE, `refs/heads/${BRANCH}`]);
  return found.ok ? (found.out.split(/\s/)[0] || null) : undefined;
}

/** Pushes a commit: to the branch, else to a branch of its own. Three tries. The branch's name, or null. */
function push(commit) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    for (const branch of [BRANCH, `${BRANCH}-saved-${RUN_ID}`]) {
      const pushed = git(["push", REMOTE, `${commit}:refs/heads/${branch}`]);
      if (pushed.ok) return branch;
      console.log(`Push to ${branch} failed: ${pushed.err}`);
    }
    if (attempt < 3) wait(RETRY_MS);
  }
  return null;
}

/** Why a file stays out of the public repository, or null when it may go in. */
function refusal(path, blob, size, referenceBlobs) {
  if (path.startsWith("reference/") || path === "reference") return "the private planning repository";
  if (path.startsWith(".github/workflows/")) return "a workflow file, which this login cannot push";
  if (PRIVATE_NAME.test(path)) return "a private kind of file";
  if (size > MAX_BYTES) return "too large";
  if (referenceBlobs.has(blob)) return "a copy of a private file";
  return null;
}

/** Commits the files that Claude had not committed, on top of `head`. The new commit, or null when there is nothing to add. */
function commitLeftovers(head) {
  const reference = git(["-C", REFERENCE_DIR, "ls-tree", "-r", "HEAD"]);
  if (!reference.ok) {
    console.log("::warning::The private repository cannot be read, so uncommitted files are not saved: one could be a private copy.");
    return null;
  }
  const referenceBlobs = new Set(reference.out.split("\n").map((line) => line.split(/\s/)[2]));
  const index = join(AGENT_TMP, "save-index");
  mkdirSync(AGENT_TMP, { recursive: true });
  const own = git(["rev-parse", "--git-path", "index"]).out;
  if (existsSync(own)) copyFileSync(own, index);
  const env = { GIT_INDEX_FILE: index };
  const added = git(["add", "-A", "--", ".", ":(exclude)reference"], env);
  if (!added.ok) {
    console.log(`::warning::Uncommitted files are not saved: ${added.err}`);
    return null;
  }
  // Raw, one line per file: ":old-mode new-mode old-blob new-blob status\tpath".
  const changed = git(["-c", "core.quotePath=false", "diff-index", "--cached", "--raw", "--no-renames", "--no-abbrev", head], env).out;
  for (const line of changed.split("\n").filter(Boolean)) {
    const [facts, path] = line.split("\t");
    const [, mode, , blob, status] = facts.split(" ");
    if (status === "D" && !path.startsWith(".github/workflows/")) continue;
    const size = mode === "160000" || status === "D" ? 0 : Number(git(["cat-file", "-s", blob]).out);
    const why = mode === "160000" ? "another repository" : refusal(path, blob, size, referenceBlobs);
    if (!why) continue;
    console.log(`Not saved: ${path} (${why}).`);
    const back = git(["reset", "-q", head, "--", path], env);
    if (!back.ok) return null;
  }
  const tree = git(["write-tree"], env);
  if (!tree.ok || tree.out === git(["rev-parse", `${head}^{tree}`]).out) return null;
  const who = { GIT_AUTHOR_NAME: "Claude", GIT_AUTHOR_EMAIL: "noreply@anthropic.com", GIT_COMMITTER_NAME: "Claude", GIT_COMMITTER_EMAIL: "noreply@anthropic.com" };
  const commit = git(["commit-tree", tree.out, "-p", head, "-m", "Unfinished work, saved when the run ended", "-m", `Refs: ${TICKET}`], who);
  return commit.ok ? commit.out : null;
}

/** Sends a commit to GitHub, or writes it to a bundle. False when it is only in the bundle. */
function save(commit, what) {
  const branch = push(commit);
  if (branch) {
    console.log(`::warning::Saved ${what} on ${branch}. CI does not start for it by itself.`);
    return true;
  }
  const bundle = join(AGENT_TMP, "unsaved-work.bundle");
  git(["update-ref", "refs/heads/unsaved-work", commit]);
  const written = git(["bundle", "create", bundle, `${START_SHA}..refs/heads/unsaved-work`]);
  if (written.ok && GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `bundle=${bundle}\n`);
  console.log(`::error::GitHub took no push. ${written.ok ? `The work (${what}) is in this run's artifact "unsaved-work".` : `The bundle failed too: ${written.err}`}`);
  return false;
}

const head = git(["rev-parse", "HEAD"]).out;
let saved = true;
if (head !== START_SHA && head !== onGitHub()) saved = save(head, "commits");
else console.log("Every commit is on GitHub.");

if (git(["status", "--porcelain"]).out !== "") {
  if (PR_FOUND) {
    console.log(`::warning::Uncommitted files are not in the pull request:\n${git(["status", "--porcelain"]).out}`);
  } else {
    const leftovers = commitLeftovers(head);
    if (leftovers) saved = save(leftovers, "uncommitted files") && saved;
  }
}
process.exit(saved ? 0 : 1);
