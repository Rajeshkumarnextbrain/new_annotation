import io
import random
import shutil
import zipfile
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Tuple
import yaml


def compute_splits(
    frames: List[Dict[str, Any]],
    annotations_by_frame: Dict[int, List[Dict[str, Any]]],
    train_ratio: float,
    val_ratio: float,
    test_ratio: float,
    stratified: bool = True,
    video_aware: bool = True,
    per_video_sequential: bool = True,
    seed: int = 42,
) -> Dict[int, str]:
    """
    Assign each frame_id to 'train', 'val', or 'test'.
    When per_video_sequential=True, splits EACH video/sequence sequentially in frame order
    (first train%, then val%, then test%) without random shuffling.
    """
    total_r = train_ratio + val_ratio + test_ratio
    if total_r <= 0:
        raise ValueError("Sum of split ratios must be > 0")
    tr = train_ratio / total_r
    vr = val_ratio / total_r

    assignments: Dict[int, str] = {}

    if per_video_sequential:
        groups: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for f in frames:
            groups[f["sequence_id"]].append(f)
        for seq_id, seq_frames in groups.items():
            seq_sorted = sorted(seq_frames, key=lambda x: (x.get("frame_index", 0), x["id"]))
            n = len(seq_sorted)
            n_train = round(n * tr)
            n_val = round(n * vr)
            if n >= 1 and tr > 0 and n_train == 0:
                n_train = 1
            for i, f in enumerate(seq_sorted):
                if i < n_train:
                    assignments[f["id"]] = "train"
                elif i < n_train + n_val:
                    assignments[f["id"]] = "val"
                else:
                    assignments[f["id"]] = "test"
        return assignments

    rng = random.Random(seed)

    if video_aware:
        groups: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for f in frames:
            groups[f["sequence_id"]].append(f)
        units = list(groups.values())
    else:
        units = [[f] for f in frames]

    def unit_primary_class(unit: List[Dict[str, Any]]) -> int:
        counts: Counter = Counter()
        for f in unit:
            for ann in annotations_by_frame.get(f["id"], []):
                counts[ann["class_id"]] += 1
        if not counts:
            return -1
        return counts.most_common(1)[0][0]

    if stratified:
        buckets: Dict[int, List[List[Dict[str, Any]]]] = defaultdict(list)
        for u in units:
            buckets[unit_primary_class(u)].append(u)
        for cls_key, bucket in buckets.items():
            rng.shuffle(bucket)
            n = len(bucket)
            n_train = round(n * tr)
            n_val = round(n * vr)
            # Ensure at least 1 in train if n >= 1 and tr > 0
            if n >= 1 and tr > 0 and n_train == 0:
                n_train = 1
            for i, u in enumerate(bucket):
                if i < n_train:
                    split_name = "train"
                elif i < n_train + n_val:
                    split_name = "val"
                else:
                    split_name = "test"
                for f in u:
                    assignments[f["id"]] = split_name
    else:
        rng.shuffle(units)
        n = len(units)
        n_train = round(n * tr)
        n_val = round(n * vr)
        for i, u in enumerate(units):
            if i < n_train:
                split_name = "train"
            elif i < n_train + n_val:
                split_name = "val"
            else:
                split_name = "test"
            for f in u:
                assignments[f["id"]] = split_name

    return assignments


def compute_analytics(
    classes: List[Dict[str, Any]],
    frames: List[Dict[str, Any]],
    annotations: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute class distribution, coverage, box size stats, and 10x10 spatial heatmap."""
    class_map = {c["id"]: c for c in classes}
    annotated_frame_ids = {a["frame_id"] for a in annotations}

    class_counts: Counter = Counter()
    split_counts: Counter = Counter()
    for f in frames:
        split_counts[f["split"] or "unassigned"] += 1

    # 10x10 spatial heatmap (box centers)
    heatmap = [[0 for _ in range(10)] for _ in range(10)]
    areas: List[float] = []
    aspect_ratios: List[float] = []
    size_buckets = {"small": 0, "medium": 0, "large": 0}

    for a in annotations:
        class_counts[a["class_id"]] += 1
        cx = min(9, max(0, int((a["x"] + a["w"] / 2.0) * 10)))
        cy = min(9, max(0, int((a["y"] + a["h"] / 2.0) * 10)))
        heatmap[cy][cx] += 1

        area = a["w"] * a["h"]
        areas.append(area)
        if a["h"] > 0:
            aspect_ratios.append(round(a["w"] / a["h"], 3))

        if area < 0.01:
            size_buckets["small"] += 1
        elif area < 0.09:
            size_buckets["medium"] += 1
        else:
            size_buckets["large"] += 1

    class_distribution = [
        {
            "class_id": c["id"],
            "name": c["name"],
            "color": c["color"],
            "count": class_counts.get(c["id"], 0),
        }
        for c in classes
    ]

    return {
        "total_frames": len(frames),
        "annotated_frames": len(annotated_frame_ids),
        "unannotated_frames": max(0, len(frames) - len(annotated_frame_ids)),
        "unsplit_annotated_frames": sum(
            1
            for f in frames
            if f["id"] in annotated_frame_ids and f["split"] not in {"train", "val", "test"}
        ),
        "total_annotations": len(annotations),
        "class_distribution": class_distribution,
        "split_distribution": dict(split_counts),
        "size_buckets": size_buckets,
        "avg_box_area": round(sum(areas) / len(areas), 5) if areas else 0.0,
        "avg_aspect_ratio": round(sum(aspect_ratios) / len(aspect_ratios), 3) if aspect_ratios else 0.0,
        "heatmap": heatmap,
    }


def export_yolo_zip(
    project_name: str,
    classes: List[Dict[str, Any]],
    frames: List[Dict[str, Any]],
    annotations_by_frame: Dict[int, List[Dict[str, Any]]],
    rename_mode: str = "none",
    rename_value: str = "",
    username: str = "",
    project_id: int = 0,
) -> bytes:
    """
    Build an in-memory ZIP containing YOLO 2D Detect dataset:
    - {split}/images/{filename}
    - {split}/labels/{stem}.txt
    - classes.txt
    - data.yaml
    Supports rename_mode: 'none' | 'prefix' | 'suffix' | 'full'
    """
    sorted_classes = sorted(classes, key=lambda c: c["class_index"])
    class_id_to_idx = {c["id"]: idx for idx, c in enumerate(sorted_classes)}
    names = [c["name"] for c in sorted_classes]

    used_splits = {
        (f["split"] if f["split"] in {"train", "val", "test"} else "train")
        for f in frames
    }
    if not used_splits:
        used_splits = {"train"}

    yaml_lines = []
    if "train" in used_splits:
        yaml_lines.append("train: /train/images")
    if "val" in used_splits:
        yaml_lines.append("val: /val/images")
    elif "test" in used_splits:
        yaml_lines.append("val: /test/images")
    if "test" in used_splits:
        yaml_lines.append("test: /test/images")
    yaml_lines.append("")
    yaml_lines.append(f"nc: {len(names)}")
    quoted_names = ",".join(f"'{n}'" for n in names)
    yaml_lines.append(f"names: [{quoted_names}]")
    data_yaml_str = "\n".join(yaml_lines) + "\n"

    clean_val = "".join(c if c.isalnum() or c in "-_" else "_" for c in (rename_value or "").strip())
    safe_proj = "".join(c if c.isalnum() or c in "-_" else "_" for c in (project_name or "proj").strip()) or "proj"
    safe_user = "".join(c if c.isalnum() or c in "-_" else "_" for c in (username or "").strip()).strip("_")
    export_stamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("data.yaml", data_yaml_str)
        zf.writestr("classes.txt", "\n".join(names) + ("\n" if names else ""))

        seen_names: Dict[str, int] = defaultdict(int)
        export_counter = 1
        for f in frames:
            split = f["split"] if f["split"] in {"train", "val", "test"} else "train"
            src = Path(f["file_path"])
            if not src.exists():
                continue

            orig_stem = src.stem
            suf = src.suffix
            if rename_mode == "prefix" and clean_val:
                base_name = f"{clean_val}s{f['sequence_id']}_{orig_stem}{suf}"
            elif rename_mode == "suffix" and clean_val:
                base_name = f"s{f['sequence_id']}_{orig_stem}{clean_val}{suf}"
            elif rename_mode == "full":
                prefix_base = clean_val or "frame"
                base_name = f"{prefix_base}_{export_counter:06d}{suf}"
            else:
                prefix_id = f"{safe_user}_{safe_proj}" if safe_user else safe_proj
                base_name = f"{prefix_id}_p{project_id}_s{f['sequence_id']}_f{f['id']}_{src.name}"

            export_counter += 1

            seen_names[f"{split}/{base_name}"] += 1
            if seen_names[f"{split}/{base_name}"] > 1:
                stem = Path(base_name).stem
                base_name = f"{stem}_{seen_names[f'{split}/{base_name}']}{suf}"

            img_arc = f"{split}/images/{base_name}"
            lbl_arc = f"{split}/labels/{Path(base_name).stem}.txt"

            zf.write(src, img_arc)

            lines: List[str] = []
            for ann in annotations_by_frame.get(f["id"], []):
                c_idx = class_id_to_idx.get(ann["class_id"])
                if c_idx is None:
                    continue
                xc = max(0.0, min(1.0, ann["x"] + ann["w"] / 2.0))
                yc = max(0.0, min(1.0, ann["y"] + ann["h"] / 2.0))
                w = max(0.0, min(1.0, ann["w"]))
                h = max(0.0, min(1.0, ann["h"]))
                lines.append(f"{c_idx} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}")

            zf.writestr(lbl_arc, "\n".join(lines) + ("\n" if lines else ""))

    buf.seek(0)
    return buf.getvalue()


def _normalize_frame_boxes(anns: List[Dict[str, Any]]) -> List[Tuple[int, float, float, float, float]]:
    return sorted(
        (
            int(a["class_id"]),
            round(float(a["x"]), 6),
            round(float(a["y"]), 6),
            round(float(a["w"]), 6),
            round(float(a["h"]), 6),
        )
        for a in anns
    )


def compute_snapshot_diff(base_snap: Dict[str, Any], target_snap: Dict[str, Any]) -> Dict[str, Any]:
    """Compare target_snap against base_snap and return frame/box change counts and delta_frame_ids."""
    base_frames = {int(f["id"]): f for f in base_snap.get("frames", [])}
    target_frames = {int(f["id"]): f for f in target_snap.get("frames", [])}
    base_anns = {int(k): v for k, v in base_snap.get("annotations_by_frame", {}).items()}
    target_anns = {int(k): v for k, v in target_snap.get("annotations_by_frame", {}).items()}

    base_ids = set(base_frames.keys())
    target_ids = set(target_frames.keys())

    added_ids = target_ids - base_ids
    removed_ids = base_ids - target_ids
    common_ids = base_ids & target_ids

    modified_ids = set()
    for fid in common_ids:
        if base_frames[fid].get("split") != target_frames[fid].get("split"):
            modified_ids.add(fid)
            continue
        if _normalize_frame_boxes(base_anns.get(fid, [])) != _normalize_frame_boxes(target_anns.get(fid, [])):
            modified_ids.add(fid)

    added_boxes = sum(len(target_anns.get(fid, [])) for fid in added_ids) + sum(
        max(0, len(target_anns.get(fid, [])) - len(base_anns.get(fid, []))) for fid in modified_ids
    )
    removed_boxes = sum(len(base_anns.get(fid, [])) for fid in removed_ids) + sum(
        max(0, len(base_anns.get(fid, [])) - len(target_anns.get(fid, []))) for fid in modified_ids
    )

    delta_ids = sorted(added_ids | modified_ids)
    return {
        "added_frames": len(added_ids),
        "modified_frames": len(modified_ids),
        "removed_frames": len(removed_ids),
        "added_boxes": added_boxes,
        "removed_boxes": removed_boxes,
        "delta_frame_ids": delta_ids,
    }


def compute_project_version_index(conn, project_id: int) -> Dict[str, Any]:
    """Compute per-frame and per-sequence version tags and uncommitted status (new/modified/committed)."""
    import json as _json

    ver_rows = conn.execute(
        "SELECT id, version_name, snapshot_json FROM dataset_versions WHERE project_id = ? ORDER BY id ASC",
        (project_id,),
    ).fetchall()

    frame_first_version: Dict[int, str] = {}
    seq_versions: Dict[int, List[str]] = defaultdict(list)
    latest_frames: Dict[int, Dict[str, Any]] = {}
    latest_anns: Dict[int, List[Dict[str, Any]]] = {}

    for vr in ver_rows:
        vname = vr["version_name"]
        snap = _json.loads(vr["snapshot_json"])
        snap_frames = snap.get("frames", [])
        snap_anns = {int(k): v for k, v in snap.get("annotations_by_frame", {}).items()}
        seen_seqs = set()
        for sf in snap_frames:
            fid = int(sf["id"])
            sid = int(sf["sequence_id"])
            if fid not in frame_first_version:
                frame_first_version[fid] = vname
            if sid not in seen_seqs:
                seen_seqs.add(sid)
                if vname not in seq_versions[sid]:
                    seq_versions[sid].append(vname)
        latest_frames = {int(sf["id"]): sf for sf in snap_frames}
        latest_anns = snap_anns

    # Current workspace frames and annotations
    cur_frames = conn.execute(
        "SELECT id, sequence_id, split FROM frames WHERE project_id = ?",
        (project_id,),
    ).fetchall()
    cur_anns_rows = conn.execute(
        "SELECT a.frame_id, a.class_id, a.x, a.y, a.w, a.h "
        "FROM annotations a JOIN frames f ON a.frame_id = f.id WHERE f.project_id = ?",
        (project_id,),
    ).fetchall()
    cur_anns: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for ar in cur_anns_rows:
        cur_anns[int(ar["frame_id"])].append(dict(ar))

    frame_status: Dict[int, str] = {}
    seq_new_counts: Dict[int, int] = defaultdict(int)
    seq_mod_counts: Dict[int, int] = defaultdict(int)
    has_versions = len(ver_rows) > 0

    for cf in cur_frames:
        fid = int(cf["id"])
        sid = int(cf["sequence_id"])
        if not has_versions:
            frame_status[fid] = "new"
            if len(cur_anns.get(fid, [])) > 0:
                seq_new_counts[sid] += 1
            continue

        if fid not in latest_frames:
            frame_status[fid] = "new"
            if len(cur_anns.get(fid, [])) > 0 or sid not in seq_versions:
                seq_new_counts[sid] += 1
        else:
            lf = latest_frames[fid]
            if lf.get("split") != cf["split"] or _normalize_frame_boxes(latest_anns.get(fid, [])) != _normalize_frame_boxes(cur_anns.get(fid, [])):
                frame_status[fid] = "modified"
                seq_mod_counts[sid] += 1
            else:
                frame_status[fid] = "committed"

    return {
        "has_versions": has_versions,
        "frame_first_version": frame_first_version,
        "frame_status": frame_status,
        "seq_versions": dict(seq_versions),
        "seq_new_counts": dict(seq_new_counts),
        "seq_mod_counts": dict(seq_mod_counts),
    }
