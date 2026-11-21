# Local Execution Bridge (v0.1.0)

A small, standalone local application that lets an AI agent working through
GitHub ask **your computer** to run one safe diagnostic and write the result
back to GitHub. It is development infrastructure, not part of the game.

**Milestone implemented here:** GitHub → local bridge → safe local diagnostic → GitHub.

It does **not** run Seluki, Godot, Blender, repository code, shell commands or
anything supplied in an issue, comment or commit message. Those adapters are
future work. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/SECURITY.md](docs/SECURITY.md) for decisions and limits.

---

## 1. Install from source (Python 3.10+)

```bash
git clone https://github.com/<owner>/<repo>.git
cd <repo>
python3 -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install -e .
```

Verify the installation without any GitHub credentials:

```bash
local-bridge version
local-bridge diagnostics --no-github
```

`LOCAL_BRIDGE_HOME` overrides the config directory (default:
`~/.local-execution-bridge`). `config.json` is written with mode `0600`.

## 2. Download a standalone executable

Executables are published as GitHub Release assets, not committed to Git.

1. After these changes are merged, push a tag such as `v0.1.0`.
2. `.github/workflows/build-release.yml` runs the tests, builds one-file
   binaries for **Windows**, **Linux** and **macOS** with PyInstaller, uploads
   them as artifacts, and creates a **draft** GitHub Release.
3. Publish the draft release. Download the binary for your OS from
   **Releases**, rename it if desired, and run it from a terminal:
   `local-execution-bridge.exe version` (Windows) or
   `./local-execution-bridge version` (Linux/macOS).

You can build locally instead:

| OS | Command | Output |
| --- | --- | --- |
| Linux | `bash packaging/build_linux.sh` | `dist/linux/local-execution-bridge` |
| Windows | `powershell -File packaging/build_windows.ps1` | `dist/windows/local-execution-bridge.exe` |
| macOS | `bash packaging/build_macos.sh` | `dist/macos/local-execution-bridge` |

All three use [packaging/bridge.spec](packaging/bridge.spec). A host OS matching
the target OS is required; PyInstaller does not reliably cross-compile.

> **Status of binaries in this checkout:** the Linux build script and spec were
> validated by PyInstaller up to dependency analysis, but no executable was
> produced here because this sandbox's Python has no shared `libpython` library.
> Windows and macOS binaries were not built here. Do not treat any binary as
> tested until the workflow above has completed and you have run `version` and
> `diagnostics --no-github` on your machine.

## 3. First-time connection

1. Create a **GitHub OAuth App** under your GitHub account → Settings →
   Developer settings → OAuth Apps → New OAuth App. Use
   `http://127.0.0.1/` as the homepage/callback URL. Copy the **client ID**
   (no client secret is used or stored).
2. Start the dashboard:

   ```bash
   local-bridge serve
   ```

   It opens `http://127.0.0.1:8765/` on your own machine only.
3. In the dashboard:
   - enter your project directory, client ID, repository owner/name, project
     ID (`local-game` by default) and comma-separated authorized GitHub logins;
   - click **Save settings**;
   - click **Start device authorization**, open the shown GitHub URL, enter the
     shown code, then click **I entered the code — finish**;
   - optionally click **Load my repositories** to fill the repository name;
   - click **Verify connection** and **Run local diagnostic**.

The token is written to the operating system keyring (Windows Credential
Manager, macOS Keychain or Linux Secret Service), never into a file or the
browser. If no keyring backend is available, setup fails closed. For headless
use you may pass `LOCAL_BRIDGE_GITHUB_TOKEN` in the environment; it is never
persisted.

Useful scopes: `repo` for a private repository, `public_repo` for a public one.

## 4. Round-trip test task

1. Copy `examples/task_diagnostic.json` to
   `bridge/inbox/<your-task-id>.json` on the configured tasks branch. The
   filename must equal `task_id`. Commit it from an allowlisted GitHub login.
2. On your computer run `local-bridge poll --once` (or press **Poll GitHub for
   one task** in the dashboard). Add `--loop` to keep polling.
3. The bridge writes:
   - `bridge/status/<task-id>.json` — `accepted`, then `running`;
   - `bridge/results/<task-id>.json` — final `completed`/`failed`/`rejected`
     result with checks, logs and the echoed `nonce`.

The results live on the separate `bridge-results` branch so that reporting
cannot create a new task. The task must follow the strict protocol in
[bridge/protocol.py](bridge/protocol.py); unknown fields, extra permissions,
unallowlisted operations, unsafe paths and unauthorized commit authors are
rejected without execution.

## 5. CLI reference

| Command | Purpose |
| --- | --- |
| `local-bridge version` | print version |
| `local-bridge diagnostics [--json] [--no-github]` | verify config, credentials, GitHub access and local environment |
| `local-bridge poll --once` | process all pending inbox tasks once |
| `local-bridge poll --loop [--interval 30]` | continuous polling |
| `local-bridge serve [--port 8765] [--no-browser]` | open the loopback setup/status dashboard |
| `python -m bridge ...` | equivalent when not installed with pip |

## 6. What is verified, and what is not

| Item | Status |
| --- | --- |
| 22 offline unit/integration tests (`python -m unittest discover -s tests -t .`) | Passed on Python 3.11 in this checkout |
| Strict schema validation, authorization rejection, idempotence | Tested with a simulated GitHub API |
| GitHub → diagnostic → GitHub status/result round trip | Tested with a simulated GitHub API |
| Device-flow pending/success handling | Tested with a simulated GitHub API |
| Source CLI `version` and `diagnostics --no-github` | Run successfully here |
| Loopback dashboard HTML, status API, CSRF enforcement, config save | Exercised with HTTP requests here |
| Real GitHub device authorization, real token, real API round trip | **Not performed** — requires your OAuth App and your computer |
| Windows/Linux/macOS executable builds and release download | **Not performed here** — reproducible workflow provided above |
| Seluki / Godot / Blender adapters | **Not implemented** (intentionally out of scope) |

## 7. Security in one paragraph

The repository is treated as untrusted input. Only JSON files in
`bridge/inbox/` on a configured branch, committed by an allowlisted GitHub
login, are considered. There is no shell, no arbitrary subprocess, no `eval`,
no repository-code execution, no write access to local project files, and only
`diagnostic.ping` is enabled. Timeouts, path constraints, a redacted JSONL
audit log and a loopback-only CSRF-protected UI are included. Read
[docs/SECURITY.md](docs/SECURITY.md) before enabling any additional operation.

## 8. Tests

```bash
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -t . -v
```
