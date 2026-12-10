# Rules for agents

Read the code you are about to change, and its tests, before changing it. If a
requirement is unclear, ask; do not guess and do not invent heuristics.

## Codebase

- Code and git history are the only record. Do not add docs, notes, plan or
  TODO files, prose fields in data, or code comments. Reasons go in the commit
  message.
- The README covers installation, lasting features and commands only: no
  rates or other details that change.
- One implementation per behaviour. Extend the existing code; never add a
  parallel copy, a "v2", a fallback path or a mode-specific duplicate.
  - Scoring: `extension/content/scoring/` only. The article view, the editor
    and the audit share one scorer.
  - `extension/content/reward.js` is the reward panel, and
    `extension/content/content.js` is the shell and the Check tab.
- Leave the code smaller than you found it. When you replace something,
  delete what it replaced: no dead code, no commented-out code, no unused
  strings or exports.
- Fix causes, not symptoms. Don't swallow errors, add retries or timeouts, or
  special-case one article to make a problem disappear.
- No new dependencies without asking.
- Don't edit generated files by hand. Change the source and regenerate:
  - `extension/data/rewards_rules_normalized.json`: `npm run build:rewards`
  - `extension/data/glossary-*.json` and `ru_words-*.json`: from `data-src/`
    with `tools/split_large_data.py`, then `npm run check:data`
  - `extension/vendor/`: `npm run build:vendor`

## Rewards

- Never add or change a reward amount without the owner's explicit
  confirmation. Amounts come from the rules sheet, the translation check list
  or a confirmed decision in the code.
- A check-list value is fixed: it pays the same for the original and the
  localization.
- Never show the special lore author's id in the interface, and never add a
  manual switch for a case the code can decide by itself.

## Interface

- English and Russian only. Every string goes into both dictionaries in
  `extension/content/i18n.js` (popup and settings: `data-en` / `tr()`).
- Show only what the user acts on. No captions, rule versions, rate
  explanations or hints.
- Type: 14px text, 12px controls and secondary text, nothing smaller.

## Tests

- `npm test` must pass before every commit. It runs offline: serve pages and
  API answers from the test, never from the network.
- Every behaviour change comes with a test that asserts exact values.
- Never weaken, skip or delete a test to make it pass. If an expectation is
  wrong, say so.
- Golden snapshots change only when the output is meant to change, in the
  same commit as the change: `node tests/golden-corpus.mjs --capture --only
  <id>-<lang>`.

## Git and agents

The main session agent owns `main`. Coder agents work on their own branch in
their own worktree.

Main agent:

- Before delegating a task, prepare one branch and one worktree for it from
  the current `main`, and run `npm ci` there:
  `git worktree add ../hoyowiki-grammar-checker-worktrees/<branch> -b <branch> main`
  Give the coder agent that path.
- When the coder agent is done, review the diff, rebase the branch onto
  `main`, run `npm test` in the worktree, fast-forward `main`
  (`git merge --ff-only <branch>`) and push `main` to `origin`.
- Then remove the worktree and the branch:
  `git worktree remove <path>` and `git branch -d <branch>`. Remove a
  dropped task the same way, with `git branch -D`.
- At the start of every session, run `git worktree prune` and remove every
  worktree and branch whose work is merged or abandoned. Keep no more
  worktrees than tasks in progress.
- Push only `main`, never other branches.

Coder agents:

- Work only in the worktree you were given, on its branch. Never switch
  branches, touch `main`, merge, push or create worktrees.
- Make small commits that each pass the tests. The message says what changed
  and why.
- When done, report what changed and that `npm test` passes.

Everyone: never commit the rules or check-list `.xlsx` files (the repository
is public), secrets or scratch files.
