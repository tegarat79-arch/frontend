# Architecture — Local Execution Bridge

## Status

Phase 1 (inspection) and Phase 2 (plan) complete. This document records the
decisions made before implementation so they can be reviewed and reversed.

## Scope

The bridge is **development infrastructure**, separate from the game runtime.
It does not ship with the game, does not build the game, and does not implement
Seluki. Seluki, Godot and Blender are future *local adapters* behind one
interface; none of them is required for the first milestone.

## Components

```
GitHub repository (control plane)
  bridge/inbox/<task_id>.json        task files on the tasks branch
  bridge-results branch              status and result files written by bridge

Local machine (execution plane)
  bridge/config.py                   non-secret settings (0600 config file)
  bridge/credentials.py              OS keyring; optional env token for CI
  bridge/github_client.py            GitHub REST API + OAuth device flow
  bridge/protocol.py                 strict JSON validation, statuses, results
  bridge/executor.py                 safe execution manager + adapter registry
  bridge/tasks.py                    poll -> accept -> run -> report
  bridge/audit.py                    append-only redacted JSONL audit log
  bridge/ui.py                       loopback-only setup/status dashboard
  bridge/cli.py                      diagnostics / poll / serve / version
```

## Assumptions (explicit, reversible)

1. GitHub is the only control plane. The bridge never opens inbound ports and
   never accepts instructions from a browser session, chat message, issue body,
   commit message or comment.
2. Tasks are JSON files committed to `bridge/inbox/` by an explicitly
   authorized GitHub login. A local allowlist of logins is required.
3. Status files go to `bridge/status/<task_id>.json` and final results to
   `bridge/results/<task_id>.json` on a **separate** results branch so polling
   and reporting cannot create a feedback loop.
4. Authentication uses GitHub OAuth **device flow** with a user-supplied OAuth
   App client ID (a client ID is not a secret). The access token is stored in
   the operating system keyring, never in the config file or in Git.
5. The access token needs `repo` scope for a private repository (or
   `public_repo` for a public one) in order to read tasks and write results.
6. Only `diagnostic.ping` is unattended-authorized in v0.1. Every other
   operation is rejected. Future adapters must be added explicitly.
7. The configured project directory is a *boundary*, not a sandbox: the v0.1
   diagnostic only reads environment information and never writes files.
8. Python 3.10+ is the development baseline. Core modules use the standard
   library; `keyring` is the only runtime dependency.
9. Windows/macOS executables are produced by GitHub Actions; a Linux binary is
   built and smoke-tested locally where PyInstaller is available.

## Round trip

```
authorized user commits bridge/inbox/t1.json on tasks branch
        |
        v  (poll, GitHub REST API)
bridge validates schema + author allowlist
        |
        v
status: accepted -> running (written to results branch)
        |
        v
safe local diagnostic (no shell, no repo code execution)
        |
        v
status: completed/failed + logs/checks (written to results branch)
```

## Non-goals for v0.1

Seluki runtime/API, model download, Godot execution, Blender background jobs,
screenshots, artifact uploads, interactive approval UI, multiple concurrent
workers, real-time webhooks, automatic updates.
