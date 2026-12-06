"""Document Management Endpoints"""
from typing import List, Optional
from uuid import UUID
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
import structlog
import aiofiles
import os
from pathlib import Path

from app.database import get_db
from app.models.document import Document, DocumentStatus, DocumentCategory, DocumentType, OCRStatus
from app.models.audit import Audit
from app.models.user import User
from app.core.security import get_current_user, require_permission
from app.core.exceptions import NotFoundError, ValidationError, DocumentProcessingError
from app.config import settings
from app.services.document_processor import DocumentProcessor

logger = structlog.get_logger()

router = APIRouter()


# Pydantic schemas
class DocumentResponse(BaseModel):
    id: UUID
    audit_id: Optional[UUID]
    filename: str
    original_filename: str
    file_size: int
    mime_type: str
    document_type: DocumentType
    category: Optional[DocumentCategory]
    status: DocumentStatus
    ocr_status: OCRStatus
    page_count: Optional[int]
    metadata: dict
    uploaded_by: Optional[UUID]
    uploaded_by_name: Optional[str] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class DocumentUpdate(BaseModel):
    category: Optional[DocumentCategory] = None
    metadata: Optional[dict] = None


# Ensure upload directory exists
UPLOAD_DIR = Path(settings.UPLOAD_DIR)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

QUARANTINE_DIR = Path(settings.QUARANTINE_DIR)
QUARANTINE_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED, summary="Upload document")
async def upload_document(
    audit_id: Optional[UUID] = Form(None),
    category: Optional[DocumentCategory] = Form(None),
    file: UploadFile = File(...),
    current_user: User = Depends(require_permission("documents", "create")),
    db: AsyncSession = Depends(get_db),
) -> DocumentResponse:
    """Upload a document for processing"""
    # Validate file size
    if file.size and file.size > settings.MAX_FILE_SIZE:
        raise ValidationError(f"File size exceeds maximum allowed ({settings.MAX_FILE_SIZE / 1024 / 1024:.0f}MB)")

    # Validate MIME type
    if file.content_type not in settings.ALLOWED_FILE_TYPES:
        raise ValidationError(f"File type not allowed: {file.content_type}")

    # Verify audit if provided
    if audit_id:
        audit_result = await db.execute(select(Audit).where(Audit.id == audit_id))
        audit = audit_result.scalar_one_or_none()
        if not audit:
            raise NotFoundError("Audit", str(audit_id))

        # Check access
        if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
            if audit.lead_auditor_id != current_user.id and str(current_user.id) not in (audit.assigned_team or []):
                raise HTTPException(status_code=403, detail="Access denied to this audit")

    # Determine document type from MIME type
    mime_to_type = {
        "application/pdf": DocumentType.PDF,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": DocumentType.WORD,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": DocumentType.EXCEL,
        "text/csv": DocumentType.CSV,
        "image/png": DocumentType.IMAGE,
        "image/jpeg": DocumentType.IMAGE,
        "image/tiff": DocumentType.IMAGE,
        "image/bmp": DocumentType.IMAGE,
    }
    document_type = mime_to_type.get(file.content_type, DocumentType.OTHER)

    # Generate unique filename
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    safe_filename = f"{timestamp}_{file.filename}"
    file_path = UPLOAD_DIR / safe_filename

    # Save file
    try:
        async with aiofiles.open(file_path, "wb") as f:
            content = await file.read()
            await f.write(content)
    except Exception as e:
        logger.error("Failed to save uploaded file", error=str(e))
        raise DocumentProcessingError("Failed to save file")

    # Create document record
    document = Document(
        audit_id=audit_id,
        filename=safe_filename,
        original_filename=file.filename,
        file_path=str(file_path),
        file_size=file.size or len(content),
        mime_type=file.content_type,
        document_type=document_type,
        category=category,
        status=DocumentStatus.UPLOADED,
        ocr_status=OCRStatus.PENDING if document_type in [DocumentType.PDF, DocumentType.IMAGE, DocumentType.SCANNED] else OCRStatus.NOT_REQUIRED,
        uploaded_by=current_user.id,
    )
    db.add(document)
    await db.commit()
    await db.refresh(document)

    # Queue document for processing
    from app.worker import process_document_task
    process_document_task.delay(str(document.id))

    logger.info("Document uploaded", document_id=str(document.id), filename=file.filename, by=str(current_user.id))

    return DocumentResponse(
        id=document.id,
        audit_id=document.audit_id,
        filename=document.filename,
        original_filename=document.original_filename,
        file_size=document.file_size,
        mime_type=document.mime_type,
        document_type=document.document_type,
        category=document.category,
        status=document.status,
        ocr_status=document.ocr_status,
        page_count=document.page_count,
        metadata=document.metadata,
        uploaded_by=document.uploaded_by,
        uploaded_by_name=current_user.full_name,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
    )


@router.get("", response_model=DocumentListResponse, summary="List documents")
async def list_documents(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    audit_id: Optional[UUID] = Query(None),
    status: Optional[DocumentStatus] = Query(None),
    category: Optional[DocumentCategory] = Query(None),
    document_type: Optional[DocumentType] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(require_permission("documents", "read")),
    db: AsyncSession = Depends(get_db),
) -> DocumentListResponse:
    """List documents with pagination and filters"""
    query = select(Document).options(selectinload(Document.uploaded_by_user))

    if audit_id:
        query = query.where(Document.audit_id == audit_id)
    if status:
        query = query.where(Document.status == status)
    if category:
        query = query.where(Document.category == category)
    if document_type:
        query = query.where(Document.document_type == document_type)
    if search:
        query = query.where(
            or_(
                Document.original_filename.ilike(f"%{search}%"),
                Document.filename.ilike(f"%{search}%"),
            )
        )

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Apply pagination
    query = query.order_by(Document.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    documents = result.scalars().all()

    doc_responses = []
    for doc in documents:
        doc_responses.append(DocumentResponse(
            id=doc.id,
            audit_id=doc.audit_id,
            filename=doc.filename,
            original_filename=doc.original_filename,
            file_size=doc.file_size,
            mime_type=doc.mime_type,
            document_type=doc.document_type,
            category=doc.category,
            status=doc.status,
            ocr_status=doc.ocr_status,
            page_count=doc.page_count,
            metadata=doc.metadata,
            uploaded_by=doc.uploaded_by,
            uploaded_by_name=doc.uploaded_by_user.full_name if doc.uploaded_by_user else None,
            created_at=doc.created_at.isoformat(),
            updated_at=doc.updated_at.isoformat(),
        ))

    return DocumentListResponse(
        documents=doc_responses,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/{document_id}", response_model=DocumentResponse, summary="Get document by ID")
async def get_document(
    document_id: UUID,
    current_user: User = Depends(require_permission("documents", "read")),
    db: AsyncSession = Depends(get_db),
) -> DocumentResponse:
    """Get document by ID"""
    result = await db.execute(
        select(Document).options(selectinload(Document.uploaded_by_user)).where(Document.id == document_id)
    )
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    return DocumentResponse(
        id=document.id,
        audit_id=document.audit_id,
        filename=document.filename,
        original_filename=document.original_filename,
        file_size=document.file_size,
        mime_type=document.mime_type,
        document_type=document.document_type,
        category=document.category,
        status=document.status,
        ocr_status=document.ocr_status,
        page_count=document.page_count,
        metadata=document.metadata,
        uploaded_by=document.uploaded_by,
        uploaded_by_name=document.uploaded_by_user.full_name if document.uploaded_by_user else None,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
    )


@router.get("/{document_id}/content", summary="Get document extracted content")
async def get_document_content(
    document_id: UUID,
    current_user: User = Depends(require_permission("documents", "read")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get document extracted text content"""
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    if document.status != DocumentStatus.PROCESSED:
        raise ValidationError("Document not yet processed")

    return {
        "document_id": str(document.id),
        "extracted_text": document.extracted_text,
        "page_count": document.page_count,
        "metadata": document.metadata,
    }


@router.get("/{document_id}/download", summary="Download document")
async def download_document(
    document_id: UUID,
    current_user: User = Depends(require_permission("documents", "read")),
    db: AsyncSession = Depends(get_db),
):
    """Download original document file"""
    from fastapi.responses import FileResponse

    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    file_path = Path(document.file_path)
    if not file_path.exists():
        raise NotFoundError("File", "File not found on disk")

    return FileResponse(
        path=file_path,
        filename=document.original_filename,
        media_type=document.mime_type,
    )


@router.patch("/{document_id}", response_model=DocumentResponse, summary="Update document metadata")
async def update_document(
    document_id: UUID,
    document_data: DocumentUpdate,
    current_user: User = Depends(require_permission("documents", "update")),
    db: AsyncSession = Depends(get_db),
) -> DocumentResponse:
    """Update document metadata"""
    result = await db.execute(
        select(Document).options(selectinload(Document.uploaded_by_user)).where(Document.id == document_id)
    )
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if document.uploaded_by != current_user.id:
            raise HTTPException(status_code=403, detail="Only the uploader or managers can update this document")

    if document_data.category is not None:
        document.category = document_data.category
    if document_data.metadata is not None:
        document.metadata = document_data.metadata

    await db.commit()
    await db.refresh(document, ["uploaded_by_user"])

    logger.info("Document updated", document_id=str(document.id), by=str(current_user.id))

    return DocumentResponse(
        id=document.id,
        audit_id=document.audit_id,
        filename=document.filename,
        original_filename=document.original_filename,
        file_size=document.file_size,
        mime_type=document.mime_type,
        document_type=document.document_type,
        category=document.category,
        status=document.status,
        ocr_status=document.ocr_status,
        page_count=document.page_count,
        metadata=document.metadata,
        uploaded_by=document.uploaded_by,
        uploaded_by_name=document.uploaded_by_user.full_name if document.uploaded_by_user else None,
        created_at=document.created_at.isoformat(),
        updated_at=document.updated_at.isoformat(),
    )


@router.post("/{document_id}/reprocess", summary="Reprocess document")
async def reprocess_document(
    document_id: UUID,
    current_user: User = Depends(require_permission("documents", "update")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Reprocess document (OCR, extraction, chunking)"""
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    # Check access
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if document.uploaded_by != current_user.id:
            raise HTTPException(status_code=403, detail="Only the uploader or managers can reprocess this document")

    # Reset status and queue for processing
    document.status = DocumentStatus.UPLOADED
    document.ocr_status = OCRStatus.PENDING if document.document_type in [DocumentType.PDF, DocumentType.IMAGE, DocumentType.SCANNED] else OCRStatus.NOT_REQUIRED
    document.extracted_text = None
    await db.commit()

    from app.worker import process_document_task
    process_document_task.delay(str(document.id))

    logger.info("Document reprocessing queued", document_id=str(document.id), by=str(current_user.id))

    return {"message": "Document queued for reprocessing", "document_id": str(document.id)}


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete document")
async def delete_document(
    document_id: UUID,
    current_user: User = Depends(require_role("admin", "audit_manager")),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete document (admin or audit_manager)"""
    from app.models.user import UserRole

    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    if not document:
        raise NotFoundError("Document", str(document_id))

    # Delete file from disk
    file_path = Path(document.file_path)
    if file_path.exists():
        try:
            file_path.unlink()
        except Exception as e:
            logger.warning("Failed to delete file from disk", error=str(e))

    await db.delete(document)
    await db.commit()

    logger.info("Document deleted", document_id=str(document_id), by=str(current_user.id)


# Import Pydantic BaseModel at the end to avoid circular imports
from pydantic import BaseModel