"""Stage precisely the expected packages for v0.1.0; reject missing/duplicate assets."""
import hashlib
import pathlib
import shutil
import sys
import zipfile

VERSION = "0.1.0"
SOURCE, DEST = map(pathlib.Path, sys.argv[1:])
ROOT = pathlib.Path(__file__).resolve().parent.parent
DEST.mkdir(parents=True, exist_ok=False)
BUNDLES = {
    "windows-x64": ("exe", "msi"),
    "linux-x64": ("deb", "rpm", "AppImage"),
    "macos-arm64": ("dmg",),
    "macos-x64": ("dmg",),
}
for platform, extensions in BUNDLES.items():
    folder = SOURCE / f"svg-studio-{platform}"
    for extension in extensions:
        files = [p for p in folder.rglob(f"*.{extension}") if p.is_file()]
        if len(files) != 1 or files[0].stat().st_size == 0:
            raise ValueError(f"Expected one nonempty {platform} .{extension} package: {files}")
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
with (DEST / "SHA256SUMS.txt").open("w", newline="\n") as sums:
    for p in sorted(DEST.iterdir()):
        if p.name == "SHA256SUMS.txt":
            continue
        with p.open("rb") as f:
            sha = hashlib.file_digest(f, "sha256").hexdigest()
        sums.write(f"{sha}  {p.name}\n")
