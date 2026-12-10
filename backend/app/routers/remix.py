from typing import List, Literal, Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from ..services import remix_service

router = APIRouter(prefix="/api/remix", tags=["remix"])


class RemixLoadFolderRequest(BaseModel):
    folder_path: str
    name: Optional[str] = None


class RemixClassMapping(BaseModel):
    source_id: int
    action: Literal["keep", "remap", "delete"] = "keep"
    target_id: Optional[int] = None
    target_name: Optional[str] = None
    color: Optional[str] = None


class RemixNewClass(BaseModel):
    id: Optional[int] = None
    name: str = Field(..., min_length=1, max_length=80)
    color: Optional[str] = None


class RemixTransformRequest(BaseModel):
    mappings: List[RemixClassMapping]
    new_classes: List[RemixNewClass] = []
    compact_ids: bool = False
    prune_empty_images: bool = False


class RemixAddClassRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    id: Optional[int] = None
    color: Optional[str] = None


class RemixDeleteImagesRequest(BaseModel):
    image_ids: List[str] = []
    delete_empty: bool = False


class RemixBox(BaseModel):
    class_id: int
    cx: float = Field(..., ge=0, le=1)
    cy: float = Field(..., ge=0, le=1)
    w: float = Field(..., gt=0, le=1)
    h: float = Field(..., gt=0, le=1)


class RemixUpdateBoxesRequest(BaseModel):
    boxes: List[RemixBox]


class RemixExportFolderRequest(BaseModel):
    output_dir: str
    overwrite: bool = False
    rename_mode: Literal["none", "prefix", "suffix", "full", "datetime_prefix"] = "none"
    rename_value: str = ""
    add_datetime_prefix: bool = False


class RemixCreateFolderRequest(BaseModel):
    parent_path: str
    folder_name: str = Field(..., min_length=1, max_length=120)


@router.get("/sessions")
def list_remix_sessions():
    return remix_service.list_sessions()


@router.get("/browse")
def browse_remix_folders(path: Optional[str] = None):
    try:
        return remix_service.browse_folders(path)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/mkdir")
def create_remix_folder(payload: RemixCreateFolderRequest):
    try:
        return remix_service.create_folder(payload.parent_path, payload.folder_name)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/load-folder")
def load_folder(payload: RemixLoadFolderRequest):
    try:
        m = remix_service.load_from_folder(payload.folder_path, payload.name)
        return remix_service.get_session_detail(m["session_id"])
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/load-zip")
async def load_zip(file: UploadFile = File(...), name: Optional[str] = Form(None)):
    try:
        data = await file.read()
        if not data:
            raise HTTPException(400, "Uploaded zip file is empty")
        m = remix_service.load_from_zip(data, file.filename or "dataset.zip", name)
        return remix_service.get_session_detail(m["session_id"])
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(400, f"Failed to read zip dataset: {e}")


@router.post("/load-files")
async def load_uploaded_files(
    files: List[UploadFile] = File(...),
    relative_paths: List[str] = Form(...),
    name: Optional[str] = Form(None),
):
    try:
        payload: list[tuple[str, bytes]] = []
        for idx, uf in enumerate(files):
            rel = relative_paths[idx] if idx < len(relative_paths) else (uf.filename or f"file_{idx}")
            content = await uf.read()
            payload.append((rel, content))
        m = remix_service.load_from_uploaded_files(payload, name)
        return remix_service.get_session_detail(m["session_id"])
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(400, f"Failed to load uploaded folder: {e}")


@router.get("/{session_id}")
def get_session(session_id: str):
    try:
        return remix_service.get_session_detail(session_id)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str):
    try:
        remix_service.delete_session(session_id)
        return {"ok": True}
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/{session_id}/image/{image_id}")
def serve_remix_image(session_id: str, image_id: str):
    try:
        m = remix_service.load_manifest(session_id)
        img = next((i for i in m["images"] if i["id"] == image_id), None)
        if not img:
            raise HTTPException(404, "Image not found")
        img_path = remix_service._session_dir(session_id) / "images" / img["stored_name"]
        if not img_path.exists():
            raise HTTPException(404, "Image file missing on disk")
        return FileResponse(str(img_path))
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))


@router.post("/{session_id}/classes/add")
def add_remix_class(session_id: str, payload: RemixAddClassRequest):
    try:
        cls = remix_service.add_class(session_id, payload.name, payload.id, payload.color)
        return {"class": cls, "detail": remix_service.get_session_detail(session_id)}
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/{session_id}/classes/transform")
def transform_remix_classes(session_id: str, payload: RemixTransformRequest):
    try:
        return remix_service.transform_classes(
            session_id=session_id,
            mappings=[mp.model_dump() for mp in payload.mappings],
            new_classes=[nc.model_dump() for nc in payload.new_classes],
            compact_ids=payload.compact_ids,
            prune_empty_images=payload.prune_empty_images,
        )
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/{session_id}/images/delete")
def delete_remix_images(session_id: str, payload: RemixDeleteImagesRequest):
    try:
        return remix_service.delete_images(
            session_id=session_id,
            image_ids=payload.image_ids,
            delete_empty=payload.delete_empty,
        )
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.put("/{session_id}/images/{image_id}/boxes")
def update_remix_image_boxes(session_id: str, image_id: str, payload: RemixUpdateBoxesRequest):
    try:
        return remix_service.update_image_boxes(
            session_id=session_id,
            image_id=image_id,
            boxes=[b.model_dump() for b in payload.boxes],
        )
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/{session_id}/export/zip")
def export_remix_zip(
    session_id: str,
    rename_mode: Literal["none", "prefix", "suffix", "full", "datetime_prefix"] = "none",
    rename_value: str = "",
    add_datetime_prefix: bool = False,
):
    try:
        data, filename = remix_service.export_to_zip_bytes(
            session_id,
            rename_mode=rename_mode,
            rename_value=rename_value,
            add_datetime_prefix=add_datetime_prefix,
        )
        return Response(
            content=data,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))


@router.post("/{session_id}/export/folder")
def export_remix_folder(session_id: str, payload: RemixExportFolderRequest):
    try:
        return remix_service.export_to_folder(
            session_id,
            payload.output_dir,
            payload.overwrite,
            rename_mode=payload.rename_mode,
            rename_value=payload.rename_value,
            add_datetime_prefix=payload.add_datetime_prefix,
        )
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))
