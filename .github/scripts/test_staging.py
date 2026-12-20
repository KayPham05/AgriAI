"""Exercise the staging controller offline, replacing only external command execution."""

import hashlib
import json
import os
import signal
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, call, patch

import staging as cd

SHA = "a" * 40
OLD = "b" * 40
MAIN = "c" * 40
LOCAL_BASE = "2aa178845069cd52cd4aa9e53e0df1d7a0d671b5"
MIGRATIONS = "backend/src/AgriVision.Infrastructure/Persistence/Migrations"
REF = {"object": f"pre-deploy/{SHA}-20261213T010203Z-abcdef.dump.age", "sha256": "1" * 64}


def image_id(ref):
    return "sha256:" + hashlib.sha256(ref.encode()).hexdigest()


class GateTests(unittest.TestCase):
    @patch.object(cd, "log")
    def test_skipped_publish_has_a_summary(self, _log):
        with tempfile.TemporaryDirectory() as directory:
            summary = Path(directory) / "summary"
            result = Path(directory) / "output"
            env = dict(GITHUB_SHA=SHA, GITHUB_OUTPUT=str(result), GITHUB_STEP_SUMMARY=str(summary))
            with patch.dict(os.environ, env), patch.object(sys, "argv", ["staging.py", "gate"]), \
                    patch.object(cd, "output", return_value=OLD):
                cd.main()
            self.assertEqual(result.read_text().strip(), "ready=false")
            self.assertIn(SHA, summary.read_text())
            self.assertIn("Skipped", summary.read_text())

    @patch.object(cd, "log")
    def test_gate_uses_latest_testcase_job_even_if_sheets_failed(self, _log):
        run = dict(headSha=SHA, event="push", headBranch="main", conclusion="success",
                   databaseId=42, status="completed")
        tc = dict(run, conclusion="failure")
        ok = dict(name="testcase-gate", status="completed", conclusion="success")
        sheets = dict(ok, name="sheets-sync", conclusion="failure")
        for main, ci, tests, jobs, expected in [
            (SHA, run, tc, [ok, sheets], True),
            (SHA, run, run, [ok], True),
            (OLD, run, run, [ok], False),
            (SHA, dict(run, conclusion="failure"), run, [ok], False),
            (SHA, run, dict(tc, event="pull_request"), [ok], False),
            (SHA, run, dict(tc, headBranch="dev"), [ok], False),
            (SHA, run, dict(tc, headSha=OLD), [ok], False),
            (SHA, run, dict(tc, status="in_progress"), [ok], False),
            (SHA, run, dict(tc, conclusion="cancelled"), [ok], False),
            (SHA, run, run, [], False),
            (SHA, run, tc, [ok, dict(sheets, name="new-check")], False),
            (SHA, run, tc, [dict(ok, conclusion="failure"), sheets], False),
            (SHA, run, tc, [dict(ok, status="queued"), sheets], False),
            (SHA, run, None, [ok], False),
        ]:
            answers = [main, json.dumps([ci]), json.dumps([tests] if tests else []),
                       json.dumps({"jobs": jobs})]
            with self.subTest(tests=tests, jobs=jobs), patch.object(cd, "output", side_effect=answers):
                self.assertEqual(cd.gate(SHA), expected)

    def test_rejects_untrusted_override(self):
        with self.assertRaises(ValueError):
            cd.release("latest")
        config = cd.release(SHA)
        self.assertEqual(set(config["services"]), {"frontend", "backend", "ai-service"})
        config["services"]["frontend"]["volumes"] = ["/:/host"]
        with self.assertRaises(ValueError):
            cd.version(config)


class StagingTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.calls = []
        self.live = {app: f"agrivision-{app}:latest" for app in cd.APPS}
        self.images = {ref: image_id(ref) for ref in self.live.values()}
        for sha in (OLD, SHA):
            for app in cd.APPS:
                ref = f"{cd.REGISTRY}/{app}:{sha}"
                self.images[ref] = image_id(ref)
        self.containers = {"1" * 64: image_id("running"), "2" * 64: image_id("stopped")}
        self.failures = set()
        self.missing = set()
        self.health_failures = 0
        self.head = SHA
        self.pg = "healthy"
        self.receipt = None
        self.space = 20 * 1024**3
        self.diff = False
        self.changed = {}
        self.stopped = set()
        self.manifest = None
        self.signal_at = None
        self.ports = []
        self.host = "tomari-staging-vm"
        self.origin = "https://staging.tomari.id.vn"
        self.tags = {}
        self.off_main = set()
        self.fetch_error = None
        self.fetch_head = SHA
        self.addCleanup(patch.stopall)
        patch.object(Path, "home", return_value=self.root).start()
        patch.object(cd, "HOST", self.host).start()
        patch.object(cd, "STATE", self.root).start()
        patch.object(cd, "output", side_effect=self.command).start()
        patch.object(cd.shutil, "disk_usage", side_effect=lambda p: Mock(free=self.space)).start()
        patch.object(cd.time, "sleep").start()
        patch.object(cd.os, "chdir").start()
        patch.object(cd, "log").start()

    def command(self, *args, timeout=60):
        args = list(map(str, args))
        self.calls.append((args, timeout))
        if args[0] == "hostname":
            return self.host
        if args[0] == "logger":
            return ""
        if args[0] == "git":
            if args[1] == "fetch" and self.fetch_error:
                raise RuntimeError(self.fetch_error)
            if args[1] == "tag":
                return "\n".join(self.tags)
            if args[1:] == ["rev-parse", "FETCH_HEAD"]:
                return self.fetch_head
            if args[1] == "rev-parse" and args[2].startswith("refs/tags/"):
                if not args[2].endswith("^{commit}"):
                    raise AssertionError(args)
                name = args[2].removeprefix("refs/tags/").removesuffix("^{commit}")
                if name not in self.tags:
                    raise RuntimeError(f"git rev-parse exited 128: unknown revision {name}")
                return self.tags[name]
            if args[1] == "merge-base":
                first, second = args[2:]
                if self.fetch_head not in (first, second):
                    raise AssertionError(args)
                other = first if second == self.fetch_head else second
                return self.fetch_head if other in self.off_main else other
            if args[1] == "diff" and self.diff:
                raise RuntimeError("changed")
            if args[1] == "diff":
                split = args.index("--")
                paths = self.changed.get(args[split - 1], set()).intersection(args[split + 1:])
                if paths and "--quiet" in args:
                    raise RuntimeError("changed")
                return "\n".join(sorted(paths))
            return self.head if args[1] == "ls-remote" else SHA
        if args[0].endswith("backup-postgres.sh"):
            return self.receipt if self.receipt is not None else json.dumps(REF).replace(SHA, args[-1])
        if args[:3] == ["docker", "manifest", "inspect"]:
            if self.manifest:
                raise RuntimeError(self.manifest)
            return "{}"
        if args[:3] == ["docker", "image", "ls"]:
            return "\n".join(f"{ref} {value}" for ref, value in self.images.items())
        if args[:2] == ["docker", "ps"]:
            return "\n".join(self.containers if "-aq" in args else list(self.containers)[:1])
        if args[:3] == ["docker", "container", "inspect"]:
            return "\n".join(self.containers[key] for key in args[5:])
        if args[:3] == ["docker", "image", "rm"]:
            return ""
        if args[:3] == ["docker", "image", "inspect"]:
            refs = args[5:]
            if self.missing.intersection(refs):
                raise RuntimeError("No such image")
            return "demo" if "Labels" in args[4] else "\n".join(image_id(ref) for ref in refs)
        if args[1] == "inspect":
            if args[-1] == "postgres":
                return self.pg
            return image_id(self.live[args[-1]])
        path = Path(args[args.index("docker-compose.prod.yml") + 2])
        services = json.loads(path.read_text())["services"]
        if "config" in args:
            services.update(postgres={"ports": self.ports}, cloudflared={})
            services["backend"]["environment"] = {
                "Swagger__Enabled": "false", "Cors__AllowedOrigins": self.origin,
                "ASPNETCORE_ENVIRONMENT": "Production", "Google__ClientId": "demo"}
            return json.dumps({"services": services})
        if "ps" in args:
            return "" if args[-1] in self.stopped else args[-1]
        if "pull" in args:
            if "missing" in args:
                self.missing.discard(services[args[-1]]["image"])
            return ""
        if "up" in args:
            name = args[-1]
            self.stopped.discard(name)
            image = services[name]["image"]
            self.live[name] = image
            if self.signal_at == name:
                self.signal_at = None
                cd.terminate(signal.SIGTERM, None)
            if image in self.failures:
                raise RuntimeError("unhealthy " + name)
            return ""
        if "exec" in args:
            if self.health_failures:
                self.health_failures -= 1
                raise RuntimeError("health/deps HTTP 503")
            return ""
        raise AssertionError(args)

    def state(self, name):
        return json.loads((self.root / name).read_text())

    def order(self):
        return [a[-1] for a, _ in self.calls if "up" in a]

    def seed(self, state=None):
        previous = cd.release(OLD)
        ((state or self.root) / "active.json").write_text(json.dumps(previous))
        self.live = {name: v["image"] for name, v in previous["services"].items()}

    def removals(self):
        return [(a[3:], timeout) for a, timeout in self.calls if a[:3] == ["docker", "image", "rm"]]

    def assert_no_cleanup(self):
        self.assertFalse(any(a[:3] == ["docker", "image", "ls"] for a, _ in self.calls))
        self.assertFalse(self.removals())

    def test_update_only_removes_unused_app_sha_tags(self):
        self.seed()
        repo = f"{cd.REGISTRY}/backend"
        stale = [f"{cd.REGISTRY}/{app}:{MAIN}" for app in ("ai-service", "backend", "frontend")]
        for ref in [*stale, f"{repo}:latest", f"{repo}:{MAIN}a", f"{repo}:{MAIN[1:]}",
                    f"{repo}:{'z' * 40}", f"{repo}-other:{MAIN}", f"other/{repo}:{MAIN}",
                    f"{cd.REGISTRY}/postgres:{MAIN}", "<none>:<none>"]:
            self.images[ref] = image_id(ref)
        for char, kept in zip("def0", [f"{repo}:{SHA}", f"{repo}:{OLD}", "running", "stopped"]):
            self.images[f"{repo}:{char * 40}"] = image_id(kept)
        cd.update()
        self.assertEqual(self.removals(), [(stale, 300)])
        batches = [a[5:] for a, _ in self.calls
                   if a[:5] == ["docker", "image", "inspect", "--format", "{{.Id}}"] and len(a) > 6]
        self.assertEqual(len(batches), 1)
        self.assertCountEqual(batches[0], [f"{cd.REGISTRY}/{app}:{sha}" for sha in (SHA, OLD) for app in cd.APPS])
        self.assertIn(["docker", "image", "ls", "--no-trunc", "--format", "{{.Repository}}:{{.Tag}} {{.ID}}"],
                      [a for a, _ in self.calls])
        self.assertIn(["docker", "container", "inspect", "--format", "{{.Image}}", *self.containers],
                      [a for a, _ in self.calls])

    def check_locked_cleanup(self, action, *, interrupt=False):
        self.host = "tomari-staging-vm" if action == "update" else "tomari-prod-vm"
        name, self.origin = cd.HOSTS[self.host]
        state = self.root / ".local/state" / name
        state.mkdir(parents=True)
        self.seed(state)
        self.tags = {"v1.0.0": SHA}
        stale = f"{cd.REGISTRY}/backend:{MAIN}"
        self.images[stale] = image_id(stale)
        lock = Mock(LOCK_EX=2, LOCK_NB=4)

        def command(*args, **kwargs):
            result = self.command(*args, **kwargs)
            if args[:3] == ("docker", "image", "rm"):
                self.assertFalse(lock.flock.call_args.args[0].closed)
                self.assertEqual(cd.STATE, state)
                self.assertTrue(any("exec" in a for a, _ in self.calls))
                self.assertEqual(json.loads((state / "active.json").read_text()), cd.release(SHA))
                self.assertEqual(json.loads((state / "previous.json").read_text()), cd.release(OLD))
                self.assertFalse((state / "paused").exists())
                marker = state / "release-tag.json"
                if action == "deploy-tag":
                    self.assertEqual(json.loads(marker.read_text())["sha"], SHA)
                else:
                    self.assertFalse(marker.exists())
                if interrupt:
                    cd.terminate(signal.SIGTERM, None)
            return result

        with patch.dict(sys.modules, fcntl=lock), patch.object(cd, "output", side_effect=command):
            if interrupt:
                with self.assertRaises(cd.Terminated):
                    cd.run_locked(action, SHA)
            else:
                cd.run_locked(action, SHA)
        self.assertEqual(self.removals(), [([stale], 300)])
        self.assertNotIn("cleanup incomplete", str(cd.log.call_args_list))
        self.assertTrue(lock.flock.call_args.args[0].closed)
        self.assertFalse((state / "paused").exists())
        self.assertFalse(self.alerts())

    def test_update_cleans_under_lock(self):
        self.check_locked_cleanup("update")

    def test_prod_promote_cleans_under_lock(self):
        self.check_locked_cleanup("promote")

    def test_deploy_tag_cleans_after_marker_under_lock(self):
        self.check_locked_cleanup("deploy-tag")
        self.calls.clear()
        cd.deploy_tag()
        self.assert_no_cleanup()

    def test_sigterm_during_cleanup_releases_lock_without_pausing_release(self):
        self.check_locked_cleanup("deploy-tag", interrupt=True)

    def test_cleanup_rejects_valid_but_unexpected_release_files(self):
        prepare = cd.prepare
        for app in cd.APPS:
            ref = f"{cd.REGISTRY}/{app}:{MAIN}"
            self.images[ref] = image_id(ref)
        for name, unexpected in (("previous.json", SHA), ("previous.json", MAIN), ("active.json", MAIN)):
            def replace_state(*args, **kwargs):
                result = prepare(*args, **kwargs)
                cd.save(self.root / name, cd.release(unexpected))
                return result

            with self.subTest(name=name, sha=unexpected), patch.object(cd, "prepare", side_effect=replace_state):
                self.seed()
                self.calls.clear()
                cd.log.reset_mock()
                cd.update()
                self.assertFalse(self.removals())
                self.assertIn("cleanup incomplete", str(cd.log.call_args))
                self.assertEqual(self.history()[-1]["result"], "success")
                self.assertFalse((self.root / "paused").exists())

    def test_cleanup_rejects_listed_but_uninspectable_previous_image(self):
        self.seed()
        self.images[f"{cd.REGISTRY}/backend:{MAIN}"] = image_id("stale")
        self.missing.add(f"{cd.REGISTRY}/backend:{OLD}")
        cd.update(no_rollback=True)
        self.assertFalse(self.removals())
        self.assertIn("cleanup incomplete", str(cd.log.call_args))
        self.assertEqual(self.history()[-1]["result"], "success")
        self.assertFalse((self.root / "paused").exists())

    def test_cleanup_rejects_swapped_image_ids_even_if_id_set_matches(self):
        self.seed()
        self.images[f"{cd.REGISTRY}/backend:{MAIN}"] = image_id("stale")
        active, previous = (f"{cd.REGISTRY}/backend:{sha}" for sha in (SHA, OLD))
        self.images[active], self.images[previous] = self.images[previous], self.images[active]
        cd.update()
        self.assertFalse(self.removals())
        self.assertIn("cleanup incomplete", str(cd.log.call_args))

    def test_cleanup_requires_both_valid_versions_and_all_images(self):
        self.seed()
        self.images[f"{cd.REGISTRY}/backend:{MAIN}"] = image_id("stale")
        for name in ("active.json", "previous.json"):
            for content in (None, "{", '{"services":{}}', json.dumps(cd.release("local"))):
                with self.subTest(name=name, content=content):
                    self.seed()
                    cd.save(self.root / "previous.json", cd.release(SHA))
                    path = self.root / name
                    if content is None:
                        path.unlink()
                    else:
                        path.write_text(content)
                    cd.log.reset_mock()
                    cd.cleanup_images(OLD, SHA)
                    self.assertIn("cleanup incomplete", str(cd.log.call_args))
        cd.save(self.root / "previous.json", cd.release(SHA))
        del self.images[f"{cd.REGISTRY}/frontend:{SHA}"]
        cd.log.reset_mock()
        cd.cleanup_images(OLD, SHA)
        self.assertIn("cleanup incomplete", str(cd.log.call_args))
        self.assertFalse(self.removals())

    def test_cleanup_inventory_errors_never_delete_tags(self):
        self.seed()
        cd.save(self.root / "previous.json", cd.release(SHA))
        stale = f"{cd.REGISTRY}/backend:{MAIN}"
        self.images[stale] = image_id("stale")
        listing = "\n".join(f"{ref} {value}" for ref, value in self.images.items())
        for op, value in [("ls", None), ("ps", None), ("container", None), ("ps", ""),
                          ("container", image_id("running")), ("container", "bad\nbad"),
                          ("ls", "invalid"), ("ls", listing + f"\n{stale} {image_id('running')}"),
                          ("ls", listing.replace(image_id("stale"), "abc123"))]:
            def command(*args, **kwargs):
                if op in args:
                    if value is None:
                        raise RuntimeError("Docker unavailable")
                    return value
                return self.command(*args, **kwargs)

            with self.subTest(op=op, value=value), patch.object(cd, "output", side_effect=command):
                cd.log.reset_mock()
                cd.cleanup_images(OLD, SHA)
                self.assertIn("cleanup incomplete", str(cd.log.call_args))
                self.assertFalse(self.removals())

    def test_cleanup_skips_retagged_local_fallback(self):
        self.seed()
        cd.save(self.root / "previous.json", cd.release("local"))
        cd.save(self.root / "local-images.json", {app: image_id("different") for app in cd.APPS})
        self.images[f"{cd.REGISTRY}/backend:{MAIN}"] = image_id("stale")
        cd.cleanup_images(OLD, "local")
        self.assertIn("cleanup incomplete", str(cd.log.call_args))
        self.assertFalse(self.removals())

    def test_failed_removal_does_not_fail_or_retry_release(self):
        self.seed()
        self.tags = {"v1.0.0": SHA}
        self.images[f"{cd.REGISTRY}/backend:{MAIN}"] = image_id("stale")

        def command(*args, **kwargs):
            result = self.command(*args, **kwargs)
            if "rm" in args:
                raise RuntimeError("docker image timed out after 300s")
            return result

        with patch.object(cd, "output", side_effect=command):
            cd.deploy_tag()
            cd.deploy_tag()
        self.assertEqual(len(self.removals()), 1)
        self.assertIn("cleanup incomplete", str(cd.log.call_args_list))
        self.assertEqual(self.state("release-tag.json")["sha"], SHA)
        self.assertEqual(self.history()[-1]["result"], "success")
        self.assertFalse((self.root / "paused").exists())
        self.assertFalse(self.alerts())

    def test_deploy_tag_skips_cleanup_if_unpause_fails(self):
        self.seed()
        self.tags = {"v1.0.0": SHA}
        with patch.object(Path, "unlink", side_effect=OSError("unlink failed")), self.assertRaises(OSError):
            cd.deploy_tag()
        self.assertEqual(self.state("release-tag.json")["sha"], SHA)
        self.assertTrue((self.root / "paused").exists())
        self.assert_no_cleanup()

    def test_first_release_and_manual_return_to_local(self):
        original = self.live.copy()
        for app in cd.APPS:
            self.images[f"{cd.REGISTRY}/{app}:{OLD}"] = image_id(original[app])
        self.health_failures = 2
        cd.update()
        self.assertEqual(self.order(), ["ai-service", "backend", "frontend"])
        self.assertEqual(self.health_failures, 0)
        self.assertEqual(self.state("active.json"), cd.release(SHA))
        self.assertFalse((self.root / "paused").exists())
        self.assertEqual(self.state("previous.json"), cd.release("local"))
        self.assertFalse(self.removals())
        cd.log.assert_any_call("tomari-staging-vm cleanup selected 0 app tags")
        self.assertNotIn("cleanup incomplete", str(cd.log.call_args_list))
        self.calls.clear()
        cd.rollback()
        self.assert_no_cleanup()
        self.assertEqual(self.live, original)
        self.assertEqual(self.state("paused")["rollback_status"], "success")
        self.assertEqual(self.state("previous.json"), cd.release(SHA))
        history = [json.loads(line) for line in (self.root / "history.jsonl").read_text().splitlines()]
        self.assertEqual(history[0]["backup_ref"], REF)
        self.assertIs(history[0]["promote"], False)
        self.assertEqual(history[-1]["previous_sha"], SHA)
        self.assertEqual(history[-1]["sha"], "local")

    def test_prod_promote_uses_its_own_state_and_accepted_sha(self):
        self.host = "tomari-prod-vm"
        self.origin = "https://tomari.id.vn"
        self.head = OLD
        prod = self.root / ".local/state/tomari-prod"
        prod.mkdir(parents=True)
        prior = '{"reason":"previous rollout failed"}'
        (prod / "paused").write_text(prior)
        self.seed(prod)
        with patch.dict(sys.modules, fcntl=Mock(LOCK_EX=2, LOCK_NB=4)):
            cd.run_locked("promote", SHA)
        self.assertEqual(cd.STATE, prod)
        self.assert_no_cleanup()
        self.assertEqual(self.order(), ["ai-service", "backend", "frontend"])
        self.assertFalse(any("ls-remote" in a for a, _ in self.calls))
        self.assertEqual(json.loads((prod / "active.json").read_text()), cd.release(SHA))
        self.assertEqual(json.loads((prod / "previous.json").read_text()), cd.release(OLD))
        self.assertFalse((prod / "paused").exists())
        history = [json.loads(line) for line in (prod / "history.jsonl").read_text().splitlines()]
        self.assertEqual([row["prior_pause"] for row in history if "prior_pause" in row], [prior])
        self.assertEqual(history[-1]["backup_ref"], REF)
        self.assertIs(history[-1]["promote"], True)

    def test_prod_rollback_uses_prod_state_and_origin(self):
        self.host = "tomari-prod-vm"
        self.origin = "https://tomari.id.vn"
        prod = self.root / ".local/state/tomari-prod"
        prod.mkdir(parents=True)
        self.seed(prod)
        (prod / "previous.json").write_text(json.dumps(cd.release(SHA)))
        with patch.dict(sys.modules, fcntl=Mock(LOCK_EX=2, LOCK_NB=4)):
            cd.run_locked("rollback")
        self.assertEqual(cd.STATE, prod)
        self.assertEqual(self.order(), ["frontend", "backend", "ai-service"])
        self.assertEqual(json.loads((prod / "active.json").read_text()), cd.release(SHA))
        self.assertIs(json.loads((prod / "paused").read_text())["promote"], False)

    def test_promote_active_sha_rejects_without_changing_pause(self):
        self.seed()
        (self.root / "paused").write_text("previous failure")
        with self.assertRaisesRegex(ValueError, "Promote target is already active"):
            cd.promote(OLD)
        self.assertEqual((self.root / "paused").read_text(), "previous failure")
        self.assertFalse(any("pre-deploy" in args for args, _ in self.calls))
        self.assertFalse(self.order())

    def test_prod_blocks_update(self):
        self.host = "tomari-prod-vm"
        with patch.dict(sys.modules, fcntl=Mock(LOCK_EX=2, LOCK_NB=4)), self.assertRaisesRegex(RuntimeError, "update"):
            cd.run_locked("update")
        self.assertFalse(self.order())

    def history(self):
        return [json.loads(line) for line in (self.root / "history.jsonl").read_text().splitlines()]

    def alerts(self):
        return [a for a, _ in self.calls if a[0] == "logger"]

    def test_deploy_tag_picks_highest_release_once(self):
        self.seed()
        self.fetch_head = MAIN
        self.tags = {"mobile-v9.0.0": OLD, "v2.0": OLD, "v3.0.0-rc1": OLD,
                     "v01.0.0": OLD, "v1.00.0": OLD, "v1.0.01": OLD, "v９.0.0": OLD}
        cd.deploy_tag()
        self.assertFalse(self.order())
        self.assertFalse((self.root / "release-tag.json").exists())
        self.tags.update({"v1.9.0": OLD, "v1.10.0": SHA})
        cd.deploy_tag()
        self.assertIn(["git", "fetch", "origin", "--prune", "+refs/tags/*:refs/tags/*"], [a for a, _ in self.calls])
        self.assertEqual(self.order(), ["ai-service", "backend", "frontend"])
        self.assertEqual(self.state("active.json"), cd.release(SHA))
        self.assertEqual({k: v for k, v in self.state("release-tag.json").items() if k != "timestamp"},
                         {"tag": "v1.10.0", "sha": SHA})
        self.assertEqual((self.history()[-1]["tag"], self.history()[-1]["promote"]), ("v1.10.0", True))
        self.assertFalse((self.root / "paused").exists())
        self.assertFalse(self.alerts())
        cd.rollback()
        (self.root / "paused").unlink()
        self.calls.clear()
        cd.deploy_tag()
        self.assertFalse(self.order())
        self.assertEqual(self.state("active.json"), cd.release(OLD))

    def test_deploy_tag_skips_when_paused_and_retries_fetch_without_pausing(self):
        self.seed()
        self.tags = {"v1.0.0": SHA}
        (self.root / "paused").write_text("operator hold")
        cd.deploy_tag()
        self.assertFalse(self.calls)
        (self.root / "paused").unlink()
        self.fetch_error = "git fetch timed out after 120s"
        with self.assertRaisesRegex(RuntimeError, "fetch"):
            cd.deploy_tag()
        self.assertFalse((self.root / "paused").exists())
        self.assertFalse(self.alerts())

    def test_deploy_tag_blocks_unsafe_release_and_alerts_once(self):
        def saved(tags):
            cd.save(self.root / "release-tag.json", {"tag": "v1.0.0", "sha": OLD, "timestamp": "t"})
            self.tags = tags

        cases = [
            ("compose", lambda: self.changed.update({SHA: {"docker-compose.yml"}}), "v1.1.0", SHA, "Review Compose"),
            ("previous migration", lambda: self.changed.update({OLD: {MIGRATIONS}}), "v1.1.0", SHA,
             "migration compatibility"),
            ("off main", lambda: self.off_main.add(SHA), "v1.1.0", SHA, "v1.1.0 is not on main"),
            ("moved tag", lambda: saved({"v1.0.0": SHA, "v1.1.0": SHA}), "v1.0.0", OLD, "no longer points"),
            ("deleted tag", lambda: saved({"v1.1.0": SHA}), "v1.0.0", OLD, "unknown revision"),
            ("registry", lambda: setattr(self, "manifest", "permission denied"), "v1.1.0", SHA, "permission denied"),
        ]
        for name, setup, tag, sha, reason in cases:
            with self.subTest(name), tempfile.TemporaryDirectory() as temp, patch.object(cd, "STATE", Path(temp)):
                self.root = Path(temp)
                self.changed, self.off_main, self.manifest = {}, set(), None
                self.tags, self.fetch_head = {"v1.1.0": SHA}, MAIN
                self.seed()
                setup()
                saved_before = (self.root / "release-tag.json").read_text() if name in ("moved tag", "deleted tag") else None
                self.calls.clear()
                with self.assertRaisesRegex(RuntimeError, reason):
                    cd.deploy_tag()
                cd.deploy_tag()
                paused = self.state("paused")
                self.assertEqual((paused["tag"], paused["sha"], paused["result"]), (tag, sha, "aborted"))
                self.assertRegex(paused["reason"], reason)
                self.assertEqual([row for row in self.history() if row.get("result") == "aborted"], [paused])
                [alert] = self.alerts()
                self.assertEqual(alert[:3], ["logger", "-t", "tomari-release"])
                self.assertLessEqual(len(alert[3]), 300)
                self.assertIn(tag, alert[3])
                self.assertFalse(self.order())
                self.assertEqual(self.state("active.json"), cd.release(OLD))
                if saved_before is None:
                    self.assertFalse((self.root / "release-tag.json").exists())
                else:
                    self.assertEqual((self.root / "release-tag.json").read_text(), saved_before)

    def test_deploy_tag_preserves_release_error_when_logger_fails(self):
        self.seed()
        self.fetch_head = MAIN
        self.tags = {"v1.0.0": SHA}
        self.off_main.add(SHA)

        def fail_logger(*args, **kwargs):
            if args[0] == "logger":
                raise FileNotFoundError("logger missing")
            return self.command(*args, **kwargs)

        with patch.object(cd, "output", side_effect=fail_logger):
            with self.assertRaisesRegex(RuntimeError, "v1.0.0 is not on main"):
                cd.deploy_tag()
        self.assertIn("not on main", self.state("paused")["reason"])
        cd.log.assert_any_call("tomari-release alert failed: logger missing")

    def test_deploy_tag_verifies_active_sha_without_redeploying(self):
        self.seed()
        self.tags = {"v1.0.0": OLD}
        cd.deploy_tag()
        self.assertEqual(self.state("release-tag.json")["sha"], OLD)
        self.assert_no_cleanup()
        self.assertFalse([a for a, _ in self.calls if a[0] in ("logger", str(cd.BACKUP))
                          or any(op in a for op in ("manifest", "pull", "up"))])
        self.assertFalse((self.root / "history.jsonl").exists())
        self.assertFalse((self.root / "paused").exists())

    def test_deploy_tag_rejects_active_sha_with_wrong_running_image(self):
        self.seed()
        self.tags = {"v1.0.0": OLD}
        self.live["backend"] = "wrong-image"
        with self.assertRaisesRegex(RuntimeError, "Running backend"):
            cd.deploy_tag()
        self.assertFalse((self.root / "release-tag.json").exists())
        self.assertEqual(self.state("paused")["sha"], OLD)
        self.assertFalse(self.order())

    def test_deploy_tag_does_not_pull_missing_active_image(self):
        self.seed()
        self.tags = {"v1.0.0": OLD}
        self.missing.add(self.live["backend"])
        with self.assertRaisesRegex(RuntimeError, "No such image"):
            cd.deploy_tag()
        self.assertFalse(any("pull" in a for a, _ in self.calls))
        self.assertFalse((self.root / "release-tag.json").exists())

    def test_deploy_tag_rejects_unhealthy_active_sha(self):
        self.seed()
        self.tags = {"v1.0.0": OLD}
        self.health_failures = 3
        with self.assertRaisesRegex(RuntimeError, "HTTP 503"):
            cd.deploy_tag()
        cd.deploy_tag()
        self.assertFalse((self.root / "release-tag.json").exists())
        self.assertEqual(len(self.alerts()), 1)
        self.assertFalse(self.order())

    def test_deploy_tag_keeps_pause_and_receipt_until_marker_is_saved(self):
        self.seed()
        self.tags = {"v1.0.0": SHA}
        marker = self.root / "release-tag.json"
        save = cd.save

        def fail_marker(path, data):
            if path == marker:
                self.assertTrue((self.root / "paused").exists())
                raise OSError("marker write failed")
            save(path, data)

        with patch.object(cd, "save", side_effect=fail_marker), self.assertRaisesRegex(OSError, "marker"):
            cd.deploy_tag()
        paused = self.state("paused")
        self.assertEqual(paused, self.history()[-1])
        self.assertEqual((paused["reason"], paused["result"], paused["rollback_status"]),
                         ("healthy", "success", "not_needed"))
        self.assertEqual(paused["backup_ref"], REF)
        self.assertEqual(self.state("active.json"), cd.release(SHA))
        self.assertEqual(self.state("previous.json"), cd.release(OLD))
        self.assertFalse(marker.exists())
        self.assert_no_cleanup()
        self.calls.clear()
        cd.deploy_tag()
        self.assertFalse(self.calls)
        (self.root / "paused").unlink()
        cd.deploy_tag()
        self.assertEqual(self.state("release-tag.json")["sha"], SHA)
        self.assertFalse(self.order())
        self.assertFalse(any(a[0] == str(cd.BACKUP) for a, _ in self.calls))

    def test_deploy_tag_waits_for_image_and_keeps_failed_tag_pending(self):
        self.seed()
        self.tags = {"v1.1.0": SHA}
        self.manifest = "manifest unknown"
        cd.deploy_tag()
        self.assertFalse(any("pull" in a or str(cd.BACKUP) in a for a, _ in self.calls))
        self.assertFalse((self.root / "paused").exists())
        self.assertFalse(self.alerts())
        self.manifest = None
        self.failures.add(f"{cd.REGISTRY}/backend:{SHA}")
        with self.assertRaisesRegex(RuntimeError, "unhealthy backend"):
            cd.deploy_tag()
        cd.deploy_tag()
        paused = self.state("paused")
        self.assertEqual((paused["tag"], paused["rollback_status"]), ("v1.1.0", "success"))
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertEqual(len(self.alerts()), 1)
        self.assertFalse((self.root / "release-tag.json").exists())
        self.assert_no_cleanup()

    def test_deploy_tag_abort_after_backup_keeps_one_receipt(self):
        self.seed()
        self.tags = {"v1.1.0": SHA}
        check = cd.check_images

        def verify(path, *, running=False):
            if path.name == "candidate.json" and (self.root / "history.jsonl").exists():
                raise RuntimeError("candidate changed after backup")
            check(path, running=running)

        with patch.object(cd, "check_images", side_effect=verify):
            with self.assertRaisesRegex(RuntimeError, "candidate changed"):
                cd.deploy_tag()
        paused = self.state("paused")
        self.assertEqual([row for row in self.history() if row.get("result") == "aborted"], [paused])
        self.assertEqual((paused["tag"], paused["backup_ref"]), ("v1.1.0", REF))
        self.assertEqual(len(self.alerts()), 1)
        self.assertFalse(self.order())

    def test_deploy_tag_runs_only_on_production(self):
        fcntl = Mock(LOCK_EX=2, LOCK_NB=4)
        with patch.dict(sys.modules, fcntl=fcntl), patch.object(cd, "deploy_tag") as deploy:
            with self.assertRaisesRegex(RuntimeError, "Only production"):
                cd.run_locked("deploy-tag")
            deploy.assert_not_called()
            self.host = "tomari-prod-vm"
            cd.run_locked("deploy-tag")
            deploy.assert_called_once_with()
        for argv, expected in ((["deploy-tag"], {"action": "deploy-tag"}),
                               (["promote", SHA, "--no-rollback"],
                                {"action": "promote", "sha": SHA, "no_rollback": True})):
            with patch.object(sys, "argv", ["staging.py", *argv]), patch.object(cd, "run_locked") as run, \
                    patch.object(cd.signal, "signal"), patch.object(cd.os, "umask"):
                cd.main()
            run.assert_called_once_with(**expected)

    def test_prod_promote_no_rollback_requires_versioned_active_release(self):
        cd.HOST = "tomari-prod-vm"
        self.origin = "https://tomari.id.vn"
        for state in ("missing", "local"):
            if state == "local":
                cd.save(self.root / "active.json", cd.release("local"))
            with self.subTest(state=state), self.assertRaisesRegex(ValueError, "active.json"):
                cd.promote(SHA, no_rollback=True)
        self.assertFalse(any("pre-deploy" in a for a, _ in self.calls))
        self.assertFalse(self.order())
        self.assertFalse((self.root / "previous.json").exists())

    def test_prod_promote_no_rollback_after_operator_migration(self):
        self.host = "tomari-prod-vm"
        self.origin = "https://tomari.id.vn"
        prod = self.root / ".local/state/tomari-prod"
        prod.mkdir(parents=True)
        self.seed(prod)
        self.changed = {LOCAL_BASE: {MIGRATIONS}, OLD: {MIGRATIONS}}
        self.stopped.add("backend")
        with patch.dict(sys.modules, fcntl=Mock(LOCK_EX=2, LOCK_NB=4)):
            cd.run_locked("promote", SHA, no_rollback=True)
        self.assertEqual(json.loads((prod / "active.json").read_text()), cd.release(SHA))
        self.assertFalse((prod / "local-incompatible").exists())
        self.assertFalse(any(LOCAL_BASE in a for a, _ in self.calls))
        self.assertIs(json.loads((prod / "history.jsonl").read_text().splitlines()[-1])["no_rollback"], True)

    def test_promote_rolls_back_failed_backend(self):
        self.seed()
        original = self.live.copy()
        self.failures.add(f"{cd.REGISTRY}/backend:{SHA}")
        with self.assertRaisesRegex(RuntimeError, "unhealthy backend"):
            cd.promote(SHA)
        self.assertEqual(self.live, original)
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertEqual(self.state("paused")["rollback_status"], "success")
        self.assertIs(self.state("paused")["promote"], True)

    def test_promote_rejects_invalid_targets_before_fetch(self):
        for sha in ("local", "latest"):
            with self.subTest(sha=sha), self.assertRaises(ValueError):
                cd.promote(sha)
        self.assertFalse(self.calls)

    def test_promote_without_seed_or_local_images_stops_before_backup(self):
        self.missing.update(self.live.values())
        with self.assertRaisesRegex(RuntimeError, "No such image"):
            cd.promote(SHA)
        self.assertFalse(any("pre-deploy" in a for a, _ in self.calls))
        self.assertFalse(self.order())

    def test_promote_requires_both_commits_before_backup(self):
        self.seed()
        for missing in (SHA, OLD):
            def shallow(*args, **kwargs):
                if args[:2] == ("git", "diff") and missing in args:
                    raise RuntimeError("bad revision")
                return self.command(*args, **kwargs)

            with self.subTest(missing=missing), patch.object(cd, "output", side_effect=shallow):
                with self.assertRaisesRegex(RuntimeError, "bad revision"):
                    cd.promote(SHA)
        self.assertFalse(any("pre-deploy" in a for a, _ in self.calls))
        self.assertFalse(self.order())

    def test_manual_sha_and_missing_registry_image(self):
        self.seed()
        self.missing.add(f"{cd.REGISTRY}/backend:{OLD}")
        cd.update()
        self.assertFalse(self.missing)
        cd.rollback(OLD)
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertEqual(self.order()[-3:], ["frontend", "backend", "ai-service"])
        self.assertEqual([a[a.index("--pull")+1] for a, _ in self.calls if "up" in a][-3:],
                         ["missing"] * 3)

    def test_manual_rollback_pulls_only_missing_image_and_checks_oauth_label(self):
        self.seed()
        self.missing.add(f"{cd.REGISTRY}/frontend:{SHA}")
        cd.rollback(SHA)
        pulls = [args for args, _ in self.calls if "pull" in args]
        self.assertEqual([args[args.index("--policy") + 1] for args in pulls], ["missing"])
        self.assertTrue(any("tomari.google-client-id" in args[-2] for args, _ in self.calls))
        self.assertEqual(self.state("active.json"), cd.release(SHA))

    def test_cached_manual_rollback_with_three_gib_has_no_pull(self):
        self.seed()
        cd.update()
        self.calls.clear()
        self.space = 3 * cd.GIB
        cd.rollback()
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertFalse(any("pull" in args for args, _ in self.calls))

    def test_missing_rollback_image_still_requires_six_gib(self):
        self.seed()
        self.space = 3 * cd.GIB
        self.missing.add(f"{cd.REGISTRY}/backend:{SHA}")
        with self.assertRaisesRegex(RuntimeError, "6 GiB"):
            cd.rollback(SHA)
        self.assertFalse(any("pull" in args for args, _ in self.calls))
        self.assertFalse(self.order())

    def test_one_way_update_with_stopped_backend_still_backs_up(self):
        self.seed()
        self.changed[OLD] = {MIGRATIONS}
        self.stopped.add("backend")
        cd.update(no_rollback=True)
        self.assertFalse(self.stopped)
        self.assertEqual(self.state("active.json"), cd.release(SHA))
        history = (self.root / "history.jsonl").read_text().splitlines()
        self.assertEqual(json.loads(history[-1])["backup_ref"], REF)

    def test_regular_update_still_requires_running_fallback(self):
        self.seed()
        self.stopped.add("backend")
        with self.assertRaisesRegex(RuntimeError, "Running backend"):
            cd.update()
        self.assertFalse(self.order())

    def test_manual_rollback_stops_on_sigterm(self):
        self.seed()
        self.signal_at = "frontend"
        with self.assertRaises(cd.Terminated):
            cd.rollback(SHA)
        self.assertEqual(self.order(), ["frontend"])
        self.assertEqual(self.state("paused")["rollback_status"], "failed")

    def test_manual_rollback_aborted_after_backup_keeps_one_receipt(self):
        self.seed()
        check = cd.check_images

        def verify(path, *, running=False):
            if path.name == "candidate.json" and (self.root / "history.jsonl").exists():
                raise RuntimeError("candidate changed after backup")
            check(path, running=running)

        with patch.object(cd, "check_images", side_effect=verify):
            with self.assertRaisesRegex(RuntimeError, "candidate changed"):
                cd.rollback(SHA)
        history = [json.loads(line) for line in (self.root / "history.jsonl").read_text().splitlines()]
        paused = self.state("paused")
        self.assertEqual([row for row in history if row.get("result") == "aborted"], [paused])
        self.assertEqual(paused["backup_ref"], REF)
        self.assertEqual(paused["rollback_status"], "failed")
        self.assertFalse(self.order())

    def test_first_rollout_signal_restores_all_three(self):
        original = self.live.copy()
        self.signal_at = "backend"
        with self.assertRaisesRegex(RuntimeError, "SIGTERM"):
            cd.update()
        self.assertEqual(self.live, original)
        self.assertEqual(self.order(), ["ai-service", "backend", "frontend", "backend", "ai-service"])
        paused = self.state("paused")
        self.assertEqual(paused["rollback_status"], "success")
        self.assertEqual(paused["backup_ref"], REF)
        self.assertEqual(paused["previous_sha"], "local")
        self.assertIn("SIGTERM", paused["reason"])
        self.assertTrue(paused["timestamp"])
        self.assertEqual(paused["sha"], SHA)

    def test_double_failure_preserves_primary_and_attempts_remaining_services(self):
        self.seed()
        self.failures = {f"{cd.REGISTRY}/backend:{SHA}", f"{cd.REGISTRY}/frontend:{OLD}"}
        with self.assertRaisesRegex(RuntimeError, "unhealthy backend"):
            cd.update()
        paused = self.state("paused")
        self.assertEqual(paused["rollback_status"], "failed")
        self.assertIn("unhealthy frontend", paused["rollback_error"])
        self.assertIn("unhealthy backend", paused["reason"])
        self.assertEqual(self.order()[-3:], ["frontend", "backend", "ai-service"])
        self.assertEqual(self.state("active.json"), cd.release(OLD))

    def test_no_rollback_for_one_way_migration(self):
        self.health_failures = 9
        with self.assertRaisesRegex(RuntimeError, "503"):
            cd.update(no_rollback=True)
        self.assertEqual(self.order(), list(cd.APPS))
        self.assertEqual(self.state("paused")["rollback_status"], "disabled")
        self.assertEqual(self.health_failures, 6)

    def test_no_mutation_when_paused_or_missing_manifest(self):
        self.manifest = "manifest unknown"
        cd.update()
        self.assert_no_cleanup()
        self.assertFalse(any("pull" in a for a, _ in self.calls))
        self.manifest = "permission denied"
        with self.assertRaisesRegex(RuntimeError, "permission denied"):
            cd.update()
        (self.root / "paused").write_text("interrupted")
        self.calls.clear()
        cd.update()
        self.assertFalse(self.calls)

    def test_guarded_paths_and_invalid_preflight(self):
        self.diff = True
        with self.assertRaises(RuntimeError):
            cd.update()
        diff = next(a for a, _ in self.calls if "diff" in a)
        for p in ("docker-compose.yml", "database/content/", ".github/scripts/download_dinov2_base_kd.sh",
                  "backend/src/AgriVision.Infrastructure/Persistence/Migrations"):
            self.assertIn(p, diff)
        self.diff = False
        self.pg = "starting"
        with self.assertRaises(RuntimeError):
            cd.update()
        self.pg = "healthy"
        self.space = 1
        with self.assertRaises(RuntimeError):
            cd.update()
        self.assertFalse(any("pull" in a for a, _ in self.calls))
        self.space = 20 * 1024**3
        self.ports = [5432]
        with self.assertRaises(ValueError):
            cd.update()
        self.ports = []
        self.missing.add("agrivision-frontend:latest")
        with self.assertRaises(RuntimeError):
            cd.update()
        self.missing.clear()
        self.live["backend"] = "drift"
        with self.assertRaises(RuntimeError):
            cd.update()
        self.assertFalse(any(a[0].endswith(".sh") for a, _ in self.calls))
        self.assertFalse(self.order())

    def test_invalid_backup_and_stale_head_fail_closed(self):
        for self.receipt in ["{}", "not JSON", json.dumps(REF).replace(SHA, OLD), json.dumps(dict(REF, sha256="invalid")),
                             json.dumps(dict(REF, object="manual/old.dump.age"))]:
            with self.assertRaises(ValueError):
                cd.update()
        self.receipt = json.dumps(REF)
        self.head = OLD
        with self.assertRaises(RuntimeError):
            cd.update()
        self.assertFalse(self.order())

    def test_lock_contention_is_a_clean_skip(self):
        module = Mock()
        module.LOCK_EX, module.LOCK_NB = 2, 4
        module.flock.side_effect = BlockingIOError
        with patch.dict(sys.modules, fcntl=module), patch.object(cd, "update") as update:
            cd.run_locked("update")
            update.assert_not_called()
            self.assertTrue((self.root / ".local/state/tomari-staging/lock").exists())
            self.host = "tomari-prod-vm"
            cd.run_locked("deploy-tag")
            self.assertFalse(any(a[0] == "git" for a, _ in self.calls))
            self.assert_no_cleanup()


    def test_backup_timeout_and_change_during_backup(self):
        command = self.command

        def fail_backup(*args, **kwargs):
            if args[0] == cd.BACKUP:
                raise RuntimeError("backup timed out")
            return command(*args, **kwargs)

        def advance(*args, **kwargs):
            if args[0] == cd.BACKUP:
                self.head = OLD
            return command(*args, **kwargs)

        with patch.object(cd, "output", side_effect=fail_backup), self.assertRaisesRegex(RuntimeError, "timed out"):
            cd.update()
        with patch.object(cd, "output", side_effect=advance), self.assertRaisesRegex(RuntimeError, "main advanced"):
            cd.update()
        history = (self.root / "history.jsonl").read_text().splitlines()
        self.assertEqual(json.loads(history[-1])["backup_ref"], REF)
        self.assertFalse(self.order())

    def test_check_again_for_low_space_before_backup(self):
        with patch.object(cd.shutil, "disk_usage",
                          side_effect=[Mock(free=self.space), Mock(free=self.space), Mock(free=1)]):
            with self.assertRaisesRegex(RuntimeError, "GiB"):
                cd.update()
        self.assertFalse(any(a[0].endswith(".sh") for a, _ in self.calls))

    def test_proxy_failure_after_retries_rolls_back_registry_images(self):
        self.seed()
        self.health_failures = 3
        with self.assertRaisesRegex(RuntimeError, "503"):
            cd.update()
        self.assertEqual(self.state("paused")["rollback_status"], "success")
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertEqual(self.order(), list(cd.APPS) + list(reversed(cd.APPS)))
        self.assert_no_cleanup()

    def test_active_sha_does_not_pull_again(self):
        cd.update()
        limits = {a[1]: timeout for a, timeout in self.calls if a[0] == "git"}
        self.assertEqual(limits["fetch"], 120)
        self.assertEqual(limits["ls-remote"], 45)
        self.assertEqual([timeout for a, timeout in self.calls if "pull" in a or "pre-deploy" in a],
                         [900, 900])
        self.calls.clear()
        cd.update()
        self.assertFalse(any("pull" in a or "manifest" in a for a, _ in self.calls))
        self.assert_no_cleanup()

    def test_manual_rollback_failure_attempts_all_and_remains_paused(self):
        self.seed()
        self.failures.add(f"{cd.REGISTRY}/frontend:{SHA}")
        with self.assertRaisesRegex(RuntimeError, "frontend"):
            cd.rollback(SHA)
        self.assertEqual(self.order(), list(reversed(cd.APPS)))
        self.assertEqual(self.state("paused")["rollback_status"], "failed")
        self.assertEqual(self.state("active.json"), cd.release(OLD))

    def test_manual_rollback_missing_target_pauses_even_before_replacement(self):
        with self.assertRaises(FileNotFoundError):
            cd.rollback()
        self.assertEqual(self.state("paused")["rollback_status"], "failed")
        self.assertFalse(self.order())

    def test_one_way_migration_blocks_return_to_unversioned_local_images(self):
        self.changed[LOCAL_BASE] = {MIGRATIONS}
        cd.update(no_rollback=True)
        self.assertTrue((self.root / "local-incompatible").exists())
        self.calls.clear()
        with self.assertRaisesRegex(ValueError, "migration"):
            cd.rollback()
        self.assertFalse(self.order())

    def test_manual_rollback_recovers_crashed_backend(self):
        self.seed()
        self.stopped.add("backend")
        cd.rollback(SHA)
        self.assertFalse(self.stopped)
        self.assertEqual(self.state("paused")["backup_ref"], REF)
        self.assertEqual(self.state("active.json"), cd.release(SHA))

    def test_repair_after_failed_rollback_preserves_previous_and_prior_pause(self):
        self.seed()
        cd.save(self.root / "previous.json", cd.release("local"))
        self.failures.add(f"{cd.REGISTRY}/frontend:{SHA}")
        with self.assertRaises(RuntimeError):
            cd.rollback(SHA)
        prior = (self.root / "paused").read_text()
        self.assertEqual(json.loads(prior)["rollback_status"], "failed")
        self.failures.clear()
        cd.rollback(repair=True)
        self.assert_no_cleanup()
        history = [json.loads(row) for row in (self.root / "history.jsonl").read_text().splitlines()]
        self.assertIn(prior, [row.get("prior_pause") for row in history])
        self.assertEqual(self.state("previous.json"), cd.release("local"))
        self.assertEqual(self.state("paused")["rollback_status"], "success")
        self.assertTrue(all(image.endswith(OLD) for image in self.live.values()))

    def test_plain_rollback_still_rejects_active_sha(self):
        self.seed()
        with self.assertRaisesRegex(ValueError, "already active"):
            cd.rollback(OLD)

    def test_explicit_local_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "previous.json"):
            cd.rollback("local")
        self.assertFalse(self.order())

    def test_stopped_tunnel_blocks_manual_rollback(self):
        self.stopped.add("cloudflared")
        with self.assertRaisesRegex(RuntimeError, "Tunnel"):
            cd.rollback(SHA)
        self.assertFalse(self.order())

    def test_wrong_host_rejected_before_update(self):
        self.host = "other"
        with patch.dict(sys.modules, fcntl=Mock(LOCK_EX=2, LOCK_NB=4)), patch.object(Path, "mkdir") as mkdir:
            with self.assertRaisesRegex(RuntimeError, "Unexpected host"):
                cd.run_locked("update")
            mkdir.assert_not_called()

    def test_non_schema_changes_in_previous_release_allow_automatic_fallback(self):
        self.seed()
        self.changed[OLD] = {"docker-compose.yml", "database/content/"}
        self.failures.add(f"{cd.REGISTRY}/backend:{SHA}")
        with self.assertRaisesRegex(RuntimeError, "unhealthy backend"):
            cd.update()
        self.assertEqual(self.state("paused")["rollback_status"], "success")
        self.assertFalse((self.root / "local-incompatible").exists())

    def test_previous_release_migration_blocks_auto_rollback(self):
        self.seed()
        self.changed[OLD] = {MIGRATIONS}
        with self.assertRaisesRegex(RuntimeError, "migration"):
            cd.update()
        self.assertFalse(self.order())

    def test_first_update_checks_local_migrations_before_rollout(self):
        self.changed[LOCAL_BASE] = {MIGRATIONS}
        with self.assertRaisesRegex(RuntimeError, "migration"):
            cd.update()
        self.assertFalse(self.order())

    def test_no_rollback_without_schema_change_keeps_local_compatible(self):
        cd.save(self.root / "local-images.json", {app: image_id(ref) for app, ref in self.live.items()})
        self.changed[LOCAL_BASE] = {"docker-compose.yml"}
        cd.update(no_rollback=True)
        self.assertFalse((self.root / "local-incompatible").exists())
        cd.rollback()
        self.assertEqual(self.state("active.json"), cd.release("local"))

    def test_first_failed_update_can_repair_verified_local_images(self):
        original = self.live.copy()
        self.failures.update({f"{cd.REGISTRY}/backend:{SHA}", original["backend"]})
        with self.assertRaises(RuntimeError):
            cd.update()
        self.assertEqual(self.state("paused")["rollback_status"], "failed")
        self.assertFalse((self.root / "active.json").exists())
        self.failures.clear()
        self.stopped.add("frontend")
        cd.rollback(repair=True)
        self.assertFalse(self.stopped)
        self.assertEqual(self.live, original)
        self.assertEqual(self.state("active.json"), cd.release("local"))

    def test_repair_still_rejects_migration_drift(self):
        self.seed()
        self.changed[OLD] = {MIGRATIONS}
        with self.assertRaisesRegex(RuntimeError, "migration"):
            cd.rollback(repair=True)
        self.assertFalse(self.order())

    def test_failed_activation_pause_matches_final_history_event(self):
        self.failures.add(f"{cd.REGISTRY}/backend:{SHA}")
        with patch.object(cd, "now", side_effect=map(str, range(100))), self.assertRaises(RuntimeError):
            cd.update()
        last = json.loads((self.root / "history.jsonl").read_text().splitlines()[-1])
        self.assertEqual(last["result"], "failed")
        self.assertEqual(self.state("paused"), last)

    def test_cross_environment_origins_stop_before_backup(self):
        self.seed()
        for host, origin in [("tomari-prod-vm", "https://staging.tomari.id.vn"),
                             ("tomari-staging-vm", "https://tomari.id.vn")]:
            cd.HOST, self.origin = host, origin
            with self.subTest(host=host), self.assertRaisesRegex(ValueError, "backend"):
                cd.promote(SHA)
        self.assertFalse(any("pre-deploy" in a for a, _ in self.calls))
        self.assertFalse(self.order())

    def test_oauth_mismatch_stops_before_rollout(self):
        command = self.command
        def changed_id(*args, **kwargs):
            return "other" if "Labels" in str(args) else command(*args, **kwargs)

        with patch.object(cd, "output", side_effect=changed_id), self.assertRaisesRegex(ValueError, "OAuth"):
            cd.update()
        self.assertFalse(self.order())

    def test_sigterm_after_frontend_replacement_restores_active_registry_release(self):
        self.seed()
        self.signal_at = "frontend"
        with self.assertRaises(cd.Terminated):
            cd.update()
        self.assertEqual(self.state("active.json"), cd.release(OLD))
        self.assertEqual(self.order()[-3:], ["frontend", "backend", "ai-service"])

    def test_local_rollback_requires_original_image_ids(self):
        cd.update()
        original = self.command

        def retagged(*args, **kwargs):
            if args[-1] == "agrivision-backend:latest":
                return "different-build"
            return original(*args, **kwargs)

        self.calls.clear()
        with patch.object(cd, "output", side_effect=retagged), self.assertRaisesRegex(RuntimeError, "retagged"):
            cd.rollback()
        self.assertFalse(self.order())

    def test_postgres_guard_rejects_unhealthy_container_before_pull(self):
        self.pg = "unhealthy"
        with self.assertRaisesRegex(RuntimeError, "PostgreSQL"):
            cd.update()
        self.assertFalse(any("pull" in args for args, _ in self.calls))


class BackupTests(unittest.TestCase):
    def test_shell_validates_before_encrypt_and_verifies_remote_bytes(self):
        # Run the actual Bash pipeline with simulated container, age and R2 boundaries.
        bash = "bash"
        if sys.platform == "win32":
            git = cd.shutil.which("git")
            bash = str(Path(git).parents[1] / "bin/bash.exe")
        script = Path(__file__).with_name("backup-postgres.sh").read_text()
        harness = r"""
set -eu
export HOME="$PWD"
unset POSTGRES_USER POSTGRES_DB
mkdir -p agrivision .config/tomari-backup
if [[ "$mode" != missing ]]; then echo fixture > .config/tomari-backup/pgpass; fi
if [[ "$mode" == custom ]]; then touch agrivision/docker-compose.security.local.yml; fi
hostname() {
    case "$mode" in
        prod) echo tomari-prod-vm ;;
        unknown-host) echo other-vm ;;
        *) echo tomari-staging-vm ;;
    esac
}
docker() {
    if [[ "$mode" == custom && " $* " != *" -f docker-compose.security.local.yml "* ]]; then return 4; fi
    if [[ " $* " == *" postgres sh -ec "* ]]; then
        [[ "$mode" != custom ]] || export POSTGRES_USER="test user" POSTGRES_DB="test db"
        mode="$mode" sh -ec 'pg_dump() {
            test "$PGREQUIREAUTH" = scram-sha-256
            test "$(cat "$PGPASSFILE")" = fixture
            if [ "$mode" = term ]; then echo "$PGPASSFILE" > "$HOME/passfile"; kill -TERM $$; fi
            printf "%s\n" "$@" > "$HOME/args"
        }; '"${!#}"
    elif [[ " $* " != *" pg_dump "* && " $* " != *" pg_restore --list "* ]]; then
        return 3
    fi
    if [[ " $* " == *" pg_dump "* ]]; then
        if [[ "$mode" == header ]]; then printf BAD; else printf PGDMPdata; fi
        [[ "$mode" != dump ]]
    elif [[ " $* " == *" pg_restore --list "* ]]; then
        cat >/dev/null
        [[ "$mode" != list ]]
    else
        return 3
    fi
}
age() {
    touch "$HOME/encrypt"
    [[ "$mode" != age ]] || return 1
    printf encrypted > "$4"
}
rclone() {
    if [[ " $* " == *" copyto "* ]]; then
        printf '%s\n' "${!#}" > "$HOME/remote"
        touch "$HOME/upload"
        [[ "$mode" != upload ]]
    elif [[ "$mode" == corrupt ]]; then
        printf corrupted
    else
        printf encrypted
        [[ "$mode" != readback ]]
    fi
}
"""
        for mode in ("ok", "custom", "prod", "unknown-host", "missing", "header", "dump", "list", "age", "upload", "corrupt", "readback", "term"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                result = subprocess.run([bash, "--noprofile", "--norc", "-s", "--", "pre-deploy", SHA],
                                        cwd=root, input=f"mode={mode}\n" + harness + script,
                                        capture_output=True, text=True, timeout=20)
                self.assertEqual(result.returncode == 0, mode in ("ok", "custom", "prod"), result.stderr)
                if mode == "unknown-host":
                    self.assertEqual(result.returncode, 2)
                self.assertFalse(list(root.rglob("dump.*")))
                self.assertEqual((root / "encrypt").exists(), mode not in ("unknown-host", "missing", "header", "dump", "list", "term"))
                if mode == "term":
                    # The passfile path is from the simulated container's /tmp.
                    self.assertFalse(Path((root / "passfile").read_text().strip()).exists())
                self.assertEqual((root / "upload").exists(), mode in ("ok", "custom", "prod", "upload", "corrupt", "readback"))
                if mode in ("ok", "custom", "prod"):
                    self.assertEqual((root / "args").read_text().splitlines(),
                                     ["-w", "-h", "postgres", "-U", "tomari_backup", "-d", "agrivision_db", "-Fc"])
                    expected_bucket = (
                        "r2-prod:agrivision-backups-prod"
                        if mode == "prod"
                        else "r2-staging:agrivision-backups-staging"
                    )
                    self.assertTrue((root / "remote").read_text().strip().startswith(f"{expected_bucket}/pre-deploy/{SHA}"))
                    with patch.object(cd, "output", return_value=result.stdout):
                        self.assertTrue(cd.backup(SHA)["object"].startswith("pre-deploy/" + SHA))
                else:
                    self.assertEqual(result.stdout, "")

    @unittest.skipUnless(sys.platform.startswith("linux"), "POSIX flock")
    def test_cleanup_requires_private_passfile_and_deploy_lock(self):
        for host, state in [("tomari-staging-vm", "tomari-staging"), ("tomari-prod-vm", "tomari-prod"),
                            ("other", None)]:
            with self.subTest(host=host):
                self.check_cleanup(host, state)

    def check_cleanup(self, host, state):
        import fcntl

        script = Path(__file__).with_name("expire-images-staging.sh").read_text()

        harness = r"""
export HOME="$PWD"
expected="$HOME/.local/state/$2"
mkdir -p agrivision .config/tomari-cleanup "$expected"
touch agrivision/docker-compose.security.local.yml "$expected/active.json"
vm=$1
hostname() { echo "$vm"; }
docker() {
    [[ " $* " == *" -f docker-compose.security.local.yml -f $expected/active.json run --rm --no-deps --pull never -T --entrypoint sh backend -ec "* ]] || return 3
    sh -ec 'dotnet() {
        test "$1 $2" = "AgriVision.API.dll --expire-images"
        case "$ConnectionStrings__DefaultConnection" in
            "Host=postgres;Database=agrivision_db;Username=tomari_cleanup;Passfile="*) ;;
            *) exit 4 ;;
        esac
        test "$(cat "${ConnectionStrings__DefaultConnection##*Passfile=}")" = fixture
        touch "$HOME/ran"
    }; '"${!#}"
}

"""
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            def run():
                return subprocess.run(["bash", "-c", harness + script, "cleanup", host, state or "other"],
                                      cwd=root, capture_output=True)

            if state is None:
                self.assertEqual(run().returncode, 2)
                self.assertFalse(list(root.rglob("lock")))
                return
            self.assertNotEqual(run().returncode, 0)
            self.assertFalse((root / "ran").exists())
            (root / ".config/tomari-cleanup/pgpass").write_text("fixture")
            with (root / ".local/state" / state / "lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                self.assertEqual(run().returncode, 0)
                self.assertFalse((root / "ran").exists())
            self.assertEqual(run().returncode, 0)
            self.assertTrue((root / "ran").exists())

    def test_command_has_no_terminal_input(self):
        with patch.object(subprocess, "Popen") as popen:
            proc = popen.return_value.__enter__.return_value
            proc.communicate.return_value = ("ok", "")
            proc.returncode = 0
            self.assertEqual(cd.output("test"), "ok")
            self.assertEqual(popen.call_args.kwargs.get("stdin"), subprocess.DEVNULL)

    def test_second_interrupt_kills_process_group(self):
        with patch.object(subprocess, "Popen") as popen, \
                patch.object(os, "killpg", create=True) as killpg, \
                patch.object(signal, "SIGKILL", 9, create=True):
            proc = popen.return_value.__enter__.return_value
            proc.communicate.side_effect = [KeyboardInterrupt("first"), KeyboardInterrupt("second")]
            with self.assertRaisesRegex(KeyboardInterrupt, "second"):
                cd.output("test")
            self.assertEqual(killpg.call_args_list, [call(proc.pid, signal.SIGTERM), call(proc.pid, 9)])

    def test_second_sigterm_during_cleanup_kills_process_group(self):
        with patch.object(subprocess, "Popen") as popen, \
                patch.object(os, "killpg", create=True) as killpg, \
                patch.object(signal, "SIGKILL", 9, create=True):
            proc = popen.return_value.__enter__.return_value
            proc.communicate.side_effect = [cd.Terminated("first"), cd.Terminated("second")]
            with self.assertRaises(cd.Terminated):
                cd.output("test")
            self.assertEqual(killpg.call_args_list, [call(proc.pid, signal.SIGTERM), call(proc.pid, 9)])

    @unittest.skipUnless(sys.platform.startswith("linux"), "POSIX process groups")
    def test_command_timeout(self):
        with self.assertRaisesRegex(RuntimeError, "timed out"):
            cd.output(sys.executable, "-c", "import time; time.sleep(10)", timeout=0.2)
