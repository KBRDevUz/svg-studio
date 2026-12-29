"""Stage precisely the expected packages for v0.1.0; reject missing/duplicate assets."""
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import zipfile

VERSION = "0.1.0"
SOURCE, DEST = map(pathlib.Path, sys.argv[1:])
ROOT = pathlib.Path(__file__).resolve().parent.parent
DEST.mkdir(parents=True, exist_ok=False)
BUNDLES = {
    "windows-x64": {
        "exe": f"SVG Studio_{VERSION}_x64-setup.exe",
        "msi": f"SVG Studio_{VERSION}_x64_en-US.msi",
    },
    "linux-x64": {
        "deb": f"SVG Studio_{VERSION}_amd64.deb",
        "rpm": f"SVG Studio-{VERSION}-1.x86_64.rpm",
        "AppImage": f"SVG Studio_{VERSION}_amd64.AppImage",
    },
    "macos-arm64": {"dmg": f"SVG Studio_{VERSION}_aarch64.dmg"},
    "macos-x64": {"dmg": f"SVG Studio_{VERSION}_x64.dmg"},
}
for platform, packages in BUNDLES.items():
    folder = SOURCE / f"svg-studio-{platform}"
    for extension, original_name in packages.items():
        # Tauri may cache linuxdeploy AppImages under bundle/appimage/tools.
        # Select the exact versioned application bundle, never helper tools.
        files = [p for p in folder.rglob(original_name) if p.is_file() and p.name == original_name]
        if len(files) != 1 or files[0].stat().st_size == 0:
            raise ValueError(f"Expected one nonempty {platform} {original_name} package: {files}")
        suffix = "-setup" if platform == "windows-x64" and extension == "exe" else ""
        shutil.copyfile(files[0], DEST / f"SVG-Studio-{VERSION}-{platform}{suffix}.{extension}")

web = SOURCE / "svg-studio-web"
for essential in ("index.html", "manifest.webmanifest", "sw.js", "logo-512.png"):
    if not (web / essential).is_file():
        raise ValueError(f"Missing web asset: {essential}")
if not list((web / "assets").glob("*.js")):
    raise ValueError("Missing web scripts")
with zipfile.ZipFile(DEST / f"SVG-Studio-{VERSION}-web.zip", "w", zipfile.ZIP_DEFLATED) as archive:
    for p in sorted(web.rglob("*")):
        if p.is_file():
            archive.write(p, p.relative_to(web))
    archive.write(ROOT / "LICENSE", "LICENSE")
    archive.write(ROOT / "docs/release-0.1.0.md", "RELEASE-NOTES.md")

shutil.copyfile(ROOT / "LICENSE", DEST / "LICENSE.txt")
# Archive the exact tagged source, not working-tree/generated binaries.
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
expected_revision = os.getenv("GITHUB_SHA")
if expected_revision and revision != expected_revision:
    raise ValueError("Checkout does not match the authorized release commit")
subprocess.run(
    ["git", "archive", "--format=zip", f"--prefix=SVG-Studio-{VERSION}-source/",
     f"--output={DEST.resolve() / f'SVG-Studio-{VERSION}-source.zip'}", revision],
    cwd=ROOT, check=True,
)
(DEST / "RELEASE-PROVENANCE.json").write_text(
    json.dumps({
        "version": VERSION,
        "sourceCommit": revision,
        "testedCommit": os.getenv("TESTED_COMMIT", revision),
        "ciRun": os.getenv("TESTED_RUN", os.getenv("GITHUB_RUN_ID")),
        "releaseRun": os.getenv("GITHUB_RUN_ID"),
    }, indent=2) + "\n",
    encoding="utf-8",
)
with (DEST / "SHA256SUMS.txt").open("w", newline="\n") as sums:
    for p in sorted(DEST.iterdir()):
        if p.name == "SHA256SUMS.txt":
            continue
        with p.open("rb") as f:
            sha = hashlib.file_digest(f, "sha256").hexdigest()
        sums.write(f"{sha}  {p.name}\n")

