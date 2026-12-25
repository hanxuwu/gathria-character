#!/usr/bin/env python3
from lib.kling_collection_overviews_v2 import run_overviews

if __name__ == "__main__":
    run_overviews("kling-studio-32", "gathria-studio",
                  "scripts/present-kling-studio-32-overviews.py", "Kling 风格系列",
                  group_size=8, columns=4)
