import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Optional
import cv2
import yaml
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from ..database import db_session
from ..models import SplitRequest, VersionCreate, YoloImportFolderRequest
from ..services.video_service import IMAGE_EXTS
from ..services.yolo_service import compute_analytics, compute_snapshot_diff, compute_splits, export_yolo_zip
from .projects import DEFAULT_COLORS

router = APIRouter(prefix="/api/projects/{project_id}", tags=["dataset"])


@router.post("/split")
def split_dataset(project_id: int, payload: SplitRequest):
    with db_session() as conn:
        frames = [
            dict(r)
            for r in conn.execute("SELECT * FROM frames WHERE project_id = ?", (project_id,)).fetchall()
        ]
        if not frames:
            raise HTTPException(400, "No frames in project to split")
        anns = [
            dict(r)
            for r in conn.execute(
                "SELECT a.* FROM annotations a JOIN frames f ON a.frame_id = f.id WHERE f.project_id = ?",
                (project_id,),
            ).fetchall()
        ]
        anns_by_frame = defaultdict(list)
        for a in anns:
            anns_by_frame[a["frame_id"]].append(a)

        target_frames = (
            frames
            if payload.include_unannotated
            else [f for f in frames if len(anns_by_frame.get(f["id"], [])) > 0]
        )
        if not target_frames:
            raise HTTPException(400, "No annotated frames found to split")

        preserved_map: dict[int, str] = {}
        if payload.preserve_existing_splits:
            ref_row = None
            if payload.preserve_version_id is not None:
                ref_row = conn.execute(
                    "SELECT snapshot_json FROM dataset_versions WHERE id = ? AND project_id = ?",
                    (payload.preserve_version_id, project_id),
                ).fetchone()
                if not ref_row:
                    raise HTTPException(404, "Reference version not found")
            else:
                ref_row = conn.execute(
                    "SELECT snapshot_json FROM dataset_versions WHERE project_id = ? ORDER BY id DESC LIMIT 1",
                    (project_id,),
                ).fetchone()

            if ref_row:
                ref_snap = json.loads(ref_row["snapshot_json"])
                for sf in ref_snap.get("frames", []):
                    if sf.get("split") in {"train", "val", "test"}:
                        preserved_map[int(sf["id"])] = sf["split"]
            else:
                for f in frames:
                    if f.get("split") in {"train", "val", "test"}:
                        preserved_map[int(f["id"])] = f["split"]

        # Reset all project frames to unassigned first
        conn.execute("UPDATE frames SET split = 'unassigned' WHERE project_id = ?", (project_id,))

        preserved_assignments = {
            f["id"]: preserved_map[f["id"]] for f in target_frames if f["id"] in preserved_map
        }
        new_frames = [f for f in target_frames if f["id"] not in preserved_map]

        new_assignments: dict[int, str] = {}
        if new_frames:
            new_assignments = compute_splits(
                frames=new_frames,
                annotations_by_frame=anns_by_frame,
                train_ratio=payload.train_ratio,
                val_ratio=payload.val_ratio,
                test_ratio=payload.test_ratio,
                stratified=payload.stratified,
                video_aware=payload.video_aware,
                per_video_sequential=payload.per_video_sequential,
                seed=payload.seed,
            )

        assignments = {**preserved_assignments, **new_assignments}
        conn.executemany(
            "UPDATE frames SET split = ? WHERE id = ?",
            [(split_val, fid) for fid, split_val in assignments.items()],
        )

        # When doing a Full Dataset re-split, also update splits inside saved version snapshots
        if not payload.preserve_existing_splits:
            ver_rows = conn.execute(
                "SELECT id, snapshot_json FROM dataset_versions WHERE project_id = ?",
                (project_id,),
            ).fetchall()
            for vr in ver_rows:
                snap = json.loads(vr["snapshot_json"])
                changed = False
                for sf in snap.get("frames", []):
                    fid = int(sf["id"])
                    if fid in assignments and sf.get("split") != assignments[fid]:
                        sf["split"] = assignments[fid]
                        changed = True
                if changed:
                    conn.execute(
                        "UPDATE dataset_versions SET snapshot_json = ? WHERE id = ?",
                        (json.dumps(snap), vr["id"]),
                    )
        counts = defaultdict(int)
        for sp in assignments.values():
            counts[sp] += 1
        return {
            "splits": dict(counts),
            "total_frames": len(assignments),
            "preserved_frames": len(preserved_assignments),
            "newly_split_frames": len(new_assignments),
        }


@router.get("/analytics")
def get_analytics(project_id: int):
    with db_session() as conn:
        classes = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM classes WHERE project_id = ? ORDER BY class_index ASC",
                (project_id,),
            ).fetchall()
        ]
        frames = [
            dict(r)
            for r in conn.execute("SELECT * FROM frames WHERE project_id = ?", (project_id,)).fetchall()
        ]
        anns = [
            dict(r)
            for r in conn.execute(
                "SELECT a.* FROM annotations a JOIN frames f ON a.frame_id = f.id WHERE f.project_id = ?",
                (project_id,),
            ).fetchall()
        ]
        return compute_analytics(classes, frames, anns)


@router.get("/export/yolo")
def download_yolo_export(
    project_id: int,
    rename_mode: str = "none",
    rename_value: str = "",
    include_unannotated: bool = False,
    username: str = "",
):
    with db_session() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(404, "Project not found")
        classes = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM classes WHERE project_id = ? ORDER BY class_index ASC",
                (project_id,),
            ).fetchall()
        ]
        frames = [
            dict(r)
            for r in conn.execute("SELECT * FROM frames WHERE project_id = ?", (project_id,)).fetchall()
        ]
        anns = [
            dict(r)
            for r in conn.execute(
                "SELECT a.* FROM annotations a JOIN frames f ON a.frame_id = f.id WHERE f.project_id = ?",
                (project_id,),
            ).fetchall()
        ]
        anns_by_frame = defaultdict(list)
        for a in anns:
            anns_by_frame[a["frame_id"]].append(a)

        export_frames = (
            frames
            if include_unannotated
            else [f for f in frames if len(anns_by_frame.get(f["id"], [])) > 0]
        )
        if not export_frames:
            raise HTTPException(400, "No frames found to export.")
        unsplit_count = sum(1 for f in export_frames if f.get("split") not in {"train", "val", "test"})
        if unsplit_count > 0:
            raise HTTPException(
                400,
                f"Cannot export: {unsplit_count} frame(s) do not have a Train / Test / Val split. Please apply Dataset Split first.",
            )

        zip_bytes = export_yolo_zip(
            proj["name"],
            classes,
            export_frames,
            anns_by_frame,
            rename_mode=rename_mode,
            rename_value=rename_value,
            username=username,
            project_id=project_id,
        )
        from datetime import datetime
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in proj["name"])
        safe_user = "".join(c if c.isalnum() or c in "-_" else "_" for c in (username or "").strip()).strip("_")
        zip_prefix = f"{safe_user}_{safe_name}" if safe_user else safe_name
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{zip_prefix}_{stamp}_yolo.zip"'},
        )


@router.post("/import/yolo-folder")
def import_yolo_folder(project_id: int, payload: YoloImportFolderRequest):
    img_dir = Path(payload.images_dir).expanduser()
    lbl_dir = Path(payload.labels_dir).expanduser()
    if not img_dir.is_dir() or not lbl_dir.is_dir():
        raise HTTPException(400, "images_dir and labels_dir must be valid directories")

    # Parse class names from classes_file (yaml or txt)
    class_names: list[str] = []
    if payload.classes_file:
        cf = Path(payload.classes_file).expanduser()
        if cf.exists():
            if cf.suffix.lower() in {".yaml", ".yml"}:
                ydata = yaml.safe_load(cf.read_text()) or {}
                raw_names = ydata.get("names", [])
                if isinstance(raw_names, dict):
                    class_names = [raw_names[k] for k in sorted(raw_names.keys())]
                elif isinstance(raw_names, list):
                    class_names = [str(x) for x in raw_names]
            else:
                class_names = [line.strip() for line in cf.read_text().splitlines() if line.strip()]

    images = sorted([p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS])
    if not images:
        raise HTTPException(400, "No images found in images_dir")

    with db_session() as conn:
        # Ensure classes exist
        existing = {
            r["class_index"]: r["id"]
            for r in conn.execute("SELECT id, class_index FROM classes WHERE project_id = ?", (project_id,)).fetchall()
        }
        for idx, cname in enumerate(class_names):
            if idx not in existing:
                color = DEFAULT_COLORS[idx % len(DEFAULT_COLORS)]
                hotkey = str(idx + 1) if idx < 9 else ""
                try:
                    cur = conn.execute(
                        "INSERT INTO classes (project_id, name, color, class_index, hotkey) VALUES (?, ?, ?, ?, ?)",
                        (project_id, cname, color, idx, hotkey),
                    )
                    existing[idx] = cur.lastrowid
                except Exception:
                    row = conn.execute(
                        "SELECT id FROM classes WHERE project_id = ? AND name = ?",
                        (project_id, cname),
                    ).fetchone()
                    if row:
                        existing[idx] = row["id"]

        seq_name = payload.sequence_name or f"YOLO Import ({img_dir.name})"
        cur_seq = conn.execute(
            "INSERT INTO media_sequences (project_id, name, source_type, source_path) VALUES (?, ?, 'images', ?)",
            (project_id, seq_name, str(img_dir)),
        )
        seq_id = cur_seq.lastrowid

        imported_frames = 0
        imported_anns = 0
        for fidx, img_path in enumerate(images):
            im = cv2.imread(str(img_path))
            if im is None:
                continue
            h, w = im.shape[:2]
            cur_f = conn.execute(
                "INSERT INTO frames (project_id, sequence_id, frame_index, filename, file_path, width, height) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (project_id, seq_id, fidx, img_path.name, str(img_path), w, h),
            )
            frame_id = cur_f.lastrowid
            imported_frames += 1

            lbl_path = lbl_dir / f"{img_path.stem}.txt"
            if lbl_path.exists():
                for line in lbl_path.read_text().splitlines():
                    parts = line.strip().split()
                    if len(parts) < 5:
                        continue
                    c_idx = int(float(parts[0]))
                    xc, yc, bw, bh = map(float, parts[1:5])
                    if c_idx not in existing:
                        color = DEFAULT_COLORS[c_idx % len(DEFAULT_COLORS)]
                        cur_c = conn.execute(
                            "INSERT INTO classes (project_id, name, color, class_index, hotkey) VALUES (?, ?, ?, ?, ?)",
                            (project_id, f"class_{c_idx}", color, c_idx, str(c_idx + 1) if c_idx < 9 else ""),
                        )
                        existing[c_idx] = cur_c.lastrowid

                    x = max(0.0, min(1.0, xc - bw / 2.0))
                    y = max(0.0, min(1.0, yc - bh / 2.0))
                    conn.execute(
                        "INSERT INTO annotations (frame_id, class_id, x, y, w, h, is_keyframe, interpolated) VALUES (?, ?, ?, ?, ?, ?, 1, 0)",
                        (frame_id, existing[c_idx], x, y, min(1.0 - x, bw), min(1.0 - y, bh)),
                    )
                    imported_anns += 1

        return {
            "sequence_id": seq_id,
            "imported_frames": imported_frames,
            "imported_annotations": imported_anns,
        }


def _build_workspace_snapshot(conn, project_id: int, include_unannotated: bool = False) -> dict:
    classes = [
        dict(r)
        for r in conn.execute(
            "SELECT id, name, color, class_index FROM classes WHERE project_id = ? ORDER BY class_index ASC",
            (project_id,),
        ).fetchall()
    ]
    frames = [
        dict(r)
        for r in conn.execute(
            "SELECT id, sequence_id, frame_index, file_path, split, width, height FROM frames WHERE project_id = ? ORDER BY sequence_id ASC, frame_index ASC, id ASC",
            (project_id,),
        ).fetchall()
    ]
    anns = [
        dict(r)
        for r in conn.execute(
            "SELECT a.id, a.frame_id, a.class_id, a.x, a.y, a.w, a.h FROM annotations a JOIN frames f ON a.frame_id = f.id WHERE f.project_id = ?",
            (project_id,),
        ).fetchall()
    ]
    anns_by_frame: dict[str, list[dict]] = defaultdict(list)
    for a in anns:
        anns_by_frame[str(a["frame_id"])].append(
            {"id": a["id"], "class_id": a["class_id"], "x": a["x"], "y": a["y"], "w": a["w"], "h": a["h"]}
        )

    snap_frames = (
        frames
        if include_unannotated
        else [f for f in frames if len(anns_by_frame.get(str(f["id"]), [])) > 0]
    )
    snap_anns = {str(f["id"]): anns_by_frame.get(str(f["id"]), []) for f in snap_frames if anns_by_frame.get(str(f["id"]))}
    return {
        "classes": classes,
        "frames": snap_frames,
        "annotations_by_frame": snap_anns,
    }


def _split_counts_from_snapshot(snap: dict) -> dict[str, int]:
    counts: dict[str, int] = {"train": 0, "val": 0, "test": 0, "unassigned": 0}
    for f in snap.get("frames", []):
        sp = f.get("split") if f.get("split") in {"train", "val", "test"} else "unassigned"
        counts[sp] += 1
    return counts


def _sample_frame_from_snapshot(snap: dict) -> Optional[dict]:
    frames = snap.get("frames", [])
    if not frames:
        return None
    f0 = frames[0]
    return {
        "id": int(f0["id"]),
        "sequence_id": int(f0["sequence_id"]),
        "filename": Path(f0["file_path"]).name,
    }


def _class_split_distribution_from_snapshot(snap: dict) -> list[dict]:
    classes = snap.get("classes", [])
    frame_splits = {
        int(f["id"]): (f.get("split") if f.get("split") in {"train", "val", "test"} else "unassigned")
        for f in snap.get("frames", [])
    }
    stats: dict[int, dict[str, int]] = {
        int(c["id"]): {"train": 0, "val": 0, "test": 0, "unassigned": 0, "total": 0}
        for c in classes
    }
    for fid_str, anns in snap.get("annotations_by_frame", {}).items():
        sp = frame_splits.get(int(fid_str), "unassigned")
        for a in anns:
            cid = int(a["class_id"])
            if cid in stats:
                stats[cid][sp] += 1
                stats[cid]["total"] += 1

    result = []
    for c in classes:
        cid = int(c["id"])
        st = stats[cid]
        result.append(
            {
                "class_id": cid,
                "name": c["name"],
                "color": c.get("color", "#3B82F6"),
                "train": st["train"],
                "val": st["val"],
                "test": st["test"],
                "unassigned": st["unassigned"],
                "total": st["total"],
            }
        )
    result.sort(key=lambda x: (-x["total"], x["class_id"]))
    return result


@router.get("/versions")
def list_versions(project_id: int):
    with db_session() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(404, "Project not found")

        rows = conn.execute(
            "SELECT id, project_id, version_name, description, created_by, snapshot_json, frame_count, box_count, created_at "
            "FROM dataset_versions WHERE project_id = ? ORDER BY id ASC",
            (project_id,),
        ).fetchall()

        versions = []
        prev_snap: dict = {}
        for r in rows:
            snap = json.loads(r["snapshot_json"])
            diff = compute_snapshot_diff(prev_snap, snap)
            versions.append(
                {
                    "id": r["id"],
                    "project_id": r["project_id"],
                    "version_name": r["version_name"],
                    "description": r["description"] or "",
                    "created_by": r["created_by"] or "",
                    "frame_count": r["frame_count"],
                    "box_count": r["box_count"],
                    "split_counts": _split_counts_from_snapshot(snap),
                    "class_split_distribution": _class_split_distribution_from_snapshot(snap),
                    "sample_frame": _sample_frame_from_snapshot(snap),
                    "created_at": r["created_at"],
                    "diff_vs_prev": {k: v for k, v in diff.items() if k != "delta_frame_ids"},
                }
            )
            prev_snap = snap

        workspace_snap = _build_workspace_snapshot(conn, project_id, include_unannotated=False)
        workspace_diff = compute_snapshot_diff(prev_snap, workspace_snap)
        delta_set = set(workspace_diff["delta_frame_ids"])
        unsaved_snap = {
            "classes": workspace_snap["classes"],
            "frames": [f for f in workspace_snap["frames"] if int(f["id"]) in delta_set],
            "annotations_by_frame": {
                k: v for k, v in workspace_snap["annotations_by_frame"].items() if int(k) in delta_set
            },
        }
        return {
            "versions": list(reversed(versions)),
            "workspace_diff": {k: v for k, v in workspace_diff.items() if k != "delta_frame_ids"},
            "workspace_frames": len(workspace_snap["frames"]),
            "workspace_boxes": sum(len(v) for v in workspace_snap["annotations_by_frame"].values()),
            "unsaved_split_counts": _split_counts_from_snapshot(unsaved_snap),
            "unsaved_class_split_distribution": _class_split_distribution_from_snapshot(unsaved_snap),
            "unsaved_sample_frame": _sample_frame_from_snapshot(unsaved_snap),
        }


@router.post("/versions")
def create_version(project_id: int, payload: VersionCreate):
    with db_session() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(404, "Project not found")

        snap = _build_workspace_snapshot(conn, project_id, include_unannotated=payload.include_unannotated)
        if not snap["frames"]:
            raise HTTPException(400, "No frames found to snapshot")

        vname = (payload.version_name or "").strip()
        if not vname:
            existing_names = [
                r["version_name"]
                for r in conn.execute("SELECT version_name FROM dataset_versions WHERE project_id = ?", (project_id,)).fetchall()
            ]
            max_n = 0
            for name in existing_names:
                m = re.match(r"^v(\d+)$", name, re.IGNORECASE)
                if m:
                    max_n = max(max_n, int(m.group(1)))
            vname = f"v{max_n + 1}"

        dup = conn.execute(
            "SELECT id FROM dataset_versions WHERE project_id = ? AND version_name = ?",
            (project_id, vname),
        ).fetchone()
        if dup:
            raise HTTPException(400, f"Version '{vname}' already exists")

        frame_count = len(snap["frames"])
        box_count = sum(len(v) for v in snap["annotations_by_frame"].values())
        cur = conn.execute(
            "INSERT INTO dataset_versions (project_id, version_name, description, created_by, snapshot_json, frame_count, box_count) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (project_id, vname, payload.description.strip(), payload.created_by.strip(), json.dumps(snap), frame_count, box_count),
        )
        row = conn.execute(
            "SELECT id, project_id, version_name, description, created_by, frame_count, box_count, created_at "
            "FROM dataset_versions WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
        res = dict(row)
        res["split_counts"] = _split_counts_from_snapshot(snap)
        res["class_split_distribution"] = _class_split_distribution_from_snapshot(snap)
        res["sample_frame"] = _sample_frame_from_snapshot(snap)
        return res


@router.delete("/versions/{version_id}")
def delete_version(project_id: int, version_id: int):
    with db_session() as conn:
        cur = conn.execute(
            "DELETE FROM dataset_versions WHERE id = ? AND project_id = ?",
            (version_id, project_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Version not found")
        return {"deleted": True, "id": version_id}


@router.get("/versions/{version_id}/diff")
def get_version_diff(project_id: int, version_id: int, compare_to_version_id: Optional[int] = None):
    with db_session() as conn:
        ver = conn.execute(
            "SELECT * FROM dataset_versions WHERE id = ? AND project_id = ?",
            (version_id, project_id),
        ).fetchone()
        if not ver:
            raise HTTPException(404, "Version not found")

        target_snap = json.loads(ver["snapshot_json"])
        base_snap: dict = {}
        base_name: Optional[str] = None

        if compare_to_version_id is not None:
            base_row = conn.execute(
                "SELECT * FROM dataset_versions WHERE id = ? AND project_id = ?",
                (compare_to_version_id, project_id),
            ).fetchone()
            if not base_row:
                raise HTTPException(404, "Comparison version not found")
            base_snap = json.loads(base_row["snapshot_json"])
            base_name = base_row["version_name"]
        else:
            prev_row = conn.execute(
                "SELECT * FROM dataset_versions WHERE project_id = ? AND id < ? ORDER BY id DESC LIMIT 1",
                (project_id, version_id),
            ).fetchone()
            if prev_row:
                base_snap = json.loads(prev_row["snapshot_json"])
                base_name = prev_row["version_name"]

        diff = compute_snapshot_diff(base_snap, target_snap)
        return {
            "version_id": version_id,
            "version_name": ver["version_name"],
            "compared_to": base_name,
            **diff,
        }


@router.get("/versions/{version_id}/export/yolo")
def download_version_yolo_export(
    project_id: int,
    version_id: int,
    delta_only: bool = False,
    rename_mode: str = "none",
    rename_value: str = "",
    username: str = "",
):
    with db_session() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(404, "Project not found")

        ver = conn.execute(
            "SELECT * FROM dataset_versions WHERE id = ? AND project_id = ?",
            (version_id, project_id),
        ).fetchone()
        if not ver:
            raise HTTPException(404, "Version not found")

        snap = json.loads(ver["snapshot_json"])
        classes = snap.get("classes", [])
        frames = snap.get("frames", [])
        anns_by_frame = {int(k): v for k, v in snap.get("annotations_by_frame", {}).items()}

        if delta_only:
            prev_row = conn.execute(
                "SELECT snapshot_json FROM dataset_versions WHERE project_id = ? AND id < ? ORDER BY id DESC LIMIT 1",
                (project_id, version_id),
            ).fetchone()
            prev_snap = json.loads(prev_row["snapshot_json"]) if prev_row else {}
            diff = compute_snapshot_diff(prev_snap, snap)
            delta_set = set(diff["delta_frame_ids"])
            frames = [f for f in frames if int(f["id"]) in delta_set]

        if not frames:
            raise HTTPException(400, "No frames found to export in this version.")
        unsplit_count = sum(1 for f in frames if f.get("split") not in {"train", "val", "test"})
        if unsplit_count > 0:
            raise HTTPException(
                400,
                f"Cannot export {ver['version_name']}: {unsplit_count} frame(s) do not have a Train / Test / Val split. Please apply Dataset Split and save a new snapshot.",
            )

        safe_proj = "".join(c if c.isalnum() or c in "-_" else "_" for c in proj["name"])
        safe_ver = "".join(c if c.isalnum() or c in "-_" else "_" for c in ver["version_name"])
        safe_user = "".join(c if c.isalnum() or c in "-_" else "_" for c in (username or "").strip()).strip("_")
        zip_bytes = export_yolo_zip(
            proj["name"],
            classes,
            frames,
            anns_by_frame,
            rename_mode=rename_mode,
            rename_value=rename_value,
            username=username,
            project_id=project_id,
        )
        from datetime import datetime
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        suffix = "_delta" if delta_only else ""
        zip_prefix = f"{safe_user}_{safe_proj}" if safe_user else safe_proj
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{zip_prefix}_{safe_ver}{suffix}_{stamp}_yolo.zip"'},
        )
