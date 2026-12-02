"""Dataset exploration: class balance, image sizes, corrupt files, duplicate hashes.

    python -m training.explore_dataset /data/chest_xray
"""
import hashlib
import sys
from collections import Counter
from pathlib import Path

import cv2

EXTS = {".jpg", ".jpeg", ".png"}


def main(root: Path):
    counts, sizes, bad, hashes, dupes = Counter(), Counter(), [], {}, []
    for cls in sorted(d for d in root.iterdir() if d.is_dir()):
        for p in cls.rglob("*"):
            if p.suffix.lower() not in EXTS:
                continue
            im = cv2.imread(str(p), cv2.IMREAD_GRAYSCALE)
            if im is None:
                bad.append(p)
                continue
            counts[cls.name] += 1
            sizes[f"{im.shape[1]}x{im.shape[0]}"] += 1
            h = hashlib.md5(p.read_bytes()).hexdigest()
            if h in hashes:
                dupes.append((p, hashes[h]))
            hashes[h] = p
    print("Class counts:", dict(counts))
    print("Most common sizes:", sizes.most_common(5))
    print(f"Corrupt files: {len(bad)}  Exact duplicates: {len(dupes)} (duplicates across splits cause leakage)")
    tot = sum(counts.values())
    for c, n in counts.items():
        print(f"  {c:20s} {n:7d}  {100 * n / max(tot, 1):5.1f}%")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
