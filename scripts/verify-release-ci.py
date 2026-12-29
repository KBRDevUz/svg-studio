"""Verify a completed CI run for the same application source, before reusing artifacts."""
import json
import os
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path.cwd()
JOBS = {
    "web",
    "rust-core",
    "desktop (windows-2025, windows-x64, nsis,msi)",
    "desktop (ubuntu-22.04, linux-x64, deb,rpm,appimage)",
    "desktop (macos-15, macos-arm64, dmg)",
    "desktop (macos-15-intel, macos-x64, dmg)",
}
ARTIFACTS = {
    "svg-studio-web",
    "svg-studio-windows-x64",
    "svg-studio-linux-x64",
    "svg-studio-macos-arm64",
    "svg-studio-macos-x64",
}
# The candidate may change only release machinery/notes, never the built editor,
# dependency locks, Tauri config, CI checks or any native/runtime source.
RELEASE_ONLY = {
    ".github/workflows/release.yml",
    ".github/workflows/release-recovery.yml",
    "scripts/assemble-release.py",
    "scripts/verify-release-ci.py",
    "scripts/test-release.py",
    "docs/release-0.1.0.md",
}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def git(*args):
    return subprocess.check_output(["git", *args], cwd=HERE, text=True).strip()

def verify(run, jobs, artifacts, repository, run_id, changes):
    sha = run.get("head_sha", "")
    require(re.fullmatch(r"[0-9a-f]{40}", sha), "Invalid candidate SHA")
    require(run.get("id") == run_id and run.get("repository", {}).get("full_name", "").lower() == repository.lower(), "CI run belongs to a different repository")
    require(run.get("path") == ".github/workflows/ci.yml" and run.get("event") in {"pull_request", "workflow_dispatch"}, "Not the designated standalone CI workflow")
    require(run.get("status") == "completed" and run.get("conclusion") == "success", "CI did not finish successfully")
    require(set(changes) <= RELEASE_ONLY, f"Application source changed after testing: {set(changes) - RELEASE_ONLY}")
    entries = jobs["jobs"]
    require(len(entries) == len(JOBS) and {j["name"] for j in entries} == JOBS, "Unexpected/missing CI jobs")
    require(all(j["status"] == "completed" and j["conclusion"] == "success" for j in entries), "Not all CI jobs passed")
    entries = artifacts["artifacts"]
    require(len(entries) == len(ARTIFACTS) and {a["name"] for a in entries} == ARTIFACTS, "Unexpected/missing artifacts")
    result = []
    for a in sorted(entries, key=lambda a: a["name"]):
        link = a.get("workflow_run") or {}
        require(link.get("id") == run_id and link.get("head_sha") == sha, "Artifact is not tied to the tested source")
        require(a.get("expired") is False and a.get("size_in_bytes", 0) > 0, "Expired or empty artifact")
        digest = a.get("digest") or ""
        require(re.fullmatch(r"sha256:[0-9a-f]{64}", digest), "Artifact is missing a SHA-256 digest")
        require(type(a.get("id")) is int and a["id"] > 0, "Invalid artifact identifier")
        result.append((a["name"], a["id"], digest.removeprefix("sha256:")))
    return result

def main():
    run_id = int(sys.argv[1])
    run, jobs, artifacts = [json.loads(pathlib.Path(p).read_text()) for p in sys.argv[2:5]]
    sha = run["head_sha"]
    require(re.fullmatch(r"[0-9a-f]{40}", sha), "Invalid candidate SHA")
    require(subprocess.run(["git", "merge-base", "--is-ancestor", sha, "HEAD"], cwd=HERE).returncode == 0, "Tested commit is not an ancestor of the release")
    changes = git("diff", "--name-only", sha, "HEAD").splitlines()
    result = verify(run, jobs, artifacts, os.environ["GITHUB_REPOSITORY"], run_id, changes)
    for name, artifact_id, digest in result:
        print(name, artifact_id, digest, sep="\t")

if __name__ == "__main__":
    main()
