# Security model

## Trust boundaries

1. **GitHub repository** is untrusted content, even when it is your repository.
   A file in a commit, issue, comment or commit message is never executed.
2. **The local machine and configured project directory** are trusted by you.
   The bridge only reads a small set of environment facts in v0.1.
3. **The browser UI** is bound to `127.0.0.1` only and protected with a random
   per-process CSRF token. It never receives the GitHub access token.

## Authentication and credential storage

- OAuth device flow uses a client ID you register yourself. No client secret
  and no token is hardcoded, committed or written to `config.json`.
- Tokens are stored through `keyring` (Windows Credential Manager, macOS
  Keychain, Secret Service on Linux). `config.json` is created with mode 0600.
- `LOCAL_BRIDGE_GITHUB_TOKEN` is accepted as an ephemeral override for CI and
  headless tests only. It is never persisted by the bridge.
- Audit and log entries are redacted before being written.

## Task authorization

A task is executed only if **all** of these hold:

1. it lives in `bridge/inbox/<task_id>.json` on the configured tasks branch;
2. its filename matches its `task_id` and the JSON passes strict schema
   validation (unknown top-level fields are rejected);
3. the GitHub login that last committed that path is in the local
   `authorized_logins` allowlist;
4. its `project_id`, operation, target environment, permissions, timeout and
   reporting destination match local policy;
5. the operation is in the local allowlist — v0.1 contains exactly one entry,
   `diagnostic.ping`.

Anything else is recorded as `rejected`. There is no code path from a task to a
shell, `eval`, dynamic import, subprocess with user-controlled arguments, or a
file write outside the configured reporting paths on GitHub.

## Execution limits

- The only implemented operation gathers Python/platform/git facts and echoes
  an optional short nonce for round-trip verification.
- It performs no writes and makes no network calls.
- The runner enforces `timeout_seconds` (1–300) around execution.
- Paths in reporting configuration are constrained to a fixed prefix with no
  `..`, absolute paths or backslashes.

## Audit trail

`audit.jsonl` in the bridge home directory records polling, authorization
decisions, status transitions, execution outcomes and reporting failures with
UTC timestamps. The log is append-only and redacted.

## Known limitations (do not overclaim)

- A GitHub login allowlist is not a substitute for branch protection: enable
  branch protection and require signed commits for the tasks branch.
- The keyring backend must work on the target machine; if no backend is
  available, setup fails closed instead of falling back to plaintext.
- Concurrent bridge instances can both see the same task. The v0.1 runner
  checks for an existing result before running; it is not a distributed lock.
- Interactive approval for non-diagnostic operations is not implemented.
