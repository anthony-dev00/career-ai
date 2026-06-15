# Resolve PR Review Threads — ThorneAI Workflow

## Overview

Resolve unresolved review threads on a pull request. Fetch all open conversations (from CodeRabbit, Copilot, or human reviewers), present a summary table, then walk through each thread interactively — applying fixes with atomic commits and resolving threads via the GitHub GraphQL API.

## Prerequisites

Before starting, verify the environment:

1. **`gh` CLI authentication**: Run `gh auth status`. If not authenticated, stop and instruct the user to run `gh auth login`.
2. **Clean working tree**: Run `git status`. If there are uncommitted changes, stop and ask the user whether to commit or stash them before proceeding.
3. **Open PR exists**: The current branch must have an open PR, or the user must provide a PR number. Validate in Step 1.
4. **Write access**: The user must have write access to the repository (required to resolve threads). If a resolve mutation fails later, report the error and continue.

## Step 1: Determine PR Number

Identify the pull request using this priority:

1. **From arguments**: If the user provided a PR number via `$ARGUMENTS`, use it directly.
2. **From current branch**: Run `gh pr view --json number -q .number`. If the current branch has an open PR, use that number.
3. **Ask the user**: If neither source yields a PR number, ask for it.

Validate the PR is open:

```bash
gh pr view <PR_NUMBER> --json state -q .state
```

If the state is not `OPEN`, stop and inform the user.

## Step 2: Extract Repository Owner and Name

```bash
gh repo view --json owner,name -q '.owner.login + " " + .name'
```

Parse the output into `$OWNER` and `$REPO` variables.

## Step 3: Fetch Unresolved Review Threads

Use `gh api graphql` to fetch all review threads on the PR:

```bash
gh api graphql -f query='
  query($owner: String!, $repo: String!, $pr: Int!, $cursor: String) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $pr) {
        reviewThreads(first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            isResolved
            isOutdated
            path
            line
            originalStartLine
            diffSide
            comments(first: 100) {
              nodes {
                id
                body
                author { login }
                createdAt
              }
            }
          }
        }
      }
    }
  }
' -f owner="$OWNER" -f repo="$REPO" -F pr="$PR_NUMBER"
```

**Pagination**: If `pageInfo.hasNextPage` is `true`, fetch subsequent pages using `-f cursor="$END_CURSOR"`. Accumulate all nodes across pages. Apply the same pagination pattern for `comments` within each thread if `comments.pageInfo.hasNextPage` is `true`.

**Filter**: Keep only threads where `isResolved` is `false`.

**Issue-level comments**: Also count general PR comments (e.g., CodeRabbit summaries) for awareness — these are not review threads and cannot be resolved:

```bash
gh api repos/$OWNER/$REPO/issues/$PR_NUMBER/comments --jq 'length'
```

## Step 4: Categorize and Assess Each Thread

For each unresolved thread:

1. **Read the code**: Read the file at the thread's `path`, focusing on ~30 lines around `line` (or `originalStartLine` if available, falling back to `line`).

2. **Classify the source**:
   - `coderabbitai` → CodeRabbit
   - `copilot` → Copilot
   - Any other login → Human (show the username)

3. **Classify the category**: Based on the comment content, assign one of:
   - `suggestion` — contains a concrete code change (especially ` ```suggestion ` blocks)
   - `bug` — identifies a defect or incorrect behavior
   - `style` — formatting, naming, or code style feedback
   - `question` — asks for clarification, not actionable as a code change
   - `nitpick` — minor preference, not a correctness issue
   - `security` — identifies a security concern
   - `performance` — identifies a performance concern
   - `removal` — suggests deleting or reverting code

4. **Assess applicability** against the actual code:
   - **applicable** — the suggestion is specific enough to act on and is valid
   - **not-applicable** — the code already addresses this, the suggestion is incorrect, or it contradicts project conventions
   - **needs-discussion** — the comment is vague, ambiguous, or lacks enough detail to determine a fix without guessing
   - **reply-only** — the comment is a question or discussion point that needs a response, not a code change

   **Do NOT guess fixes for vague comments.** If a comment says something like "this doesn't look right", "consider error handling", or "this could be cleaner" without specifying *what* to change, mark it as **needs-discussion**. The user must provide direction before any code change is made.

5. **Parse suggestion blocks**: If the comment contains a GitHub ` ```suggestion ` block, extract the replacement text. This is the literal code that would replace the lines referenced by the thread.

6. **Check conventions**: Cross-reference suggestions with [CONTRIBUTING.md](../../CONTRIBUTING.md). If a suggestion contradicts project conventions (e.g., recommends raw hex colors when the design system mandates semantic tokens), flag it as **not-applicable** with a reason.

7. **Flag outdated threads**: If `isOutdated` is `true`, mark the thread as `[OUTDATED]` — the code at the referenced lines has changed since the comment was posted.

8. **Detect multi-file impact**: If applying a suggestion would require changes in other files (e.g., renaming an exported type, changing a function signature), note the affected files. These will be included in the same atomic commit during Step 6.

9. **Detect conflicting suggestions**: If two or more threads suggest different fixes for the same lines of code, flag them as `[CONFLICT]`. These must be presented together so the user can choose which to apply.

## Step 5: Present Summary

Display a compact list summarizing all unresolved threads. Use this format so it remains readable in narrow panels (e.g., Claude Code in a side panel):

```
1. src/lib/cv/score.ts:42 — CodeRabbit
   bug: Null check missing for pathway → applicable

2. src/app/api/cv/route.ts:18 — alex
   style: Use early return pattern → applicable

3. src/components/Card.tsx:91 [OUTDATED] — Copilot
   suggestion: Simplify ternary → not-applicable

4. src/lib/cv/score.ts:50 — sam
   question: "Why not use a Map here?" → reply-only

5. src/app/api/cv/route.ts:18 [CONFLICT] — CodeRabbit
   style: Use guard clause instead → applicable
```

If there are **zero** unresolved threads, report that and stop.

If there are issue-level comments, note: _"N issue-level comment(s) exist (e.g., CodeRabbit summaries) but cannot be resolved as review threads."_

## Step 6: Interactive Resolution Loop

Process each thread **one at a time**, in table order:

### 6a. Present the Thread

For each thread, display:

1. **Header**: Thread number, file path, line, author, category, and flags (`[OUTDATED]`, `[CONFLICT]`) if applicable.
2. **Full conversation**: All comments in chronological order (not just the first comment — show replies too). Highlight the most recent comment as "latest".
3. **Current code**: The code at the relevant lines in the file as it exists now.
4. **Suggestion diff** (if applicable): If the comment contains a ` ```suggestion ` block, show the exact before/after diff.
5. **Multi-file impact** (if applicable): List other files that would need changes if this suggestion is applied.
6. **Recommendation**: Your assessment with a brief reason. Match the recommendation to the assessment:
   - **applicable** → recommend APPLY
   - **not-applicable** → recommend SKIP, explain why
   - **needs-discussion** → recommend DISCUSS, explain what is unclear or vague
   - **reply-only** → recommend REPLY

For `[OUTDATED]` threads, note that the code has changed since the comment. If the concern appears already addressed, recommend resolving without a code change.

For `[CONFLICT]` threads, present all conflicting threads together and ask the user to choose which one to apply. The others should be skipped or resolved without a code change.

### 6b. Ask the User

Present the available actions to the user. Show the recommended action first.

- **For actionable threads**: **Apply** (recommended if applicable), **Skip**, **Discuss**.
- **For reply-only threads**: **Reply**, **Skip**, **Discuss**.
- **For outdated threads where concern is already addressed**: **Resolve without code change** (recommended), **Apply** (if concern persists), **Skip**.
- **For conflicting threads**: List each conflicting suggestion by number, plus **Skip all**.

**Claude Code**: Use structured prompts (`AskUserQuestion`) so the user can click an option instead of typing free-form text. **Copilot Chat / Codex**: Present the options in a text prompt (e.g., "What would you like to do? [apply / skip / discuss]").

Do **NOT** proceed without the user's explicit choice.

### 6c. Handle the Response

**If APPLY:**

1. **Make the code change**:
   - For ` ```suggestion ` blocks: apply the replacement text literally to the referenced lines.
   - For prose suggestions with a clear, specific fix: implement the recommended change.
   - For vague prose suggestions: do NOT guess. Ask the user what specifically to change before writing any code. If the user cannot clarify, treat as SKIP.
2. **Stage only the affected file(s)**: `git add <file>`. If the change impacts multiple files (see Step 4.8), stage all affected files.
3. **Commit** following [CONTRIBUTING.md](../../CONTRIBUTING.md) conventions:
   - Use the conventional prefix matching the change type (`fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `feat:`)
   - Imperative mood, under 72 characters
   - One concern per commit
   - Example: `fix: add null guard for pathway score (review feedback)`
4. **Record the thread ID** for resolution in Step 7.

**If REPLY:**

1. Ask the user what they want to reply with.
2. Post the reply as a comment on the thread using the GitHub API:
   ```bash
   gh api repos/$OWNER/$REPO/pulls/$PR_NUMBER/comments/$COMMENT_ID/replies \
     --method POST -f body="$REPLY_TEXT"
   ```
   Where `$COMMENT_ID` is the ID of the last comment in the thread.
3. After replying, ask the user: **"Resolve this thread, or leave it open? [resolve / leave]"**
4. If resolve, record the thread ID for resolution in Step 7.

**If SKIP:**

Move to the next thread. Do not resolve it.

**If DISCUSS:**

Allow the user to ask questions, provide context, or request modifications to the suggested change. Re-assess and re-prompt with the appropriate actions.

**If APPLY without code change** (for outdated threads where the concern is already addressed):

1. Skip the code change and commit.
2. Still record the thread ID for resolution in Step 7.

### 6d. Repeat

Continue until all threads have been addressed.

## Step 7: Push and Resolve

After all threads have been processed:

### 7a. Push

If any commits were made, push the branch:

```bash
git push
```

### 7b. Resolve Threads

For each thread the user chose to APPLY (including resolve-without-fix for outdated threads), resolve it via GraphQL:

```bash
gh api graphql -f query='
  mutation($threadId: ID!) {
    resolveReviewThread(input: { threadId: $threadId }) {
      thread { id isResolved }
    }
  }
' -f threadId="$THREAD_ID"
```

If a mutation fails (e.g., permission error), report the error for that thread and continue resolving the remaining threads.

## Step 8: Final Summary

Display a compact results list:

```
1. src/lib/cv/score.ts:42 — CodeRabbit
   Resolved (a1b2c3d)

2. src/app/api/cv/route.ts:18 — alex
   Resolved (e4f5g6h)

3. src/components/Card.tsx:91 — Copilot
   Skipped

4. src/lib/cv/score.ts:50 — sam
   Replied (left open)

5. src/app/api/cv/route.ts:18 — CodeRabbit
   Resolved (no code change)
```

Report totals: **X resolved, Y replied, Z skipped, W total.**
