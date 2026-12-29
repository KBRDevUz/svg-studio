"""Regression tests for artifact selection, checksums, provenance and CI reuse."""
import hashlib
import importlib.util
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("verify_release_ci", ROOT / "scripts/verify-release-ci.py")
VERIFY = importlib.util.module_from_spec(SPEC)
sys.dont_write_bytecode = True
SPEC.loader.exec_module(VERIFY)
PACKAGES = {
    "windows-x64": ["SVG Studio_0.1.0_x64-setup.exe", "SVG Studio_0.1.0_x64_en-US.msi"],
    "linux-x64": ["SVG Studio_0.1.0_amd64.deb", "SVG Studio-0.1.0-1.x86_64.rpm", "SVG Studio_0.1.0_amd64.AppImage"],
    "macos-arm64": ["SVG Studio_0.1.0_aarch64.dmg"],
    "macos-x64": ["SVG Studio_0.1.0_x64.dmg"],
}

class ReleaseTests(unittest.TestCase):
    def fixture(self, root):
        source = root / "input"
        for platform, names in PACKAGES.items():
            folder = source / f"svg-studio-{platform}"
            folder.mkdir(parents=True)
            for name in names:
                (folder / name).write_bytes(("synthetic test only " + name).encode())
        # The original release failed because helper AppImages were considered
        # application packages. Include both names observed in the failed run.
        helpers = source / "svg-studio-linux-x64/tools"
        helpers.mkdir()
        for name in ["linuxdeploy-07333c6-x86_64.AppImage", "linuxdeploy-plugin-appimage.AppImage"]:
            (helpers / name).write_bytes(b"helper; never included")
        web = source / "svg-studio-web"
        (web / "assets").mkdir(parents=True)
        for name in ["index.html", "manifest.webmanifest", "sw.js", "logo-512.png", "assets/test.js"]:
            (web / name).write_bytes(b"synthetic web fixture")
        return source

    def assemble(self, root, source):
        dest = root / "output"
        env = dict(os.environ)
        for key in ("GITHUB_SHA", "GITHUB_RUN_ID", "TESTED_COMMIT", "TESTED_RUN"):
            env.pop(key, None)
        result = subprocess.run([sys.executable, str(ROOT / "scripts/assemble-release.py"), str(source), str(dest)], capture_output=True, text=True, env=env)
        return result, dest

    def test_select_only_real_bundle_names_and_include_source(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            outcome, dest = self.assemble(root, self.fixture(root))
            self.assertEqual(outcome.returncode, 0, outcome.stderr)
            self.assertEqual(len(list(dest.iterdir())), 12)
            self.assertEqual(len(list(dest.glob("*.AppImage"))), 1)
            self.assertIn(b"SVG Studio_0.1.0_amd64.AppImage", next(dest.glob("*.AppImage")).read_bytes())
            self.assertTrue((dest / "SVG-Studio-0.1.0-windows-x64-setup.exe").exists())
            manifest = json.loads((dest / "RELEASE-PROVENANCE.json").read_text())
            self.assertEqual(manifest["sourceCommit"], subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip())
            with zipfile.ZipFile(dest / "SVG-Studio-0.1.0-source.zip") as z:
                self.assertIn("SVG-Studio-0.1.0-source/LICENSE", z.namelist())
            with zipfile.ZipFile(dest / "SVG-Studio-0.1.0-web.zip") as z:
                self.assertIn("index.html", z.namelist())
            sums = {}
            for line in (dest / "SHA256SUMS.txt").read_text().splitlines():
                digest, name = line.split("  ", 1)
                sums[name] = digest
            self.assertEqual(set(sums), {p.name for p in dest.iterdir()} - {"SHA256SUMS.txt"})
            for name, digest in sums.items():
                self.assertEqual(hashlib.sha256((dest / name).read_bytes()).hexdigest(), digest)

    def test_missing_duplicate_or_empty_bundle_rejected(self):
        for mode in ("missing", "duplicate", "empty"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = pathlib.Path(directory)
                source = self.fixture(root)
                folder = source / "svg-studio-macos-arm64"
                dmg = next(folder.glob("*.dmg"))
                if mode == "missing":
                    dmg.unlink()
                elif mode == "empty":
                    dmg.write_bytes(b"")
                else:
                    (folder / "duplicate").mkdir()
                    (folder / "duplicate" / dmg.name).write_bytes(b"duplicate")
                result, _ = self.assemble(root, source)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Expected one nonempty macos-arm64", result.stderr)

    def test_publish_allows_reused_ci_but_requires_verified_assembly(self):
        workflow = (ROOT / ".github/workflows/release.yml").read_text()
        publish = workflow.split("\n  publish:\n", 1)[1]
        self.assertIn("if: always() && needs.authorize.result == 'success' && needs.assemble.result == 'success'", publish)
        self.assertIn("needs: [authorize, assemble]", publish)
    def test_reuse_requires_exact_source_success_and_all_artifacts(self):
        sha = "a" * 40
        repo = "KBRDevUz/svg-studio"
        run = {"id": 42, "head_sha": sha, "repository": {"full_name": repo},
               "event": "pull_request", "path": ".github/workflows/ci.yml",
               "status": "completed", "conclusion": "success"}
        jobs = {"jobs": [{"name": name, "status": "completed", "conclusion": "success"} for name in VERIFY.JOBS]}
        artifacts = {"artifacts": [{"id": i, "name": name, "expired": False, "size_in_bytes": 1024, "digest": "sha256:" + "b" * 64,
                 "workflow_run": {"id": 42, "head_sha": sha}} for i, name in enumerate(VERIFY.ARTIFACTS, 1)]}
        self.assertEqual(len(VERIFY.verify(run, jobs, artifacts, repo, 42, [".github/workflows/release.yml"])), 5)
        with self.assertRaisesRegex(ValueError, "Application source changed"):
            VERIFY.verify(run, jobs, artifacts, repo, 42, ["frontend/src/App.tsx"])
        with self.assertRaisesRegex(ValueError, "Not the designated"):
            VERIFY.verify({**run, "path": "untrusted.yml"}, jobs, artifacts, repo, 42, [])
        with self.assertRaisesRegex(ValueError, "CI did not finish"):
            VERIFY.verify({**run, "conclusion": "cancelled"}, jobs, artifacts, repo, 42, [])
        with self.assertRaisesRegex(ValueError, "Not all CI jobs passed"):
            VERIFY.verify(run, {"jobs": [{**jobs["jobs"][0], "conclusion": "failure"}, *jobs["jobs"][1:]]}, artifacts, repo, 42, [])
        with self.assertRaisesRegex(ValueError, "Unexpected/missing artifacts"):
            VERIFY.verify(run, jobs, {"artifacts": artifacts["artifacts"][:-1]}, repo, 42, [])
        with self.assertRaisesRegex(ValueError, "not tied"):
            VERIFY.verify(run, jobs, {"artifacts": [{**artifacts["artifacts"][0], "workflow_run": {"id": 43, "head_sha": sha}}, *artifacts["artifacts"][1:]]}, repo, 42, [])

if __name__ == "__main__":
    unittest.main(verbosity=2)
