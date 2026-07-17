#!/usr/bin/env python3
"""Backward-compatible wrapper → scripts/extract_uke.py --preset photograph """

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
cli = ROOT / "scripts" / "extract_uke.py"

raise SystemExit(subprocess.call([sys.executable, str(cli), "--preset", "photograph", *sys.argv[1:]]))
