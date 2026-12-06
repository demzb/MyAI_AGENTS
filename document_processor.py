"""Document Processing Service"""
import asyncio
import hashlib
import json
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path
from uuid import UUID
import structlog

import pdfplumber
import fitz  # pymupdf
from docx import Document as DocxDocument
import openpyxl
import pandas as pd
from PIL import Image
import pytesseract
from pdf2image import convert_from_path

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.document import Document, DocumentStatus, DocumentType, OCRStatus, DocumentChunk
from app.services.embedding_service import EmbeddingService

logger = structlog.get_logger()


class DocumentProcessor:
    """Process uploaded documents: extract text, OCR, chunk, embed"""

    def __init__(self):
        self.embedding_service = EmbeddingService()

    async def process_document(self, document_id: UUID) -> bool:
        """Main processing pipeline for a document"""
        async with AsyncSessionLocal() as db:
            from sqlalchemy import select
            result = await db.execute(select(Document).where(Document.id == document_id))
            document = result.scalar_one_or_none()

            if not document:
                logger.error("Document not found", document_id=str(document_id))
                return False

            try:
                # Update status to processing
                document.status = DocumentStatus.PROCESSING
                await db.commit()

                # Extract text based on document type
                extracted_text, metadata, page_count = await self._extract_text(document)

                # Update document with extracted content
                document.extracted_text = extracted_text
                document.metadata = metadata
                document.page_count = page_count
                document.status = DocumentStatus.PROCESSED
                document.ocr_status = OCRStatus.COMPLETED if document.ocr_status == OCRStatus.PENDING else document.ocr_status
                await db.commit()

                # Chunk and embed
                await self._chunk_and_embed(document, db)

                logger.info("Document processed successfully", document_id=str(document_id))
                return True

            except Exception as e:
                logger.error("Document processing failed", document_id=str(document_id), error=str(e))
                document.status = DocumentStatus.FAILED
                document.ocr_status = OCRStatus.FAILED
                await db.commit()
                return False

    async def _extract_text(self, document: Document) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from document based on type"""
        file_path = Path(document.file_path)

        if document.document_type == DocumentType.PDF:
            return await self._extract_pdf(file_path)
        elif document.document_type == DocumentType.WORD:
            return await self._extract_word(file_path)
        elif document.document_type == DocumentType.EXCEL:
            return await self._extract_excel(file_path)
        elif document.document_type == DocumentType.CSV:
            return await self._extract_csv(file_path)
        elif document.document_type in [DocumentType.IMAGE, DocumentType.SCANNED]:
            return await self._extract_image(file_path)
        else:
            raise ValueError(f"Unsupported document type: {document.document_type}")

    async def _extract_pdf(self, file_path: Path) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from PDF using pdfplumber and fallback to OCR"""
        text_parts = []
        metadata = {"pages": []}
        page_count = 0

        try:
            # First try pdfplumber (better for text-based PDFs)
            with pdfplumber.open(file_path) as pdf:
                page_count = len(pdf.pages)
                for i, page in enumerate(pdf.pages):
                    page_text = page.extract_text() or ""
                    text_parts.append(page_text)
                    metadata["pages"].append({
                        "page_number": i + 1,
                        "char_count": len(page_text),
                        "has_tables": len(page.extract_tables() or []) > 0,
                    })

            # If very little text extracted, try OCR
            total_chars = sum(len(t) for t in text_parts)
            if total_chars < 100 and page_count > 0:
                logger.info("Low text extraction, attempting OCR", file_path=str(file_path), chars=total_chars)
                ocr_text, ocr_metadata = await self._ocr_pdf(file_path)
                if len(ocr_text) > total_chars:
                    text_parts = [ocr_text]
                    metadata = ocr_metadata
                    metadata["ocr_used"] = True

        except Exception as e:
            logger.warning("pdfplumber failed, trying pymupdf", error=str(e))
            try:
                doc = fitz.open(file_path)
                page_count = len(doc)
                for i in range(page_count):
                    page = doc[i]
                    page_text = page.get_text()
                    text_parts.append(page_text)
                    metadata["pages"].append({
                        "page_number": i + 1,
                        "char_count": len(page_text),
                    })
                doc.close()
            except Exception as e2:
                logger.error("Both PDF extractors failed", error=str(e2))
                raise

        return "\n\n---PAGE BREAK---\n\n".join(text_parts), metadata, page_count

    async def _ocr_pdf(self, file_path: Path) -> Tuple[str, Dict[str, Any]]:
        """OCR a PDF file"""
        text_parts = []
        metadata = {"pages": [], "ocr_used": True}

        try:
            # Convert PDF to images
            images = convert_from_path(
                file_path,
                dpi=settings.OCR_DPI,
                fmt="PNG",
            )

            for i, image in enumerate(images):
                # Run OCR
                page_text = pytesseract.image_to_string(
                    image,
                    lang=settings.TESSERACT_LANG,
                    config="--psm 6"
                )
                text_parts.append(page_text)
                metadata["pages"].append({
                    "page_number": i + 1,
                    "char_count": len(page_text),
                })

        except Exception as e:
            logger.error("OCR failed", error=str(e))
            raise

        return "\n\n---PAGE BREAK---\n\n".join(text_parts), metadata

    async def _extract_word(self, file_path: Path) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from Word document"""
        try:
            doc = DocxDocument(file_path)
            text_parts = []
            metadata = {"paragraphs": [], "tables": []}

            for i, para in enumerate(doc.paragraphs):
                if para.text.strip():
                    text_parts.append(para.text)
                    metadata["paragraphs"].append({
                        "index": i,
                        "style": para.style.name,
                        "text": para.text[:100],
                    })

            # Extract tables
            for i, table in enumerate(doc.tables):
                table_data = []
                for row in table.rows:
                    row_data = [cell.text for cell in row.cells]
                    table_data.append(row_data)
                if table_data:
                    metadata["tables"].append({
                        "index": i,
                        "rows": len(table_data),
                        "cols": len(table_data[0]) if table_data else 0,
                    })
                    # Add table as text
                    table_text = "\n".join([" | ".join(row) for row in table_data])
                    text_parts.append(f"\n[TABLE {i+1}]\n{table_text}\n")

            page_count = max(1, len(text_parts) // 50)  # Rough estimate
            return "\n\n".join(text_parts), metadata, page_count

        except Exception as e:
            logger.error("Word extraction failed", error=str(e))
            raise

    async def _extract_excel(self, file_path: Path) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from Excel file"""
        try:
            wb = openpyxl.load_workbook(file_path, read_only=True, data_only=True)
            text_parts = []
            metadata = {"sheets": []}

            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                sheet_text = []
                row_count = 0

                for row in ws.iter_rows(values_only=True):
                    row_count += 1
                    row_values = [str(v) if v is not None else "" for v in row]
                    if any(v.strip() for v in row_values):
                        sheet_text.append(" | ".join(row_values))

                if sheet_text:
                    text_parts.append(f"\n[SHEET: {sheet_name}]\n" + "\n".join(sheet_text))
                    metadata["sheets"].append({
                        "name": sheet_name,
                        "rows": row_count,
                        "extracted_rows": len(sheet_text),
                    })

            wb.close()
            page_count = len(wb.sheetnames)
            return "\n\n".join(text_parts), metadata, page_count

        except Exception as e:
            logger.error("Excel extraction failed", error=str(e))
            raise

    async def _extract_csv(self, file_path: Path) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from CSV file"""
        try:
            # Use pandas for robust CSV parsing
            df = pd.read_csv(file_path, dtype=str, keep_default_na=False)
            text_parts = []
            metadata = {
                "rows": len(df),
                "columns": list(df.columns),
                "dtypes": {col: str(dtype) for col, dtype in df.dtypes.items()},
            }

            # Convert to readable text
            text_parts.append(f"[CSV: {len(df)} rows, {len(df.columns)} columns]")
            text_parts.append(" | ".join(df.columns))
            for _, row in df.iterrows():
                text_parts.append(" | ".join(str(v) for v in row.values))

            return "\n".join(text_parts), metadata, 1

        except Exception as e:
            logger.error("CSV extraction failed", error=str(e))
            raise

    async def _extract_image(self, file_path: Path) -> Tuple[str, Dict[str, Any], int]:
        """Extract text from image using OCR"""
        try:
            image = Image.open(file_path)
            text = pytesseract.image_to_string(
                image,
                lang=settings.TESSERACT_LANG,
                config="--psm 6"
            )

            metadata = {
                "width": image.width,
                "height": image.height,
                "mode": image.mode,
                "ocr_used": True,
            }

            return text, metadata, 1

        except Exception as e:
            logger.error("Image OCR failed", error=str(e))
            raise

    async def _chunk_and_embed(self, document: Document, db) -> None:
        """Chunk document text and generate embeddings"""
        if not document.extracted_text:
            return

        # Simple chunking strategy
        chunks = self._chunk_text(document.extracted_text, document.metadata)

        for i, (chunk_text, chunk_metadata) in enumerate(chunks):
            # Generate embedding
            embedding = await self.embedding_service.get_embedding(chunk_text)

            # Create chunk record
            chunk = DocumentChunk(
                document_id=document.id,
                chunk_index=i,
                content=chunk_text,
                embedding=embedding,
                page_number=chunk_metadata.get("page_number"),
                section_title=chunk_metadata.get("section_title"),
                metadata=chunk_metadata,
            )
            db.add(chunk)

        await db.commit()
        logger.info("Document chunked and embedded", document_id=str(document.id), chunks=len(chunks))

    def _chunk_text(self, text: str, metadata: Dict[str, Any]) -> List[Tuple[str, Dict[str, Any]]]:
        """Split text into chunks with metadata"""
        chunks = []
        chunk_size = settings.CHUNK_SIZE
        overlap = settings.CHUNK_OVERLAP

        # Split by page breaks first if available
        pages = text.split("---PAGE BREAK---")

        current_chunk = ""
        current_page = 1
        chunk_index = 0

        for page_text in pages:
            page_text = page_text.strip()
            if not page_text:
                current_page += 1
                continue

            # Split page into sentences/paragraphs
            paragraphs = page_text.split("\n\n")

            for para in paragraphs:
                para = para.strip()
                if not para:
                    continue

                # If adding this paragraph exceeds chunk size, save current chunk
                if len(current_chunk) + len(para) > chunk_size and current_chunk:
                    chunks.append((
                        current_chunk.strip(),
                        {
                            "page_number": current_page,
                            "chunk_index": chunk_index,
                            "char_count": len(current_chunk),
                        }
                    ))
                    chunk_index += 1
                    # Start new chunk with overlap
                    current_chunk = current_chunk[-overlap:] + "\n\n" + para
                else:
                    if current_chunk:
                        current_chunk += "\n\n" + para
                    else:
                        current_chunk = para

            current_page += 1

        # Don't forget the last chunk
        if current_chunk.strip():
            chunks.append((
                current_chunk.strip(),
                {
                    "page_number": current_page - 1,
                    "chunk_index": chunk_index,
                    "char_count": len(current_chunk),
                }
            ))

        return chunks


# Celery task
async def process_document_task(document_id: str) -> bool:
    """Celery task to process a document"""
    processor = DocumentProcessor()
    return await processor.process_document(UUID(document_id))