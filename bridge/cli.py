"""Command-line entry points: version, diagnostics, poll, serve."""

from __future__ import annotations

import argparse
import json
import sys
import time

from . import __version__
from .audit import append_audit
from .config import Config, bridge_home, load_config
from .credentials import CredentialError, get_available_token
from .diagnostics import collect_local_facts
from .github_client import GitHubClient, GitHubError
from .tasks import TaskRunner


def client_from_config(config: Config, token: str) -> GitHubClient:
    return GitHubClient(token, api_url=config.github_api_url)


def resolve_token(config: Config) -> tuple[str, str]:
    token = get_available_token(config.client_id)
    if token:
        return token, "os-keyring-or-environment"
    raise CredentialError(
        "no GitHub token found. Run the setup UI (`bridge serve`) or set "
        "LOCAL_BRIDGE_GITHUB_TOKEN for headless use."
    )


def run_diagnostics(config: Config, check_github: bool = True) -> dict:
    report: dict = {
        "bridge_version": __version__,
        "config_path": str(bridge_home() / "config.json"),
        "ok": False,
        "checks": [],
    }

    def add(name: str, ok: bool, detail: str, required: bool = True) -> None:
        report["checks"].append(
            {"name": name, "ok": bool(ok), "detail": detail, "required": required}
        )

    problems = config.validate(require_full=False)
    add("configuration", not problems, "; ".join(problems) if problems else "valid")
    token = ""
    try:
        token, source = resolve_token(config)
        add("credentials", True, f"token available via {source}")
    except CredentialError as exc:
        add("credentials", False, str(exc))

    if check_github and token:
        try:
            client = client_from_config(config, token)
            login = client.current_user()
            repo = client.get_repository(config.owner, config.repo)
            add(
                "github",
                True,
                f"authenticated as {login}; repository {repo.get('full_name', '')} reachable",
            )
        except Exception as exc:  # noqa: BLE001 - CLI reports all failures
            add("github", False, f"{type(exc).__name__}: {exc}")

    local = collect_local_facts(config.project_dir)
    for check in local["checks"]:
        add("local." + check["name"], check["ok"], check["detail"], check["required"])

    report["ok"] = all(c["ok"] for c in report["checks"] if c["required"])
    append_audit("diagnostics_run", ok=report["ok"], checks=len(report["checks"]))
    return report


def _print_report(report: dict) -> None:
    for check in report["checks"]:
        marker = "OK  " if check["ok"] else "FAIL"
        print(f"[{marker}] {check['name']}: {check['detail']}")
    print(f"\nOverall: {'OK' if report['ok'] else 'FAILED'}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="local-bridge",
        description="Local Execution Bridge: safe GitHub-to-local diagnostic relay",
    )
    parser.add_argument("--version", action="version", version=f"local-bridge {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("version", help="print the bridge version")

    diag = sub.add_parser("diagnostics", help="verify local installation and GitHub access")
    diag.add_argument("--json", action="store_true", help="print the full JSON report")
    diag.add_argument("--no-github", action="store_true", help="skip network checks")

    poll = sub.add_parser("poll", help="check GitHub for tasks")
    poll.add_argument("--once", action="store_true", help="poll once and exit (default)")
    poll.add_argument("--loop", action="store_true", help="poll until interrupted")
    poll.add_argument("--interval", type=int, default=0, help="override poll interval in seconds")

    serve = sub.add_parser("serve", help="start the loopback setup dashboard")
    serve.add_argument("--port", type=int, default=8765)
    serve.add_argument("--no-browser", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "version":
        print(f"local-bridge {__version__}")
        return 0

    try:
        config = load_config()
    except ValueError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2

    try:
        if args.command == "diagnostics":
            report = run_diagnostics(config, check_github=not args.no_github)
            if args.json:
                print(json.dumps(report, indent=2))
            else:
                _print_report(report)
            return 0 if report["ok"] else 1

        if args.command == "poll":
            token, _ = resolve_token(config)
            client = client_from_config(config, token)
            runner = TaskRunner(config, client)
            interval = args.interval or config.poll_seconds
            while True:
                try:
                    summaries = runner.poll_once()
                    print(json.dumps(summaries, indent=2))
                except (GitHubError, ValueError) as exc:
                    append_audit("poll_failed", reason=str(exc))
                    print(f"poll failed: {exc}", file=sys.stderr)
                    if not args.loop:
                        return 1
                if not args.loop or args.once:
                    return 0
                time.sleep(interval)

        if args.command == "serve":
            from .ui import serve_dashboard

            serve_dashboard(port=args.port, open_browser=not args.no_browser)
            return 0
    except (CredentialError, GitHubError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nstopped")
        return 0
    return 2


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
