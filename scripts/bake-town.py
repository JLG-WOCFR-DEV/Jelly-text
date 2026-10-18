"""Compatibility entry point: the shared baker defaults to town."""
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).with_name("bake-decor.py")), run_name="__main__")
