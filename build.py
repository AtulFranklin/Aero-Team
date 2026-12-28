#!/usr/bin/env python3
"""Builds index.html from source/ (defaults to --min when no flags provided)."""
import os
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:] or ['--min']
sys.exit(subprocess.call([sys.executable, os.path.join(here, 'source', 'build.py'), *args]))
