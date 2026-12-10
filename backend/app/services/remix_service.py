import json
import os
import shutil
import tempfile
import uuid
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import yaml
from PIL import Image

from ..database import DATA_DIR

REMIX_DIR = DATA_DIR / "remixes"
HOST_HOME = Path(os.environ.get("HOST_HOME") or str(Path.home()))
HOST_HOME_REAL = os.environ.get("HOST_HOME_REAL") or str(HOST_HOME)
HOST_MEDIA = Path(os.environ.get("HOST_MEDIA") or "/media")
HOST_MEDIA_REAL = "/media"


def _is_docker_mode() -> bool:
    return HOST_HOME_REAL != str(HOST_HOME)


def _get_host_uid_gid() -> Optional[Tuple[int, int]]:
    try:
        if os.geteuid() == 0 and HOST_HOME.exists():
            st = HOST_HOME.stat()
            return st.st_uid, st.st_gid
    except Exception:
        pass
    return None


def _chown_host(path: Path, uid_gid: Optional[Tuple[int, int]]) -> None:
    if uid_gid is None:
        return
    try:
        os.chown(path, uid_gid[0], uid_gid[1])
    except Exception:
        pass


def resolve_host_path(raw_path: str) -> Path:
    """Map host-side paths (e.g. ~/... or /media/...) to container mounts when in Docker."""
    p_str = raw_path.strip()
    if _is_docker_mode():
        if p_str.startswith(HOST_HOME_REAL):
            suffix = p_str[len(HOST_HOME_REAL):].lstrip("/")
            return (HOST_HOME / suffix).resolve()
        if p_str == HOST_MEDIA_REAL or p_str.startswith(HOST_MEDIA_REAL + "/"):
            suffix = p_str[len(HOST_MEDIA_REAL):].lstrip("/")
            return (HOST_MEDIA / suffix).resolve()
    return Path(p_str).expanduser().resolve()


def display_host_path(p: Path) -> str:
    """Convert container mount path back to user-friendly host path for display."""
    s = str(p)
    hh = str(HOST_HOME)
    hm = str(HOST_MEDIA)
    if _is_docker_mode():
        if s.startswith(hh):
            suffix = s[len(hh):].lstrip("/")
            return f"{HOST_HOME_REAL}/{suffix}" if suffix else HOST_HOME_REAL
        if s.startswith(hm):
            suffix = s[len(hm):].lstrip("/")
            return f"{HOST_MEDIA_REAL}/{suffix}" if suffix else HOST_MEDIA_REAL
    return s


def _ensure_writable_host_mount(resolved: Path, raw_path: str) -> None:
    """Prevent silently writing into the ephemeral container filesystem when in Docker."""
    if not _is_docker_mode():
        return
    allowed_roots = [DATA_DIR.resolve(), HOST_HOME.resolve(), HOST_MEDIA.resolve()]
    for root in allowed_roots:
        try:
            resolved.relative_to(root)
            return
        except ValueError:
            continue
    raise ValueError(
        f"Path '{raw_path}' is inside the Docker container and not visible on your host. "
        f"Please export under your Home folder ({HOST_HOME_REAL}) or /media."
    )


def _looks_like_yolo_dir(d: Path) -> bool:
    try:
        for marker in ("data.yaml", "dataset.yaml", "data.yml", "classes.txt", "images", "train", "val", "valid"):
            if (d / marker).exists():
                return True
    except PermissionError:
        return False
    return False


def browse_folders(raw_path: Optional[str] = None) -> Dict[str, Any]:
    if raw_path and raw_path.strip():
        target = resolve_host_path(raw_path)
    else:
        downloads = HOST_HOME / "Downloads"
        target = downloads if downloads.exists() and downloads.is_dir() else HOST_HOME

    if not target.exists() or not target.is_dir():
        raise FileNotFoundError(f"Folder not found: {raw_path}")

    folders: List[Dict[str, Any]] = []
    try:
        for entry in sorted(target.iterdir(), key=lambda x: x.name.lower()):
            if entry.is_dir() and not entry.name.startswith("."):
                folders.append(
                    {
                        "name": entry.name,
                        "path": display_host_path(entry),
                        "is_yolo_dataset": _looks_like_yolo_dir(entry),
                    }
                )
    except PermissionError:
        raise ValueError(f"Permission denied reading folder: {display_host_path(target)}")

    parent = (
        target.parent
        if target != target.parent
        and str(target) != str(HOST_HOME)
        and str(target) != str(HOST_MEDIA)
        else None
    )
    return {
        "current_path": display_host_path(target),
        "parent_path": display_host_path(parent) if parent else None,
        "is_yolo_dataset": _looks_like_yolo_dir(target),
        "folders": folders,
    }


def create_folder(parent_path: str, folder_name: str) -> Dict[str, Any]:
    clean_name = folder_name.strip()
    if not clean_name or any(sep in clean_name for sep in ("/", "\\", "..")):
        raise ValueError("Invalid folder name")
    parent = resolve_host_path(parent_path)
    _ensure_writable_host_mount(parent, parent_path)
    if not parent.exists() or not parent.is_dir():
        raise FileNotFoundError(f"Parent folder not found: {parent_path}")
    new_dir = parent / clean_name
    new_dir.mkdir(parents=True, exist_ok=True)
    _chown_host(new_dir, _get_host_uid_gid())
    return {"ok": True, "path": display_host_path(new_dir), "name": clean_name}

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif", ".jfif", ".avif"}

PALETTE = [
    "#E8553D",
    "#0B7A6F",
    "#3B82F6",
    "#F59E0B",
    "#8B5CF6",
    "#EC4899",
    "#10B981",
    "#6366F1",
    "#EF4444",
    "#14B8A6",
]


def _session_dir(session_id: str) -> Path:
    safe_id = "".join(c for c in session_id if c.isalnum() or c in ("-", "_"))
    if not safe_id or safe_id != session_id:
        raise ValueError("Invalid session ID")
    return REMIX_DIR / safe_id


def _manifest_path(session_id: str) -> Path:
    return _session_dir(session_id) / "manifest.json"


def load_manifest(session_id: str) -> Dict[str, Any]:
    mp = _manifest_path(session_id)
    if not mp.exists():
        raise FileNotFoundError(f"Remix session '{session_id}' not found")
    return json.loads(mp.read_text(encoding="utf-8"))


def save_manifest(session_id: str, manifest: Dict[str, Any]) -> None:
    mp = _manifest_path(session_id)
    mp.parent.mkdir(parents=True, exist_ok=True)
    mp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def list_sessions() -> List[Dict[str, Any]]:
    sessions: List[Dict[str, Any]] = []
    if not REMIX_DIR.exists():
        return sessions
    for d in sorted(REMIX_DIR.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if not d.is_dir():
            continue
        mp = d / "manifest.json"
        if not mp.exists():
            continue
        try:
            m = json.loads(mp.read_text(encoding="utf-8"))
            sessions.append(_summarize_manifest(m))
        except Exception:
            continue
    return sessions


def delete_session(session_id: str) -> None:
    sd = _session_dir(session_id)
    if sd.exists():
        shutil.rmtree(sd, ignore_errors=True)


def _summarize_manifest(m: Dict[str, Any]) -> Dict[str, Any]:
    images = m.get("images", [])
    classes = m.get("classes", [])
    total_boxes = sum(len(img.get("boxes", [])) for img in images)
    empty_images = sum(1 for img in images if len(img.get("boxes", [])) == 0)
    splits: Dict[str, int] = {}
    for img in images:
        sp = img.get("split", "unassigned")
        splits[sp] = splits.get(sp, 0) + 1
    return {
        "session_id": m["session_id"],
        "name": m["name"],
        "source_type": m.get("source_type", "folder"),
        "source_path": m.get("source_path", ""),
        "created_at": m.get("created_at", ""),
        "image_count": len(images),
        "box_count": total_boxes,
        "empty_image_count": empty_images,
        "class_count": len(classes),
        "splits": splits,
    }


def _parse_classes_from_root(root: Path) -> Dict[int, str]:
    """Read class id -> name mapping from data.yaml or classes.txt if present."""
    # Search root and 1 level deep for data.yaml / classes.txt
    candidates = [root] + [p for p in root.iterdir() if p.is_dir()]
    for base in candidates:
        for yaml_name in ("data.yaml", "dataset.yaml", "data.yml"):
            yp = base / yaml_name
            if yp.exists():
                try:
                    data = yaml.safe_load(yp.read_text(encoding="utf-8")) or {}
                    names = data.get("names")
                    if isinstance(names, list):
                        return {i: str(n) for i, n in enumerate(names)}
                    if isinstance(names, dict):
                        return {int(k): str(v) for k, v in names.items()}
                except Exception:
                    pass
        ct = base / "classes.txt"
        if ct.exists():
            lines = [ln.strip() for ln in ct.read_text(encoding="utf-8").splitlines() if ln.strip()]
            if lines:
                return {i: ln for i, ln in enumerate(lines)}
    return {}


def _detect_split_from_parts(parts: Tuple[str, ...]) -> str:
    lower = [p.lower() for p in parts]
    for p in lower:
        if p in ("train", "training"):
            return "train"
        if p in ("val", "valid", "validation"):
            return "val"
        if p in ("test", "testing"):
            return "test"
    return "unassigned"


def _find_label_for_image(img_path: Path, root: Path) -> Optional[Path]:
    """Locate corresponding .txt label file for an image across common YOLO layouts."""
    stem = img_path.stem
    # 1. Same directory
    same_dir = img_path.with_suffix(".txt")
    if same_dir.exists():
        return same_dir

    # 2. Replace 'images' segment with 'labels' in relative path
    rel = img_path.relative_to(root)
    parts = list(rel.parts)
    for idx in range(len(parts) - 1):
        if parts[idx].lower() == "images":
            lbl_parts = parts.copy()
            lbl_parts[idx] = "labels"
            cand = root.joinpath(*lbl_parts).with_suffix(".txt")
            if cand.exists():
                return cand

    # 3. Sibling labels/ directory
    cand2 = img_path.parent.parent / "labels" / f"{stem}.txt"
    if cand2.exists():
        return cand2

    # 4. Root labels/ directory
    cand3 = root / "labels" / f"{stem}.txt"
    if cand3.exists():
        return cand3

    return None


def _parse_yolo_label_file(lbl_path: Optional[Path]) -> List[Dict[str, Any]]:
    if not lbl_path or not lbl_path.exists():
        return []
    boxes: List[Dict[str, Any]] = []
    for raw in lbl_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        parts = raw.strip().split()
        if len(parts) < 5:
            continue
        try:
            cid = int(float(parts[0]))
            cx = max(0.0, min(1.0, float(parts[1])))
            cy = max(0.0, min(1.0, float(parts[2])))
            w = max(0.0001, min(1.0, float(parts[3])))
            h = max(0.0001, min(1.0, float(parts[4])))
            boxes.append({"class_id": cid, "cx": cx, "cy": cy, "w": w, "h": h})
        except ValueError:
            continue
    return boxes


def _ingest_directory(
    source_root: Path,
    name: str,
    source_type: str,
    source_path: str,
) -> Dict[str, Any]:
    # If zip extracted into a single top-level directory, unwrap it
    top_entries = [p for p in source_root.iterdir() if not p.name.startswith("__MACOSX") and not p.name.startswith(".")]
    if len(top_entries) == 1 and top_entries[0].is_dir():
        inner = top_entries[0]
        if any((inner / x).exists() for x in ("data.yaml", "classes.txt", "images", "train", "valid", "val")):
            source_root = inner

    session_id = f"remix_{uuid.uuid4().hex[:10]}"
    sd = _session_dir(session_id)
    img_out_dir = sd / "images"
    img_out_dir.mkdir(parents=True, exist_ok=True)

    class_map = _parse_classes_from_root(source_root)
    discovered_ids = set(class_map.keys())

    # Collect all image files
    all_images: List[Path] = []
    for p in sorted(source_root.rglob("*")):
        if p.is_file() and p.suffix.lower() in IMAGE_EXTS and "__MACOSX" not in p.parts:
            all_images.append(p)

    if not all_images:
        shutil.rmtree(sd, ignore_errors=True)
        raise ValueError("No image files (.jpg, .jpeg, .png, .webp, .bmp) found in dataset")

    images_meta: List[Dict[str, Any]] = []
    used_stored_names = set()

    for idx, img_path in enumerate(all_images):
        rel = img_path.relative_to(source_root)
        split = _detect_split_from_parts(rel.parts[:-1])
        lbl_path = _find_label_for_image(img_path, source_root)
        boxes = _parse_yolo_label_file(lbl_path)
        for b in boxes:
            discovered_ids.add(b["class_id"])

        try:
            with Image.open(img_path) as im:
                width, height = im.size
        except Exception:
            width, height = 0, 0

        stored_name = f"{idx:05d}_{img_path.name}"
        while stored_name in used_stored_names:
            stored_name = f"{idx:05d}_{uuid.uuid4().hex[:4]}_{img_path.name}"
        used_stored_names.add(stored_name)

        shutil.copy2(img_path, img_out_dir / stored_name)

        images_meta.append(
            {
                "id": f"img_{idx:05d}",
                "filename": img_path.name,
                "stored_name": stored_name,
                "split": split,
                "width": width,
                "height": height,
                "boxes": boxes,
            }
        )

    classes_list: List[Dict[str, Any]] = []
    for cid in sorted(discovered_ids):
        cname = class_map.get(cid, f"class_{cid}")
        classes_list.append(
            {
                "id": cid,
                "name": cname,
                "color": PALETTE[cid % len(PALETTE)],
            }
        )

    manifest = {
        "session_id": session_id,
        "name": name or source_root.name or "Remixed Dataset",
        "source_type": source_type,
        "source_path": source_path,
        "created_at": datetime.utcnow().isoformat() + "Z",
        "classes": classes_list,
        "images": images_meta,
    }
    save_manifest(session_id, manifest)
    return manifest


def load_from_folder(folder_path: str, name: Optional[str] = None) -> Dict[str, Any]:
    root = resolve_host_path(folder_path)
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"Folder not found: {folder_path}")
    return _ingest_directory(root, name or root.name, "folder", display_host_path(root))


def load_from_zip(zip_bytes: bytes, filename: str, name: Optional[str] = None) -> Dict[str, Any]:
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_zip = Path(tmpdir) / "upload.zip"
        tmp_zip.write_bytes(zip_bytes)
        extract_dir = Path(tmpdir) / "extracted"
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(tmp_zip, "r") as zf:
            zf.extractall(extract_dir)
        dataset_name = name or Path(filename).stem or "Uploaded Dataset"
        return _ingest_directory(extract_dir, dataset_name, "zip", filename)


def load_from_uploaded_files(
    files: List[Tuple[str, bytes]],
    name: Optional[str] = None,
) -> Dict[str, Any]:
    """Ingest a folder uploaded from the browser (preserving relative paths)."""
    if not files:
        raise ValueError("No files were uploaded")
    with tempfile.TemporaryDirectory() as tmpdir:
        root = Path(tmpdir)
        top_folder_name = ""
        for rel_path, content in files:
            # Sanitize relative path to prevent directory traversal
            clean_parts = [p for p in Path(rel_path).parts if p not in ("", ".", "..", "/", "\\")]
            if not clean_parts:
                continue
            if not top_folder_name and len(clean_parts) > 1:
                top_folder_name = clean_parts[0]
            dest = root.joinpath(*clean_parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)

        dataset_name = name or top_folder_name or "Uploaded Folder"
        return _ingest_directory(root, dataset_name, "folder_upload", top_folder_name or dataset_name)


def get_session_detail(session_id: str) -> Dict[str, Any]:
    m = load_manifest(session_id)
    class_box_counts: Dict[int, int] = {}
    class_image_counts: Dict[int, int] = {}
    for img in m["images"]:
        seen_in_img = set()
        for b in img.get("boxes", []):
            cid = b["class_id"]
            class_box_counts[cid] = class_box_counts.get(cid, 0) + 1
            if cid not in seen_in_img:
                class_image_counts[cid] = class_image_counts.get(cid, 0) + 1
                seen_in_img.add(cid)

    enriched_classes = []
    for c in sorted(m["classes"], key=lambda x: x["id"]):
        cid = c["id"]
        enriched_classes.append(
            {
                **c,
                "box_count": class_box_counts.get(cid, 0),
                "image_count": class_image_counts.get(cid, 0),
            }
        )

    return {
        **_summarize_manifest(m),
        "classes": enriched_classes,
        "images": m["images"],
    }


def add_class(session_id: str, name: str, class_id: Optional[int] = None, color: Optional[str] = None) -> Dict[str, Any]:
    clean_name = name.strip()
    if not clean_name:
        raise ValueError("Class name cannot be empty")
    m = load_manifest(session_id)
    existing_ids = {c["id"] for c in m["classes"]}
    existing_names = {c["name"].lower() for c in m["classes"]}
    if clean_name.lower() in existing_names:
        raise ValueError(f"Class '{clean_name}' already exists")

    if class_id is None:
        new_id = (max(existing_ids) + 1) if existing_ids else 0
    else:
        if class_id < 0:
            raise ValueError("Class ID must be >= 0")
        if class_id in existing_ids:
            raise ValueError(f"Class ID {class_id} is already in use")
        new_id = class_id

    new_cls = {
        "id": new_id,
        "name": clean_name,
        "color": color or PALETTE[new_id % len(PALETTE)],
    }
    m["classes"].append(new_cls)
    m["classes"].sort(key=lambda x: x["id"])
    save_manifest(session_id, m)
    return new_cls


def transform_classes(
    session_id: str,
    mappings: List[Dict[str, Any]],
    new_classes: Optional[List[Dict[str, Any]]] = None,
    compact_ids: bool = False,
    prune_empty_images: bool = False,
) -> Dict[str, Any]:
    """
    Apply bulk class operations in a single atomic pass:
    - keep / rename / remap ID / merge / delete existing classes
    - add new classes
    - optionally compact IDs to 0..N-1
    - optionally prune images that now have 0 boxes
    """
    m = load_manifest(session_id)
    old_classes_by_id = {c["id"]: c for c in m["classes"]}

    # Build source_id -> target_id (or None for delete)
    id_map: Dict[int, Optional[int]] = {}
    target_classes: Dict[int, Dict[str, Any]] = {}

    for mp in mappings:
        src_id = int(mp["source_id"])
        action = mp.get("action", "keep")
        if action == "delete":
            id_map[src_id] = None
            continue

        tgt_id = int(mp["target_id"]) if mp.get("target_id") is not None else src_id
        if tgt_id < 0:
            raise ValueError(f"Target class ID must be >= 0 (got {tgt_id})")

        orig = old_classes_by_id.get(src_id, {"id": src_id, "name": f"class_{src_id}", "color": PALETTE[src_id % len(PALETTE)]})
        tgt_name = (mp.get("target_name") or orig["name"]).strip()
        if not tgt_name:
            raise ValueError(f"Class name for ID {tgt_id} cannot be empty")
        tgt_color = mp.get("color") or orig.get("color") or PALETTE[tgt_id % len(PALETTE)]

        id_map[src_id] = tgt_id
        # First mapping to claim tgt_id sets its name/color (merge shares tgt_id)
        if tgt_id not in target_classes:
            target_classes[tgt_id] = {"id": tgt_id, "name": tgt_name, "color": tgt_color}

    # Include any existing classes not mentioned in mappings as 'keep'
    for cid, c in old_classes_by_id.items():
        if cid not in id_map:
            id_map[cid] = cid
            if cid not in target_classes:
                target_classes[cid] = dict(c)

    # Add new classes
    for nc in new_classes or []:
        cname = nc["name"].strip()
        if not cname:
            continue
        cid = int(nc["id"]) if nc.get("id") is not None else (max(target_classes.keys(), default=-1) + 1)
        if cid < 0:
            raise ValueError(f"New class ID must be >= 0 (got {cid})")
        if cid in target_classes:
            raise ValueError(f"Class ID {cid} conflicts with an existing/remapped class")
        target_classes[cid] = {
            "id": cid,
            "name": cname,
            "color": nc.get("color") or PALETTE[cid % len(PALETTE)],
        }

    # Optional compaction to 0..N-1
    compact_map: Dict[int, int] = {}
    if compact_ids:
        sorted_ids = sorted(target_classes.keys())
        new_target_classes: Dict[int, Dict[str, Any]] = {}
        for new_idx, old_tgt_id in enumerate(sorted_ids):
            compact_map[old_tgt_id] = new_idx
            c = dict(target_classes[old_tgt_id])
            c["id"] = new_idx
            new_target_classes[new_idx] = c
        target_classes = new_target_classes
        # Compose id_map -> compact_map
        for src_id, tgt_id in list(id_map.items()):
            if tgt_id is not None:
                id_map[src_id] = compact_map[tgt_id]

    # Transform boxes on all images
    sd = _session_dir(session_id)
    new_images: List[Dict[str, Any]] = []
    deleted_images = 0

    for img in m["images"]:
        new_boxes = []
        for b in img.get("boxes", []):
            mapped = id_map.get(b["class_id"], b["class_id"])
            if mapped is None:
                continue
            new_boxes.append({**b, "class_id": mapped})

        if prune_empty_images and len(new_boxes) == 0:
            img_file = sd / "images" / img["stored_name"]
            if img_file.exists():
                img_file.unlink()
            deleted_images += 1
            continue

        img["boxes"] = new_boxes
        new_images.append(img)

    m["classes"] = sorted(target_classes.values(), key=lambda x: x["id"])
    m["images"] = new_images
    save_manifest(session_id, m)
    return {
        "ok": True,
        "deleted_images": deleted_images,
        "detail": get_session_detail(session_id),
    }


def delete_images(session_id: str, image_ids: Optional[List[str]] = None, delete_empty: bool = False) -> Dict[str, Any]:
    m = load_manifest(session_id)
    sd = _session_dir(session_id)
    to_delete = set(image_ids or [])

    kept: List[Dict[str, Any]] = []
    removed_count = 0
    for img in m["images"]:
        should_remove = (img["id"] in to_delete) or (delete_empty and len(img.get("boxes", [])) == 0)
        if should_remove:
            img_file = sd / "images" / img["stored_name"]
            if img_file.exists():
                img_file.unlink()
            removed_count += 1
        else:
            kept.append(img)

    m["images"] = kept
    save_manifest(session_id, m)
    return {"ok": True, "removed_count": removed_count, "detail": get_session_detail(session_id)}


def update_image_boxes(session_id: str, image_id: str, boxes: List[Dict[str, Any]]) -> Dict[str, Any]:
    m = load_manifest(session_id)
    valid_cids = {c["id"] for c in m["classes"]}
    clean_boxes: List[Dict[str, Any]] = []
    for b in boxes:
        cid = int(b["class_id"])
        if cid not in valid_cids:
            raise ValueError(f"Unknown class ID {cid}")
        cx = max(0.0, min(1.0, float(b["cx"])))
        cy = max(0.0, min(1.0, float(b["cy"])))
        w = max(0.0005, min(1.0, float(b["w"])))
        h = max(0.0005, min(1.0, float(b["h"])))
        clean_boxes.append({"class_id": cid, "cx": cx, "cy": cy, "w": w, "h": h})

    found = False
    for img in m["images"]:
        if img["id"] == image_id:
            img["boxes"] = clean_boxes
            found = True
            break
    if not found:
        raise FileNotFoundError(f"Image '{image_id}' not found")

    save_manifest(session_id, m)
    return {"ok": True, "detail": get_session_detail(session_id)}


def _build_yaml_and_classes(
    m: Dict[str, Any],
    splits_present: List[str],
    base_path: Optional[str] = None,
) -> Tuple[str, str]:
    classes_sorted = sorted(m["classes"], key=lambda x: x["id"])
    classes_txt = "\n".join(c["name"] for c in classes_sorted) + ("\n" if classes_sorted else "")

    def _split_path(rel: str) -> str:
        if base_path:
            return f"{base_path.rstrip('/')}/{rel}"
        return rel

    lines: List[str] = []
    has_named = any(sp in ("train", "val", "test") for sp in splits_present)
    if has_named:
        train_rel = "train/images" if "train" in splits_present else ("val/images" if "val" in splits_present else "test/images")
        val_rel = "val/images" if "val" in splits_present else ("test/images" if "test" in splits_present else train_rel)
        lines.append(f"train: {_split_path(train_rel)}")
        lines.append(f"val: {_split_path(val_rel)}")
        if "test" in splits_present:
            lines.append(f"test: {_split_path('test/images')}")
    else:
        lines.append(f"train: {_split_path('images')}")
        lines.append(f"val: {_split_path('images')}")

    lines.append("")
    lines.append(f"nc: {len(classes_sorted)}")

    is_contiguous = [c["id"] for c in classes_sorted] == list(range(len(classes_sorted)))
    if not classes_sorted:
        lines.append("names: []")
    elif is_contiguous:
        quoted = [f"'{c['name'].replace(chr(39), chr(39)*2)}'" for c in classes_sorted]
        if len(quoted) == 1:
            lines.append(f"names: [{quoted[0]}]")
        else:
            lines.append(f"names: [{quoted[0]},")
            for q in quoted[1:-1]:
                lines.append(f"{q},")
            lines.append(f"{quoted[-1]}]")
    else:
        names_dict = {int(c["id"]): c["name"] for c in classes_sorted}
        lines.append(yaml.safe_dump({"names": names_dict}, sort_keys=False).rstrip())

    return "\n".join(lines) + "\n", classes_txt


def _compute_export_stem(
    orig_filename: str,
    idx: int,
    rename_mode: str,
    rename_value: str,
    datetime_str: str,
    add_datetime_prefix: bool,
) -> str:
    orig_stem = Path(orig_filename).stem
    val = rename_value.strip()

    if rename_mode == "prefix" and val:
        stem = f"{val}_{orig_stem}"
    elif rename_mode == "suffix" and val:
        stem = f"{orig_stem}_{val}"
    elif rename_mode == "full":
        stem = f"{val}_{idx}" if val else f"{idx}"
    elif rename_mode == "datetime_prefix":
        stem = f"{datetime_str}_{orig_stem}"
    else:
        stem = orig_stem

    if add_datetime_prefix and rename_mode != "datetime_prefix":
        stem = f"{datetime_str}_{stem}"

    # Sanitize unsafe path characters
    safe = "".join(c if c.isalnum() or c in ("-", "_", ".") else "_" for c in stem).strip("._")
    return safe or f"img_{idx}"


def export_to_zip_bytes(
    session_id: str,
    rename_mode: str = "none",
    rename_value: str = "",
    add_datetime_prefix: bool = False,
) -> Tuple[bytes, str]:
    import io

    m = load_manifest(session_id)
    sd = _session_dir(session_id)
    splits_present = sorted({img.get("split", "unassigned") for img in m["images"]})
    has_named_splits = any(sp in ("train", "val", "test") for sp in splits_present)

    data_yaml, classes_txt = _build_yaml_and_classes(
        m,
        splits_present if has_named_splits else [],
        base_path=display_host_path(out),
    )
    datetime_str = datetime.now().strftime("%Y%m%d_%H%M")

    buf = io.BytesIO()
    used_stems: set[str] = set()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("data.yaml", data_yaml)
        zf.writestr("classes.txt", classes_txt)

        for idx, img in enumerate(m["images"], start=1):
            sp = img.get("split", "unassigned")
            prefix = f"{sp}/" if has_named_splits and sp in ("train", "val", "test") else ("unassigned/" if has_named_splits else "")
            ext = Path(img["filename"]).suffix or ".jpg"

            base_stem = _compute_export_stem(
                img["filename"], idx, rename_mode, rename_value, datetime_str, add_datetime_prefix
            )
            stem = base_stem
            key = f"{prefix}{stem}"
            if key in used_stems:
                stem = f"{base_stem}_{img['id']}"
                key = f"{prefix}{stem}"
            used_stems.add(key)

            # Exact same stem for BOTH image and label file
            img_arc = f"{prefix}images/{stem}{ext}"
            lbl_arc = f"{prefix}labels/{stem}.txt"

            src_file = sd / "images" / img["stored_name"]
            if src_file.exists():
                zf.write(src_file, img_arc)

            lines = [
                f"{b['class_id']} {b['cx']:.6f} {b['cy']:.6f} {b['w']:.6f} {b['h']:.6f}"
                for b in img.get("boxes", [])
            ]
            zf.writestr(lbl_arc, "\n".join(lines) + ("\n" if lines else ""))

    safe_name = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in m["name"]).strip("_") or "remixed_dataset"
    return buf.getvalue(), f"{safe_name}_yolo.zip"


def export_to_folder(
    session_id: str,
    output_dir: str,
    overwrite: bool = False,
    rename_mode: str = "none",
    rename_value: str = "",
    add_datetime_prefix: bool = False,
) -> Dict[str, Any]:
    out = resolve_host_path(output_dir)
    _ensure_writable_host_mount(out, output_dir)
    if out.exists() and any(out.iterdir()) and not overwrite:
        raise ValueError(f"Output folder '{out}' already exists and is not empty. Enable overwrite or choose a new folder.")
    out.mkdir(parents=True, exist_ok=True)
    uid_gid = _get_host_uid_gid()
    _chown_host(out, uid_gid)

    m = load_manifest(session_id)
    sd = _session_dir(session_id)
    splits_present = sorted({img.get("split", "unassigned") for img in m["images"]})
    has_named_splits = any(sp in ("train", "val", "test") for sp in splits_present)
    data_yaml, classes_txt = _build_yaml_and_classes(
        m,
        splits_present if has_named_splits else [],
        base_path=display_host_path(out),
    )
    datetime_str = datetime.now().strftime("%Y%m%d_%H%M")

    (out / "data.yaml").write_text(data_yaml, encoding="utf-8")
    _chown_host(out / "data.yaml", uid_gid)
    (out / "classes.txt").write_text(classes_txt, encoding="utf-8")
    _chown_host(out / "classes.txt", uid_gid)

    used_stems: set[str] = set()
    written_images = 0
    created_dirs: set[Path] = set()
    for idx, img in enumerate(m["images"], start=1):
        sp = img.get("split", "unassigned")
        prefix = Path(sp) if has_named_splits and sp in ("train", "val", "test") else (Path("unassigned") if has_named_splits else Path("."))
        ext = Path(img["filename"]).suffix or ".jpg"

        base_stem = _compute_export_stem(
            img["filename"], idx, rename_mode, rename_value, datetime_str, add_datetime_prefix
        )
        stem = base_stem
        key = f"{prefix}/{stem}"
        if key in used_stems:
            stem = f"{base_stem}_{img['id']}"
            key = f"{prefix}/{stem}"
        used_stems.add(key)

        # Exact same stem for BOTH image and label file
        img_dest = out / prefix / "images" / f"{stem}{ext}"
        lbl_dest = out / prefix / "labels" / f"{stem}.txt"
        for d in (out / prefix, img_dest.parent, lbl_dest.parent):
            if d not in created_dirs:
                d.mkdir(parents=True, exist_ok=True)
                _chown_host(d, uid_gid)
                created_dirs.add(d)

        src_file = sd / "images" / img["stored_name"]
        if src_file.exists():
            shutil.copy2(src_file, img_dest)
            _chown_host(img_dest, uid_gid)
            written_images += 1

        lines = [
            f"{b['class_id']} {b['cx']:.6f} {b['cy']:.6f} {b['w']:.6f} {b['h']:.6f}"
            for b in img.get("boxes", [])
        ]
        lbl_dest.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        _chown_host(lbl_dest, uid_gid)

    return {"ok": True, "output_path": display_host_path(out), "written_images": written_images}
