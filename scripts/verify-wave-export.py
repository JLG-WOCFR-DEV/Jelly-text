"""Inspect the real browser ZIP; retain its manifest and first/last PNG, not a huge duplicate archive."""
import hashlib
import json
import sys
from pathlib import Path
from zipfile import ZipFile

if len(sys.argv) < 2: raise SystemExit('Dossier de recette requis')
folder = Path(sys.argv[1])
archive = folder / "water-export.zip"
raw = archive.read_bytes()
with ZipFile(archive) as zipped:
    assert zipped.testzip() is None
    frames = sorted(name for name in zipped.namelist() if name.endswith(".png"))
    assert len(frames) >= 60
    manifest_name = next(name for name in zipped.namelist() if name.endswith(".json"))
    manifest = json.loads(zipped.read(manifest_name))
    for tag, name in [("first", frames[0]), ("last", frames[-1])]:
        data = zipped.read(name)
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        (folder / f"export-{tag}.png").write_bytes(data)
    (folder / "export-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
report = {"frames": len(frames), "archiveBytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(), "crc": "all entries valid"}
(folder / "export-verification.json").write_text(json.dumps(report, indent=2) + "\n")
archive.unlink()
print(json.dumps(report))
