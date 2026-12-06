# Agent Execution & Git Workflow Rules

This document outlines  instructions for AI agents working in this repository.

## 1. Git & Commit Guidelines 

### Atomic Commits Policy
- **DO NOT** make all code changes in a single massive dump.
- Divide every task into small, logical, self-contained sub-tasks.
- After completing each logical sub-task  **execute a local `git commit` immediately**.
- Never commit broken or non-compiling code. Every single commit in the branch history must build cleanly.

### Conventional Commits Format
Use the Conventional Commits specification for all commit messages:
`type: short imperative description`


Rules for message body:
- Use present tense, imperative mood ("add", not "added" or "adds").
- Do not capitalize the first letter of the short description.
- Do not put a period (.) at the end.

### Safety Limits & Remote Operations
- **DO NOT** execute `git push` automatically unless explicitly instructed by the user. Keep all commits in the local branch.
- **DO NOT** perform destructive actions (`git rebase`, `git reset --hard`, `git push --force`).
- **DO NOT** commit untracked files like `.env`, binaries, or generated artifacts.

---

## 2. Setup Documentation & Local Database

- Keep the root `README.md` setup instructions clear, concise, and easy to follow on both Linux and macOS.
- Cover all steps needed to set up and run the project except database setup. Keep the common workflow simple; include OS-specific steps only where necessary and avoid duplicate instructions or unnecessary clutter.
- Treat `db/` as local to the specific machine. Do not include its setup in the shared README or commit machine-specific database contents/configuration as shared project infrastructure.

---

## 3. Frontend Architecture

- Build the frontend with plain HTML, CSS, and JavaScript. Reuse the project's existing styles, JavaScript modules, and page patterns.
- Use the existing Axios client for HTTP requests and LibSodium for cryptographic operations. Reuse the project's existing request and cryptography helpers.
- Do not introduce UI frameworks, component libraries, frontend build tooling, or new dependencies without explicit approval. Keep React, Next.js, Vue, and shadcn/ui out of frontend changes.

## 4. Codex Plugins and Skills

- Use UI Consistency to find and follow existing page patterns and to review UI changes.
- Use Context7 to check the APIs of dependencies already in the project, including Axios and LibSodium, against the versions the project uses.
- Use Browser to verify rendered frontend changes and affected user flows in a local preview when available.
- Use Build Web Apps' Frontend App Builder for new UI or requested redesigns and Frontend Testing Debugging for browser testing and diagnosis. Apply both within the frontend architecture above. Skip the React, shadcn, Stripe, and Supabase skills for this repository.
- Use Website Builder by TryHand for design ideas or draft copy when relevant. Adapt its output to the existing frontend. Do not use it to publish or move the site to a hosted builder without explicit approval.
- Project settings live in `.codex/config.toml`. Remotely installed plugins depend on account or workspace availability. Follow these repository rules whenever those plugins are available.
