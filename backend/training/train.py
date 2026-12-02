"""Train, evaluate and export a model for ONE specialty.

Dataset layout (ImageFolder style):
    <data_dir>/<class_name>/*.png|jpg

Optional patient-level splitting: pass --patient-regex with ONE capture group that extracts the
patient id from the filename (e.g. '^(patient\\d+)_'). Splitting is then done with GroupShuffleSplit so no
patient appears in more than one of train/val/test. If you omit it, the script WARNS that leakage cannot
be ruled out - do not report such metrics as clinically meaningful.

Usage:
    python -m training.train --specialty pneumonia --data-dir /data/chest_xray \
        --arch efficientnet_b0 --epochs 15 --dataset-name "Kermany Chest X-Ray (CC BY 4.0)"

Outputs (read by the API):
    models/<specialty>/model.pt     state_dict
    models/<specialty>/meta.json    classes, arch, version, input size, normalization, REAL test metrics
    models/<specialty>/eval/        confusion_matrix.png, roc.png (if applicable), report.txt
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix,
                             precision_recall_fscore_support, roc_auc_score)
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.ai.models import SUPPORTED, build_model  # noqa: E402
from app.ai.preprocess import IMAGENET_MEAN, IMAGENET_STD  # noqa: E402

EXTS = {".jpg", ".jpeg", ".png"}


def scan_dataset(data_dir: Path):
    classes = sorted(d.name for d in data_dir.iterdir() if d.is_dir())
    if len(classes) < 2:
        raise SystemExit(f"Need >=2 class folders in {data_dir}, found {classes}")
    paths, labels = [], []
    for ci, c in enumerate(classes):
        for p in sorted((data_dir / c).rglob("*")):
            if p.suffix.lower() in EXTS:
                paths.append(p)
                labels.append(ci)
    return classes, paths, np.array(labels)


def clean(paths, labels, min_side=64):
    """Drop unreadable / tiny / blank images."""
    keep = []
    for i, p in enumerate(paths):
        im = cv2.imread(str(p), cv2.IMREAD_GRAYSCALE)
        if im is None or min(im.shape) < min_side or im.std() < 1.0:
            continue
        keep.append(i)
    dropped = len(paths) - len(keep)
    if dropped:
        print(f"[clean] dropped {dropped} unreadable/tiny/blank images")
    return [paths[i] for i in keep], labels[keep]


def split(paths, labels, patient_regex, seed):
    idx = np.arange(len(paths))
    if patient_regex:
        rx = re.compile(patient_regex)
        groups = []
        for p in paths:
            m = rx.search(p.name)
            if not m:
                raise SystemExit(f"patient regex did not match filename: {p.name}")
            groups.append(m.group(1))
        groups = np.array(groups)
        gss = GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=seed)
        tr, rest = next(gss.split(idx, labels, groups))
        gss2 = GroupShuffleSplit(n_splits=1, test_size=0.50, random_state=seed)
        va_i, te_i = next(gss2.split(rest, labels[rest], groups[rest]))
        va, te = rest[va_i], rest[te_i]
        assert not (set(groups[tr]) & set(groups[va]) or set(groups[tr]) & set(groups[te]) or set(groups[va]) & set(groups[te]))
        print(f"[split] patient-level: {len(set(groups[tr]))}/{len(set(groups[va]))}/{len(set(groups[te]))} patients")
    else:
        print("[split] WARNING: no --patient-regex given. Patient-level separation NOT guaranteed; "
              "images from one patient may leak across splits. Do not treat metrics as clinical evidence.")
        tr, rest = train_test_split(idx, test_size=0.30, stratify=labels, random_state=seed)
        va, te = train_test_split(rest, test_size=0.50, stratify=labels[rest], random_state=seed)
    return tr, va, te


class DS(Dataset):
    def __init__(self, paths, labels, size, train, use_clahe, mean, std):
        self.paths, self.labels, self.size, self.train = paths, labels, size, train
        self.use_clahe, self.mean, self.std = use_clahe, np.array(mean, np.float32), np.array(std, np.float32)
        self.clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        bgr = cv2.imread(str(self.paths[i]), cv2.IMREAD_COLOR)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        rgb = cv2.resize(rgb, (self.size, self.size), interpolation=cv2.INTER_AREA)
        if self.use_clahe:
            lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
            lab[..., 0] = self.clahe.apply(lab[..., 0])
            rgb = cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
        if self.train:  # augmentation: mild, anatomy-preserving (no vertical flips)
            if np.random.rand() < 0.5 and not getattr(self, "no_hflip", False):
                rgb = rgb[:, ::-1]
            ang = np.random.uniform(-10, 10)
            sc = np.random.uniform(0.92, 1.08)
            M = cv2.getRotationMatrix2D((self.size / 2, self.size / 2), ang, sc)
            rgb = cv2.warpAffine(np.ascontiguousarray(rgb), M, (self.size, self.size), borderMode=cv2.BORDER_REFLECT)
            rgb = np.clip(rgb.astype(np.float32) * np.random.uniform(0.9, 1.1) + np.random.uniform(-10, 10), 0, 255)
        x = (rgb.astype(np.float32) / 255.0 - self.mean) / self.std
        return torch.from_numpy(np.ascontiguousarray(x.transpose(2, 0, 1))), int(self.labels[i])


@torch.no_grad()
def predict_all(model, loader, device):
    model.eval()
    probs, ys = [], []
    for x, y in loader:
        probs.append(torch.softmax(model(x.to(device)), 1).cpu().numpy())
        ys.append(y.numpy())
    return np.concatenate(probs), np.concatenate(ys)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--specialty", required=True)
    ap.add_argument("--data-dir", required=True, type=Path)
    ap.add_argument("--arch", default="efficientnet_b0", choices=SUPPORTED)
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--size", type=int, default=224)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--clahe", action="store_true", help="Apply CLAHE contrast enhancement (stored in meta, reused at inference)")
    ap.add_argument("--patient-regex", default=None)
    ap.add_argument("--dataset-name", default="unspecified (record dataset + license!)")
    ap.add_argument("--version", default=None)
    ap.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parents[1] / "models")
    a = ap.parse_args()

    torch.manual_seed(a.seed)
    np.random.seed(a.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    classes, paths, labels = scan_dataset(a.data_dir)
    print(f"[data] classes={classes} n={len(paths)} counts={np.bincount(labels).tolist()}")
    paths, labels = clean(paths, labels)
    tr, va, te = split(paths, labels, a.patient_regex, a.seed)
    sel = lambda ix: ([paths[i] for i in ix], labels[ix])  # noqa: E731

    mk = lambda ix, train: DS(*sel(ix), a.size, train, a.clahe, IMAGENET_MEAN, IMAGENET_STD)  # noqa: E731
    ds_tr, ds_va, ds_te = mk(tr, True), mk(va, False), mk(te, False)

    # class imbalance: weighted loss AND weighted sampling
    counts = np.bincount(labels[tr], minlength=len(classes)).astype(np.float64)
    cw = counts.sum() / (len(classes) * np.maximum(counts, 1))
    sampler = WeightedRandomSampler(cw[labels[tr]], num_samples=len(tr), replacement=True)
    dl_tr = DataLoader(ds_tr, batch_size=a.batch_size, sampler=sampler, num_workers=2)
    dl_va = DataLoader(ds_va, batch_size=a.batch_size, num_workers=2)
    dl_te = DataLoader(ds_te, batch_size=a.batch_size, num_workers=2)

    model = build_model(a.arch, len(classes), pretrained=True).to(device)
    crit = nn.CrossEntropyLoss(weight=torch.tensor(cw, dtype=torch.float32, device=device))
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=a.epochs)

    out = a.out_dir / a.specialty
    (out / "eval").mkdir(parents=True, exist_ok=True)
    best_f1, best_state = -1.0, None
    for ep in range(1, a.epochs + 1):
        model.train()
        run = 0.0
        for x, y in dl_tr:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = crit(model(x), y)
            loss.backward()
            opt.step()
            run += loss.item() * len(y)
        sched.step()
        p, y = predict_all(model, dl_va, device)
        f1 = precision_recall_fscore_support(y, p.argmax(1), average="macro", zero_division=0)[2]
        print(f"[epoch {ep:02d}] train_loss={run / len(tr):.4f} val_macroF1={f1:.4f} val_acc={accuracy_score(y, p.argmax(1)):.4f}")
        if f1 > best_f1:  # model selection on VALIDATION only; test set is touched once below
            best_f1, best_state = f1, {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    p, y = predict_all(model, dl_te, device)
    pred = p.argmax(1)
    prec, rec, f1, _ = precision_recall_fscore_support(y, pred, average="macro", zero_division=0)
    metrics = {
        "n_test": int(len(y)),
        "accuracy": float(accuracy_score(y, pred)),
        "precision_macro": float(prec), "recall_macro": float(rec), "f1_macro": float(f1),
        "confusion_matrix": confusion_matrix(y, pred, labels=range(len(classes))).tolist(),
        "patient_level_split": bool(a.patient_regex),
    }
    try:
        metrics["roc_auc"] = float(roc_auc_score(y, p[:, 1])) if len(classes) == 2 else float(
            roc_auc_score(y, p, multi_class="ovr", average="macro", labels=list(range(len(classes)))))
    except ValueError as e:
        print(f"[eval] ROC-AUC unavailable: {e}")
    print(classification_report(y, pred, target_names=classes, zero_division=0))
    (out / "eval" / "report.txt").write_text(classification_report(y, pred, target_names=classes, zero_division=0))

    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(5, 4.5))
        cm = np.array(metrics["confusion_matrix"])
        ax.imshow(cm, cmap="Blues")
        ax.set_xticks(range(len(classes)), classes, rotation=30, ha="right")
        ax.set_yticks(range(len(classes)), classes)
        for i in range(len(classes)):
            for j in range(len(classes)):
                ax.text(j, i, cm[i, j], ha="center", va="center")
        ax.set_xlabel("Predicted")
        ax.set_ylabel("True")
        fig.tight_layout()
        fig.savefig(out / "eval" / "confusion_matrix.png", dpi=150)
    except Exception as e:
        print(f"[eval] confusion matrix plot skipped: {e}")

    torch.save(model.state_dict(), out / "model.pt")
    meta = {
        "specialty": a.specialty, "architecture": a.arch, "classes": classes,
        "version": a.version or datetime.now(timezone.utc).strftime("%Y.%m.%d"),
        "input_size": a.size, "mean": list(IMAGENET_MEAN), "std": list(IMAGENET_STD), "use_clahe": a.clahe,
        "dataset": a.dataset_name, "trained_at": datetime.now(timezone.utc).isoformat(),
        "n_train": int(len(tr)), "n_val": int(len(va)), "class_weights": cw.tolist(),
        "test_metrics": metrics,
        "note": "Metrics are from a single held-out test split of the training dataset. Not clinical validation.",
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    print(f"[done] saved to {out}")


if __name__ == "__main__":
    main()
