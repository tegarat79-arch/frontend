"""Loopback-only setup dashboard.

No credentials are ever sent to the browser: the device-flow token stays in
the OS keyring and every mutating request requires a per-process CSRF token.
"""

from __future__ import annotations

import json
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from . import __version__
from .audit import append_audit, read_audit
from .cli import run_diagnostics
from .config import Config, load_config, save_config
from .credentials import CredentialError, KeyringSecretStore, get_available_token, save_token
from .github_client import GitHubClient, GitHubError, poll_device_token, start_device_flow
from .tasks import TaskRunner

PAGE_TEMPLATE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="csrf-token" content="__CSRF__">
<title>Local Execution Bridge</title>
<style>
body{font:15px system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#1c2430;background:#fafbfc}
h1{font-size:1.6rem} h2{font-size:1.1rem;margin-top:2rem;border-bottom:1px solid #dde2e8;padding-bottom:.4rem}
label{display:block;margin:.6rem 0 .2rem;font-weight:600}
input{width:100%;box-sizing:border-box;padding:.5rem;border:1px solid #aab4bf;border-radius:4px}
button{margin:.6rem .4rem 0 0;padding:.5rem .9rem;border:1px solid #2b5d9f;border-radius:4px;background:#2b5d9f;color:#fff;cursor:pointer}
button.secondary{background:#fff;color:#2b5d9f}
pre{background:#fff;border:1px solid #dde2e8;border-radius:4px;padding:.8rem;overflow:auto;min-height:2.5rem}
.hint{color:#596675;font-size:.9rem}
.ok{color:#176b35;font-weight:600} .bad{color:#a32020;font-weight:600}
</style>
</head>
<body>
<h1>Local Execution Bridge <span class="hint">v__VERSION__</span></h1>
<p class="hint">Runs only on this computer (127.0.0.1). The GitHub token never leaves the OS keyring.</p>

<h2>1. Local settings</h2>
<form id="cfg">
<label>Project directory (full path)</label><input id="project_dir" name="project_dir" autocomplete="off">
<label>GitHub OAuth App client ID</label><input id="client_id" name="client_id" autocomplete="off">
<div class="hint">Register an OAuth App at GitHub → Settings → Developer settings. No client secret is needed.</div>
<label>Repository owner</label><input id="owner" name="owner" autocomplete="off">
<label>Repository name</label><input id="repo" name="repo" list="repos" autocomplete="off"><datalist id="repos"></datalist>
<label>Project identifier used in tasks</label><input id="project_id" name="project_id" autocomplete="off">
<label>Authorized GitHub logins (comma separated)</label><input id="authorized_logins" name="authorized_logins" autocomplete="off">
<label>Tasks branch (blank = repository default)</label><input id="tasks_branch" name="tasks_branch" autocomplete="off">
<label>Results branch</label><input id="results_branch" name="results_branch" autocomplete="off">
<button type="submit">Save settings</button>
</form>
<button class="secondary" id="load-repos">Load my repositories</button>

<h2>2. Connect GitHub</h2>
<button id="auth-start">Start device authorization</button>
<button class="secondary" id="auth-poll">I entered the code — finish</button>
<p class="hint" id="device-info">Not authorized yet.</p>
<button class="secondary" id="verify">Verify connection</button>

<h2>3. Test the bridge</h2>
<button id="diag">Run local diagnostic</button>
<button id="poll">Poll GitHub for one task</button>
<pre id="output">Ready.</pre>

<h2>Status</h2>
<pre id="status">Loading…</pre>
<h2>Audit log (newest last)</h2>
<pre id="logs">Loading…</pre>

<script>
const TOKEN = document.querySelector('meta[name="csrf-token"]').content;
const out = document.getElementById('output');
async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': TOKEN},
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
  return data;
}
function show(data) { out.textContent = JSON.stringify(data, null, 2); }
function fail(err) { out.textContent = 'Error: ' + err.message; }
async function refresh() {
  try {
    const [status, logs] = await Promise.all([api('/api/status'), api('/api/logs')]);
    const cfg = status.config || {};
    for (const key of ['project_dir','client_id','owner','repo','project_id','tasks_branch','results_branch']) {
      const el = document.getElementById(key);
      if (el && cfg[key] !== undefined && document.activeElement !== el) el.value = cfg[key];
    }
    document.getElementById('authorized_logins').value = (cfg.authorized_logins || []).join(', ');
    document.getElementById('status').textContent = JSON.stringify(status, null, 2);
    document.getElementById('logs').textContent = logs.map(e => JSON.stringify(e)).join('\\n');
  } catch (e) { fail(e); }
}
document.getElementById('cfg').addEventListener('submit', async e => {
  e.preventDefault();
  const form = new FormData(e.target);
  const body = Object.fromEntries(form.entries());
  body.authorized_logins = body.authorized_logins.split(',').map(s => s.trim()).filter(Boolean);
  body.poll_seconds = 30;
  try { show(await api('/api/config', body)); } catch (err) { fail(err); }
  refresh();
});
document.getElementById('load-repos').onclick = async () => {
  try {
    const data = await api('/api/repos', {});
    const list = document.getElementById('repos');
    list.innerHTML = '';
    for (const r of data.repositories) {
      const opt = document.createElement('option');
      opt.value = r.full_name.split('/')[1];
      opt.label = r.full_name;
      list.appendChild(opt);
    }
    show(data);
  } catch (err) { fail(err); }
};
document.getElementById('auth-start').onclick = async () => {
  try {
    const data = await api('/api/authorize/start', {});
    document.getElementById('device-info').textContent =
      'Open ' + data.verification_uri + ' and enter code ' + data.user_code;
    show(data);
  } catch (err) { fail(err); }
};
document.getElementById('auth-poll').onclick = async () => {
  try { show(await api('/api/authorize/poll', {})); } catch (err) { fail(err); }
  refresh();
};
document.getElementById('verify').onclick = async () => {
  try { show(await api('/api/verify', {})); } catch (err) { fail(err); }
  refresh();
};
document.getElementById('diag').onclick = async () => {
  try { show(await api('/api/diagnostic', {})); } catch (err) { fail(err); }
};
document.getElementById('poll').onclick = async () => {
  try { show(await api('/api/poll', {})); } catch (err) { fail(err); }
  refresh();
};
refresh();
setInterval(refresh, 15000);
</script>
</body>
</html>"""


class DashboardState:
    def __init__(self, config: Config) -> None:
        self.config = config
        self.csrf = secrets.token_urlsafe(32)
        self.pending_device: dict = {}
        self.last_verification: dict = {}
        self.last_diagnostic: dict = {}


def make_handler(state: DashboardState):
    class Handler(BaseHTTPRequestHandler):
        server_version = "LocalExecutionBridge/" + __version__

        def log_message(self, fmt: str, *args: object) -> None:
            return

        def _send(self, status: int, body: str, content_type: str) -> None:
            data = body.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", content_type + "; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def _json(self, payload: object, status: int = 200) -> None:
            self._send(status, json.dumps(payload, indent=2), "application/json")

        def _error(self, message: str, status: int = 400) -> None:
            self._json({"error": message}, status)

        def _read_json(self) -> dict:
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length > 100_000:
                raise ValueError("request too large")
            raw = self.rfile.read(length) if length else b"{}"
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("expected a JSON object")
            return data

        def _check_csrf(self) -> bool:
            supplied = self.headers.get("X-CSRF-Token", "")
            if supplied != state.csrf:
                self._error("invalid CSRF token", 403)
                return False
            return True

        def _client(self) -> GitHubClient:
            token = get_available_token(state.config.client_id)
            if not token:
                raise CredentialError("authorize the bridge first")
            return GitHubClient(token, api_url=state.config.github_api_url)

        def do_GET(self) -> None:  # noqa: N802
            path = urlparse(self.path).path
            if path == "/":
                page = PAGE_TEMPLATE.replace("__CSRF__", state.csrf).replace(
                    "__VERSION__", __version__
                )
                self._send(200, page, "text/html")
                return
            if path == "/api/status":
                token = get_available_token(state.config.client_id)
                self._json(
                    {
                        "bridge_version": __version__,
                        "config": state.config.to_dict(),
                        "token_present": bool(token),
                        "last_verification": state.last_verification,
                        "last_diagnostic": state.last_diagnostic,
                    }
                )
                return
            if path == "/api/logs":
                self._json({"entries": read_audit(200)})
                return
            self._error("not found", 404)

        def do_POST(self) -> None:  # noqa: N802
            path = urlparse(self.path).path
            if path not in {
                "/api/config", "/api/authorize/start", "/api/authorize/poll",
                "/api/repos", "/api/verify", "/api/diagnostic", "/api/poll",
            }:
                self._error("not found", 404)
                return
            if not self._check_csrf():
                return
            try:
                body = self._read_json()
                self._handle_post(path, body)
            except (ValueError, CredentialError, GitHubError) as exc:
                self._error(str(exc))
            except Exception as exc:  # noqa: BLE001 - keep the loopback UI alive
                append_audit("ui_error", path=path, error=f"{type(exc).__name__}")
                self._error(f"unexpected error: {type(exc).__name__}", 500)

        def _handle_post(self, path: str, body: dict) -> None:
            if path == "/api/config":
                known = set(state.config.to_dict())
                updates = {k: v for k, v in body.items() if k in known}
                candidate = Config(**{**state.config.to_dict(), **updates})
                problems = candidate.validate(require_full=False)
                if problems:
                    raise ValueError("; ".join(problems))
                save_config(candidate)
                state.config = candidate
                append_audit("config_saved", owner=candidate.owner, repo=candidate.repo)
                self._json({"saved": True, "config": candidate.to_dict()})
                return

            if path == "/api/authorize/start":
                if not state.config.client_id:
                    raise ValueError("save a GitHub OAuth App client ID first")
                flow = start_device_flow(state.config.client_id)
                state.pending_device = flow
                append_audit("device_flow_started")
                self._json(
                    {
                        "verification_uri": flow["verification_uri"],
                        "user_code": flow["user_code"],
                        "expires_in": flow["expires_in"],
                        "interval": flow.get("interval", 5),
                    }
                )
                return

            if path == "/api/authorize/poll":
                if not state.pending_device:
                    raise ValueError("start device authorization first")
                response = poll_device_token(
                    state.config.client_id, state.pending_device["device_code"]
                )
                error = response.get("error")
                if error == "authorization_pending":
                    self._json({"authorized": False, "state": "waiting_for_user"})
                    return
                if error == "slow_down":
                    self._json({"authorized": False, "state": "slow_down"})
                    return
                if error in {"expired_token", "access_denied"}:
                    state.pending_device = {}
                    raise ValueError(f"device authorization {error}")
                token = response.get("access_token")
                if not token:
                    raise ValueError("unexpected device authorization response")
                save_token(KeyringSecretStore(), state.config.client_id, token)
                state.pending_device = {}
                append_audit("device_flow_completed")
                self._json({"authorized": True, "state": "stored_in_os_keyring"})
                return

            client = self._client()
            if path == "/api/repos":
                repos = [
                    {
                        "full_name": r.get("full_name", ""),
                        "default_branch": r.get("default_branch", ""),
                    }
                    for r in client.list_repositories()
                ]
                self._json({"repositories": repos})
                return
            if path == "/api/verify":
                login = client.current_user()
                repo = client.get_repository(state.config.owner, state.config.repo)
                state.last_verification = {
                    "login": login,
                    "repository": repo.get("full_name", ""),
                    "default_branch": repo.get("default_branch", ""),
                }
                append_audit("connection_verified", login=login)
                self._json(state.last_verification)
                return
            if path == "/api/diagnostic":
                state.last_diagnostic = run_diagnostics(state.config, check_github=True)
                self._json(state.last_diagnostic)
                return
            if path == "/api/poll":
                summaries = TaskRunner(state.config, client).poll_once()
                self._json({"tasks": summaries})
                return

    return Handler


def serve_dashboard(port: int = 8765, open_browser: bool = True) -> None:
    if not 1024 <= port <= 65535:
        raise ValueError("port must be between 1024 and 65535")
    state = DashboardState(load_config())
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(state))
    url = f"http://127.0.0.1:{port}/"
    append_audit("ui_started", port=port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"Local Execution Bridge dashboard: {url}")
    print("Press Ctrl+C to stop.")
    if open_browser:
        try:
            webbrowser.open(url)
        except Exception:  # noqa: BLE001 - browser is optional
            pass
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        server.shutdown()
        server.server_close()
