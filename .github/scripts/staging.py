"""GitHub release gate and Tomari VM controller (Python stdlib only)."""

import argparse
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

REGISTRY = "asia-southeast1-docker.pkg.dev/tomari-staging/tomari"
APPS = ("ai-service", "backend", "frontend")
HOSTS = {
    "tomari-staging-vm": ("tomari-staging", "https://staging.tomari.id.vn"),
    "tomari-prod-vm": ("tomari-prod", "https://tomari.id.vn"),
}
HOST = "tomari-staging-vm"
STATE = Path.home() / ".local/state" / HOSTS[HOST][0]
BACKUP = Path.home() / "scripts/backup-postgres.sh"
LOCAL_BASE = "2aa178845069cd52cd4aa9e53e0df1d7a0d671b5"
MIGRATIONS = "backend/src/AgriVision.Infrastructure/Persistence/Migrations"
GUARDED = ("docker-compose.yml", MIGRATIONS,
           "database/content/", ".github/scripts/download_dinov2_base_kd.sh")
TAG = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
GIB = 1024**3


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def log(message):
    for line in str(message).splitlines():
        print(now(), line, file=sys.stderr, flush=True)


class Terminated(RuntimeError):
    pass


def terminate(signum, frame):
    raise Terminated("Received SIGTERM")


def output(*args, timeout=60):
    """Keep stdout private (Compose config includes secrets). Kill child pipelines on timeout."""
    label = " ".join(map(str, args[:2]))
    with subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          text=True, start_new_session=True) as proc:
        try:
            stdout, stderr = proc.communicate(timeout=timeout)
        except (subprocess.TimeoutExpired, RuntimeError, KeyboardInterrupt) as exc:
            # Allow the backup shell's EXIT trap to clean its private temporary files.
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.communicate(timeout=10)
            except ProcessLookupError:
                pass
            except (subprocess.TimeoutExpired, Terminated, KeyboardInterrupt) as cleanup_error:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                if isinstance(cleanup_error, (Terminated, KeyboardInterrupt)):
                    raise
            if isinstance(exc, subprocess.TimeoutExpired):
                raise RuntimeError(f"{label} timed out after {timeout}s") from exc
            raise
    if proc.returncode:
        detail = stderr.strip()[-600:] if "config" not in args else "invalid Compose config"
        raise RuntimeError(f"{label} exited {proc.returncode}: {detail}")
    return stdout.strip()


def gate(sha):
    main = output("gh", "api", "repos/{owner}/{repo}/commits/main", "--jq", ".sha")
    if sha != main:
        log(f"Stale SHA {sha}, current main is {main}")
        return False
    for workflow in ("ci.yml", "testcase-workflow.yml"):
        group = json.loads(output(
            "gh", "run", "list", "--workflow", workflow, "--branch", "main",
            "--event", "push", "--commit", sha, "--limit", "1",
            "--json", "databaseId,headSha,event,headBranch,conclusion,status",
        ))
        log(f"{workflow} {group}")
        if not group:
            return False
        run = group[0]
        if (run["headSha"] != sha or run["event"] != "push" or run["headBranch"] != "main"
                or run["status"] != "completed"):
            return False
        if workflow == "ci.yml":
            if run["conclusion"] != "success":
                return False
            continue
        if run["conclusion"] not in ("success", "failure"):
            return False
        endpoint = "repos/{owner}/{repo}/actions/runs/" + str(run["databaseId"])
        result = json.loads(output("gh", "api", endpoint + "/jobs?filter=latest&per_page=100"))
        jobs = result["jobs"]
        if result.get("total_count", len(jobs)) != len(jobs):
            return False
        gates = [j for j in jobs if j["name"] == "testcase-gate"]
        if len(gates) != 1 or gates[0]["conclusion"] != "success":
            return False
        failed = [j["name"] for j in jobs if j["conclusion"] not in ("success", "skipped")]
        if any(j["status"] != "completed" for j in jobs):
            return False
        if failed or run["conclusion"] == "failure":
            log(f"Testcase jobs not successful: {failed}")
            return failed == ["sheets-sync"]
    return True


def release(sha):
    if sha == "local":
        return {"services": {name: {"image": f"agrivision-{name}:latest"} for name in APPS}}
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Expected a full Git SHA")
    return {"services": {name: {"image": f"{REGISTRY}/{name}:{sha}"} for name in APPS}}


def version(config):
    if config == release("local"):
        return "local"
    sha = config["services"]["frontend"]["image"].split(":")[-1]
    if config != release(sha):
        raise ValueError("Unexpected release override")
    return sha


def save(path, data):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data) + "\n")
    temp.replace(path)


def record(event, **changes):
    event.update(changes, timestamp=now())
    with (STATE / "history.jsonl").open("a") as stream:
        stream.write(json.dumps(event) + "\n")
    log(json.dumps(event))


def validate(services):
    if set(services) != {*APPS, "postgres", "cloudflared"} or any(
        service.get("ports") for service in services.values()
    ):
        raise ValueError("Expected five services without published ports")
    env = services["backend"]["environment"]
    if (env.get("Cors__AllowedOrigins") != HOSTS[HOST][1]
            or env.get("ASPNETCORE_ENVIRONMENT") != "Production"
            or str(env.get("Swagger__Enabled")).lower() != "false"
            or not env.get("Google__ClientId")):
        raise ValueError(f"Check backend configuration on {HOST}")


def compose(override):
    command = ["docker", "compose", "-p", "agrivision", "-f", "docker-compose.yml",
               "-f", "docker-compose.prod.yml"]
    security_override = Path("docker-compose.security.local.yml")
    if security_override.is_file():
        command.extend(("-f", str(security_override)))
    return [*command, "-f", override]


PROBE = """
(async () => {
  for (const [path, key] of [['health', 'database'], ['health/deps', 'aiService']]) {
    try {
      const r = await fetch('http://127.0.0.1:3000/api/' + path,
                            {signal: AbortSignal.timeout(15000)});
      if (!r.ok) throw Error('HTTP ' + r.status);
      if ((await r.json()).checks?.[key] !== 'Healthy') throw Error(key + ' not healthy');
    } catch (e) {
      console.error(path, e.message);
      process.exit(1);
    }
  }
})()
"""


def health(dc):
    for attempt in range(1, 4):
        try:
            output(*dc, "exec", "-T", "frontend", "node", "-e", PROBE, timeout=40)
            return
        except RuntimeError as exc:
            log(f"Proxy health attempt {attempt}/3: {exc}")
            if attempt == 3 or isinstance(exc, Terminated):
                raise
            time.sleep(3)


def start(override, *, reverse=False):
    dc = compose(override)
    images = json.loads(override.read_text())
    local = version(images) == "local"
    pull = "missing" if reverse and not local else "never"
    errors = []
    for name in reversed(APPS) if reverse else APPS:
        log(f"Starting {name} from {override.name}")
        try:
            if local:
                image = images["services"][name]["image"]
                expected = json.loads((STATE / "local-images.json").read_text())[name]
                if output("docker", "image", "inspect", "--format", "{{.Id}}", image) != expected:
                    raise RuntimeError(f"Local {name} was retagged")
            output(*dc, "up", "--no-build", "--pull", pull, "--no-deps", "-d",
                   "--wait", "--wait-timeout", "300", name, timeout=420)
        except Terminated:
            raise
        except Exception as exc:
            log(f"{name}: {exc}")
            if not reverse:
                raise
            errors.append(f"{name}: {exc}")
    if errors:
        raise RuntimeError("; ".join(errors))
    health(dc)


def check_vm(dc, minimum):
    pg = output(*dc, "ps", "--status", "running", "-q", "postgres")
    if not pg or output("docker", "inspect", "--format", "{{.State.Health.Status}}", pg) != "healthy":
        raise RuntimeError("PostgreSQL is not healthy")
    if not output(*dc, "ps", "--status", "running", "-q", "cloudflared"):
        raise RuntimeError("Tunnel is not running")
    for path in (STATE, "/var/lib/docker"):
        if shutil.disk_usage(path).free < minimum * GIB:
            raise RuntimeError(f"Need at least {minimum} GiB free on {path}")


def check_images(path, *, running=False, pull_missing=True):
    images = json.loads(path.read_text())
    local = version(images) == "local"
    dc = compose(path)
    ids = {}
    for app in APPS:
        image = images["services"][app]["image"]
        inspect = ("docker", "image", "inspect", "--format", "{{.Id}}", image)
        try:
            image_id = output(*inspect)
        except RuntimeError as exc:
            if local or not pull_missing or "no such image" not in str(exc).lower():
                raise
            check_vm(dc, 6)
            output(*dc, "pull", "--policy", "missing", app, timeout=900)
            image_id = output(*inspect)
        ids[app] = image_id
        if running:
            container = output(*dc, "ps", "--status", "running", "-q", app)
            if not container or output("docker", "inspect", "--format", "{{.Image}}", container) != image_id:
                raise RuntimeError(f"Running {app} does not match {image}")
    if local:
        baseline = STATE / "local-images.json"
        if running and not baseline.exists():
            save(baseline, ids)
        if not baseline.exists() or json.loads(baseline.read_text()) != ids:
            raise RuntimeError("Local rollback images are unverified or retagged")


def migrations_changed(sha):
    baseline = LOCAL_BASE if sha == "local" else sha
    return bool(output("git", "diff", "--name-only", baseline, "--", MIGRATIONS))


def guard(sha, *, fallback=False):
    if sha == "local" and (STATE / "local-incompatible").exists():
        raise ValueError("Unversioned images blocked after one-way migration")
    if fallback or sha == "local":
        if migrations_changed(sha):
            raise RuntimeError(f"Review migration compatibility before restoring {sha}")
        return
    try:
        output("git", "diff", "--quiet", sha, "--", *GUARDED)
    except RuntimeError as exc:
        raise RuntimeError(f"Review Compose, migrations, catalog and checkpoint before deploying: {exc}") from exc


def require_current_main(sha):
    ref = output("git", "ls-remote", "origin", "refs/heads/main", timeout=45)
    if not ref or ref.split()[0] != sha:
        raise RuntimeError("main advanced, skipping stale release")


def backup(sha):
    receipt = json.loads(output(BACKUP, "pre-deploy", sha, timeout=900))
    if (not isinstance(receipt, dict) or set(receipt) != {"object", "sha256"}
            or not all(isinstance(value, str) for value in receipt.values())
            or not re.fullmatch(rf"pre-deploy/{sha}-[A-Za-z0-9_-]+\.dump\.age", receipt["object"])
            or not re.fullmatch("[a-f0-9]{64}", receipt["sha256"])):
        raise ValueError("Invalid backup receipt")
    return receipt


def preserve_pause(paused):
    if paused.exists():
        with (STATE / "history.jsonl").open("a") as history:
            history.write(json.dumps({"timestamp": now(), "prior_pause": paused.read_text()}) + "\n")


def activate(candidate, fallback, event, *, manual=False, no_rollback=False):
    paused = STATE / "paused"
    active = STATE / "active.json"
    if event["promote"]:
        preserve_pause(paused)
    record(event, reason="manual rollback" if manual else "deploying", rollback_status="pending")
    save(paused, event)
    try:
        start(candidate, reverse=manual)
        check_images(candidate, running=True)
        if event["sha"] != event["previous_sha"]:
            save(STATE / "previous.json", json.loads(fallback.read_text()))
        candidate.replace(active)
    except (Exception, KeyboardInterrupt) as exc:
        event["reason"] = f"{type(exc).__name__}: {exc}"
        event["rollback_status"] = "failed" if manual else "disabled"
        log(event["reason"])
        if not manual and not no_rollback:
            try:
                start(fallback, reverse=True)
                check_images(fallback, running=True)
                save(active, json.loads(fallback.read_text()))
                event["rollback_status"] = "success"
            except (Exception, KeyboardInterrupt) as rollback_error:
                event.update(rollback_status="failed", rollback_error=str(rollback_error))
                log(f"Rollback failed: {rollback_error}")
        record(event, result="failed")
        save(paused, event)
        raise
    record(event, reason="manual rollback" if manual else "healthy", result="success",
           rollback_status="success" if manual else "not_needed")
    if manual or "tag" in event:
        # Keep the final status visible until deploy_tag persists the release marker.
        save(paused, event)
    else:
        paused.unlink()


def prepare(target, *, manual=False, no_rollback=False, repair=False, promote=False, tag=None):
    active = STATE / "active.json"
    old = json.loads(active.read_text()) if active.exists() else release("local")
    previous_sha = version(old)
    if promote and HOST == "tomari-prod-vm" and previous_sha == "local":
        raise ValueError("Production promote requires a versioned active.json")
    sha = version(target)
    if old == target and not (manual and repair):
        if promote:
            raise ValueError("Promote target is already active")
        if manual:
            raise ValueError("Rollback target is already active")
        return
    guard(sha)
    auto_rollback = not manual and not no_rollback
    if auto_rollback:
        # The checkout might already have been advanced for an operator-led migration.
        guard(previous_sha, fallback=True)
    candidate = STATE / "candidate.json"
    fallback = STATE / "fallback.json"
    save(candidate, target)
    save(fallback, old)
    dc = compose(candidate)
    services = json.loads(output(*dc, "config", "--format", "json"))["services"]
    validate(services)
    for name in APPS:
        if services[name]["image"] != target["services"][name]["image"]:
            raise ValueError("Unexpected Compose image")
    check_vm(dc, 2 if manual else 6)
    if auto_rollback:
        check_images(fallback, running=True)
    if not manual and sha != "local":
        output(*dc, "pull", "--policy", "always", *APPS, timeout=900)
    check_images(candidate)
    if sha != "local":
        client = output("docker", "image", "inspect", "--format",
                        '{{index .Config.Labels "tomari.google-client-id"}}', services["frontend"]["image"])
        if client != services["backend"]["environment"]["Google__ClientId"]:
            raise ValueError("OAuth client mismatch")
    check_vm(dc, 2)
    # Production never runs unversioned local images.
    if no_rollback and HOST != "tomari-prod-vm" and migrations_changed("local"):
        save(STATE / "local-incompatible", {"sha": sha, "timestamp": now()})
    event = dict(sha=sha, previous_sha=previous_sha, backup_ref=None, manual=manual, repair=repair,
                 promote=promote, no_rollback=no_rollback, rollback_status="not_started")
    if tag:
        event["tag"] = tag
    try:
        if not manual and not promote:
            require_current_main(sha)
        event["backup_ref"] = backup(sha)
        record(event, reason="backup verified")
        if auto_rollback:
            check_images(fallback, running=True)
        check_images(candidate)
        if not manual and not promote:
            require_current_main(sha)
    except (Exception, KeyboardInterrupt) as exc:
        if manual:
            event["rollback_status"] = "failed"
        record(event, reason=str(exc), result="aborted")
        if manual or tag:
            save(STATE / "paused", event)
        raise
    activate(candidate, fallback, event, manual=manual, no_rollback=no_rollback)
    return previous_sha


def cleanup_images(sha, previous_sha):
    """Remove only unused local app tags while the deployment lock is held."""
    try:
        protected = []
        local = {}
        for name, expected in (("active.json", sha), ("previous.json", previous_sha)):
            config = json.loads((STATE / name).read_text())
            if version(config) != expected:
                raise ValueError(f"{name} does not match the deployment")
            if expected == "local":
                local = {app: config["services"][app]["image"] for app in APPS}
            protected.extend(config["services"][app]["image"] for app in APPS)

        repos = {f"{REGISTRY}/{app}" for app in APPS}
        images = {}
        listing = output("docker", "image", "ls", "--no-trunc", "--format", "{{.Repository}}:{{.Tag}} {{.ID}}")
        for line in listing.splitlines():
            ref, image_id = line.split()
            repo, _, tag = ref.rpartition(":")
            if ref not in protected and not (repo in repos and re.fullmatch("[0-9a-f]{40}", tag)):
                continue
            if not re.fullmatch("sha256:[0-9a-f]{64}", image_id):
                raise ValueError("Invalid image ID")
            if ref in images and images[ref] != image_id:
                raise ValueError("Conflicting image IDs")
            images[ref] = image_id

        # Compare per tag before collapsing aliases into the set of protected IDs.
        listed = [images[ref] for ref in protected]
        inspected = output("docker", "image", "inspect", "--format", "{{.Id}}", *protected).splitlines()
        if inspected != listed:
            raise ValueError("Protected image IDs differ from the listing")
        keep = set(inspected)
        if local:
            baseline = json.loads((STATE / "local-images.json").read_text())
            if {app: images[ref] for app, ref in local.items()} != baseline:
                raise ValueError("Local rollback images are unverified or retagged")

        containers = output("docker", "ps", "-aq", "--no-trunc").splitlines()
        if not containers or any(not re.fullmatch("[0-9a-f]{64}", cid) for cid in containers):
            raise ValueError("Incomplete container inventory")
        used = output("docker", "container", "inspect", "--format", "{{.Image}}", *containers).splitlines()
        if len(used) != len(containers) or any(not re.fullmatch("sha256:[0-9a-f]{64}", i) for i in used):
            raise ValueError("Incomplete container image IDs")
        keep.update(used)
        tags = sorted(ref for ref, image_id in images.items() if image_id not in keep)
        log(f"{HOST} cleanup selected {len(tags)} app tags")
        if tags:
            output("docker", "image", "rm", *tags, timeout=300)
    except Terminated:
        raise
    except Exception as exc:
        log(f"{HOST} cleanup incomplete: {exc}")


def update(no_rollback=False):
    if (STATE / "paused").exists():
        log("Staging paused. Inspect services before resuming.")
        return
    output("git", "fetch", "origin", "refs/heads/main", timeout=120)
    sha = output("git", "rev-parse", "FETCH_HEAD")
    target = release(sha)
    active = STATE / "active.json"
    if active.exists() and json.loads(active.read_text()) == target:
        return
    if image_published(target):
        previous_sha = prepare(target, no_rollback=no_rollback)
        if previous_sha is not None:
            cleanup_images(sha, previous_sha)


def image_published(target):
    try:
        output("docker", "manifest", "inspect", target["services"]["frontend"]["image"], timeout=45)
    except RuntimeError as exc:
        if re.search(r"manifest unknown|manifest_unknown|no such manifest|name_unknown|name unknown",
                     str(exc), re.IGNORECASE):
            log(f"Waiting for frontend:{version(target)}")
            return False
        raise
    return True


def release_key(tag):
    return tuple(map(int, TAG.fullmatch(tag).groups()))


def deploy_tag():
    paused = STATE / "paused"
    if paused.exists():
        log("Production paused. Inspect services before resuming.")
        return
    # Network errors stay outside the try: the next cron run retries without pausing.
    output("git", "fetch", "origin", "--prune", "+refs/tags/*:refs/tags/*", timeout=120)
    output("git", "fetch", "origin", "refs/heads/main", timeout=120)
    main_sha = output("git", "rev-parse", "FETCH_HEAD")
    saved = STATE / "release-tag.json"
    tag = sha = None
    try:
        if saved.exists():
            last = json.loads(saved.read_text())
            tag, sha = last["tag"], last["sha"]
            if output("git", "rev-parse", f"refs/tags/{tag}^{{commit}}") != sha:
                raise RuntimeError(f"Released tag {tag} no longer points to {sha}")
        tags = [name for name in output("git", "tag", "-l", "v*").split() if TAG.fullmatch(name)]
        latest = max(tags, key=release_key, default=None)
        if not latest or (tag and release_key(latest) <= release_key(tag)):
            return
        tag, sha = latest, None
        sha = output("git", "rev-parse", f"refs/tags/{tag}^{{commit}}")
        if output("git", "merge-base", sha, main_sha) != sha:
            raise RuntimeError(f"{tag} is not on main")
        target = release(sha)
        active = STATE / "active.json"
        already_active = active.exists() and json.loads(active.read_text()) == target
        if already_active:
            check_images(active, running=True, pull_missing=False)
            health(compose(active))
        else:
            if not image_published(target):
                return
            previous_sha = prepare(target, promote=True, tag=tag)
        save(saved, {"tag": tag, "sha": sha, "timestamp": now()})
        if not already_active:
            paused.unlink()
        log(f"Released {tag} at {sha}")
    except (Exception, KeyboardInterrupt) as exc:
        if not paused.exists():
            event = dict(tag=tag, sha=sha, reason=f"{type(exc).__name__}: {exc}")
            record(event, result="aborted")
            save(paused, event)
        try:
            output("logger", "-t", "tomari-release", " ".join(f"deploy-tag {tag} {sha}: {exc}".split())[:300])
        except (Exception, KeyboardInterrupt) as alert_error:
            log(f"tomari-release alert failed: {alert_error}")
        raise
    if not already_active:
        cleanup_images(sha, previous_sha)


def promote(sha, no_rollback=False):
    if sha == "local":
        raise ValueError("Cannot promote local images")
    target = release(sha)
    output("git", "fetch", "origin", "refs/heads/main", timeout=120)
    was_paused = (STATE / "paused").exists()
    previous_sha = prepare(target, promote=True, no_rollback=no_rollback)
    if HOST == "tomari-prod-vm" and not was_paused:
        cleanup_images(sha, previous_sha)


def rollback(sha=None, *, repair=False):
    paused = STATE / "paused"
    pending = dict(timestamp=now(), sha=sha, previous_sha=None, backup_ref=None,
                   reason="manual rollback preflight", rollback_status="pending", manual=True, promote=False)
    preserve_pause(paused)
    preflight = pending.copy()
    save(paused, preflight)
    try:
        active = STATE / "active.json"
        pending["previous_sha"] = version(json.loads(active.read_text())) if active.exists() else "local"
        if repair:
            if sha is not None:
                raise ValueError("--repair cannot be combined with a target SHA")
            target = release(pending["previous_sha"])
        elif sha is None:
            target = json.loads((STATE / "previous.json").read_text())
        else:
            if sha == "local":
                raise ValueError("Use previous.json for the first local release")
            target = release(sha)
        pending["sha"] = version(target)
        prepare(target, manual=True, repair=repair)
    except (Exception, KeyboardInterrupt) as exc:
        if json.loads(paused.read_text()) == preflight:
            record(pending, reason=str(exc), rollback_status="failed", result="aborted")
            save(paused, pending)
        raise


def run_locked(action, sha=None, no_rollback=False, repair=False):
    import fcntl

    global HOST, STATE
    host = output("hostname", "-s")
    if host not in HOSTS:
        raise RuntimeError("Unexpected host")
    if host == "tomari-prod-vm" and action == "update":
        raise RuntimeError("Production does not allow update")
    if host != "tomari-prod-vm" and action == "deploy-tag":
        raise RuntimeError("Only production deploys release tags")
    HOST = host
    STATE = Path.home() / ".local/state" / HOSTS[HOST][0]
    STATE.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (STATE / "lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            log("Another operation holds the lock, skipping")
            return
        os.chdir(Path.home() / "agrivision")
        if action == "rollback":
            rollback(sha, repair=repair)
        elif action == "promote":
            promote(sha, no_rollback)
        elif action == "deploy-tag":
            deploy_tag()
        else:
            update(no_rollback)


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("gate")
    commands.add_parser("update").add_argument("--no-rollback", action="store_true")
    promote_parser = commands.add_parser("promote")
    promote_parser.add_argument("sha")
    promote_parser.add_argument("--no-rollback", action="store_true")
    commands.add_parser("deploy-tag")
    target = commands.add_parser("rollback").add_mutually_exclusive_group()
    target.add_argument("sha", nargs="?")
    target.add_argument("--repair", action="store_true", help="Restore the active release without rotating previous.json")
    args = parser.parse_args()
    if args.action == "gate":
        passed = gate(os.environ["GITHUB_SHA"])
        log(f"ready={passed}")
        with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
            print("ready=" + str(passed).lower(), file=stream)
        if not passed:
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as stream:
                print(f"Skipped publication for {os.environ['GITHUB_SHA']}. "
                      "main changed or required checks are not ready. See gate logs.", file=stream)
    else:
        os.umask(0o077)
        signal.signal(signal.SIGTERM, terminate)
        run_locked(**vars(args))


if __name__ == "__main__":
    try:
        main()
    except (Exception, KeyboardInterrupt) as error:
        log(f"{type(error).__name__}: {error}")
        sys.exit(1)
