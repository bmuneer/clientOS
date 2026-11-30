from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from .config import get_settings
from .models import Record
from .records import get_record, serialize
from .schemas import Knowledge
from .security import Actor, DB, audit, require_role

router = APIRouter(tags=["Knowledge"])
settings = get_settings()
ALLOWED = {".txt", ".md", ".csv", ".pdf", ".docx"}


@router.post("/knowledge/upload", status_code=201)
async def upload_source(user: Actor, db: DB, file: UploadFile = File(...)):
    require_role(user, "owner", "admin", "manager", "member")
    filename = Path((file.filename or "source").replace("\\", "/")).name
    filename = "".join(char for char in filename if char.isprintable())[:250]
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(415, "Supported file types: PDF, DOCX, TXT, Markdown, CSV")
    root = Path(settings.upload_directory).resolve()
    root.mkdir(parents=True, exist_ok=True)
    target = root / f"{uuid4()}{suffix}"
    size = 0
    content = bytearray()
    try:
        with target.open("xb") as output:
            while chunk := await file.read(64 * 1024):
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(413, "The maximum file size is 10 MB")
                await run_in_threadpool(output.write, chunk)
                if suffix in {".txt", ".md", ".csv"} and len(content) < 20000:
                    content.extend(chunk[:20000 - len(content)])
        if size == 0:
            raise HTTPException(422, "The uploaded file is empty")
        with target.open("rb") as source:
            signature = source.read(8)
        if suffix == ".pdf" and not signature.startswith(b"%PDF-"):
            raise HTTPException(415, "The file is not a valid PDF")
        if suffix == ".docx" and not signature.startswith(b"PK"):
            raise HTTPException(415, "The file is not a valid DOCX")
        data = Knowledge(name=filename, type="Document", filename=filename, size=size,
                         status="In review" if suffix in {".pdf", ".docx"} else "Ready",
                         content=content.decode("utf-8", errors="replace")).model_dump(mode="json")
        data["_storage_file"] = target.name
        record = Record(workspace_id=user.workspace_id, kind="knowledge", name=filename,
                        status=data["status"], data=data)
        db.add(record)
        await db.flush()
        audit(db, user, "knowledge.uploaded", record.id, size=size)
        await db.commit()
        return serialize(record)
    except BaseException:
        target.unlink(missing_ok=True)
        raise
    finally:
        await file.close()


@router.get("/knowledge/{record_id}/download")
async def download_source(record_id: str, user: Actor, db: DB):
    record = await get_record("knowledge", record_id, user, db)
    storage = record.data.get("_storage_file")
    if not storage:
        raise HTTPException(404, "This source has no uploaded file")
    target = Path(settings.upload_directory).resolve() / Path(storage).name
    if not target.is_file():
        raise HTTPException(404, "Source file is unavailable")
    return FileResponse(target, filename=record.data.get("filename", "source"),
                        media_type="application/octet-stream", headers={"X-Content-Type-Options": "nosniff"})
