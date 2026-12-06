"""RAG Service for Knowledge Base Search"""
from typing import List, Dict, Any, Optional
from uuid import UUID
import structlog
import json

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text
from sqlalchemy.dialects.postgresql import JSONB

from app.models.knowledge import KnowledgeDocument, KnowledgeChunk, KnowledgeDocumentType
from app.services.embedding_service import embedding_service

logger = structlog.get_logger()


class RAGService:
    """Retrieval-Augmented Generation service for knowledge base"""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def search(
        self,
        query: str,
        document_types: Optional[List[KnowledgeDocumentType]] = None,
        jurisdiction: Optional[str] = None,
        limit: int = 10,
        similarity_threshold: float = 0.7,
    ) -> List[Dict[str, Any]]:
        """Search knowledge base using vector similarity"""
        # Generate query embedding
        query_embedding = await embedding_service.get_embedding(query)

        # Build SQL query with vector similarity
        # Using JSONB embedding with cosine similarity
        # Note: In production, use pgvector for better performance

        # Build filter conditions
        filters = []
        params = {"query_emb": query_embedding, "limit": limit, "threshold": similarity_threshold}

        if document_types:
            type_values = [dt.value for dt in document_types]
            filters.append("kd.document_type = ANY(:doc_types)")
            params["doc_types"] = type_values

        if jurisdiction:
            filters.append("kd.jurisdiction ILIKE :jurisdiction")
            params["jurisdiction"] = f"%{jurisdiction}%"

        filter_sql = " AND ".join(filters) if filters else "1=1"

        # Vector similarity search using JSONB embeddings
        # This is a simplified approach - in production use pgvector
        sql = f"""
            SELECT
                kc.id as chunk_id,
                kd.id as document_id,
                kd.title as document_title,
                kd.document_type,
                kc.content,
                kc.page_number,
                kc.section_reference,
                kc.metadata,
                (
                    1 - (
                        kc.embedding <-> :query_emb
                    )
                ) as similarity
            FROM knowledge_chunks kc
            JOIN knowledge_documents kd ON kc.knowledge_document_id = kd.id
            WHERE kd.status = 'active'
            AND {filter_sql}
            AND kc.embedding IS NOT NULL
            ORDER BY similarity DESC
            LIMIT :limit
        """

        try:
            result = await self.db.execute(text(sql), params)
            rows = result.mappings().all()

            results = []
            for row in rows:
                similarity = float(row["similarity"]) if row["similarity"] else 0.0
                if similarity >= similarity_threshold:
                    results.append({
                        "chunk_id": row["chunk_id"],
                        "document_id": row["document_id"],
                        "document_title": row["document_title"],
                        "document_type": row["document_type"],
                        "content": row["content"],
                        "page_number": row["page_number"],
                        "section_reference": row["section_reference"],
                        "similarity_score": similarity,
                        "metadata": row["metadata"] or {},
                    })

            return results

        except Exception as e:
            logger.error("Vector search failed, falling back to keyword search", error=str(e))
            return await self._keyword_search(query, document_types, jurisdiction, limit)

    async def _keyword_search(
        self,
        query: str,
        document_types: Optional[List[KnowledgeDocumentType]] = None,
        jurisdiction: Optional[str] = None,
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        """Fallback keyword search using PostgreSQL full-text search"""
        filters = []
        params = {"query": query, "limit": limit}

        if document_types:
            type_values = [dt.value for dt in document_types]
            filters.append("kd.document_type = ANY(:doc_types)")
            params["doc_types"] = type_values

        if jurisdiction:
            filters.append("kd.jurisdiction ILIKE :jurisdiction")
            params["jurisdiction"] = f"%{jurisdiction}%"

        filter_sql = " AND ".join(filters) if filters else "1=1"

        sql = f"""
            SELECT
                kc.id as chunk_id,
                kd.id as document_id,
                kd.title as document_title,
                kd.document_type,
                kc.content,
                kc.page_number,
                kc.section_reference,
                kc.metadata,
                ts_rank_cd(
                    to_tsvector('english', kc.content),
                    plainto_tsquery('english', :query)
                ) as rank
            FROM knowledge_chunks kc
            JOIN knowledge_documents kd ON kc.knowledge_document_id = kd.id
            WHERE kd.status = 'active'
            AND {filter_sql}
            AND to_tsvector('english', kc.content) @@ plainto_tsquery('english', :query)
            ORDER BY rank DESC
            LIMIT :limit
        """

        try:
            result = await self.db.execute(text(sql), params)
            rows = result.mappings().all()

            results = []
            for row in rows:
                results.append({
                    "chunk_id": row["chunk_id"],
                    "document_id": row["document_id"],
                    "document_title": row["document_title"],
                    "document_type": row["document_type"],
                    "content": row["content"],
                    "page_number": row["page_number"],
                    "section_reference": row["section_reference"],
                    "similarity_score": float(row["rank"]) if row["rank"] else 0.0,
                    "metadata": row["metadata"] or {},
                })

            return results

        except Exception as e:
            logger.error("Keyword search failed", error=str(e))
            return []

    async def get_context_for_query(
        self,
        query: str,
        max_tokens: int = 8000,
        **search_kwargs
    ) -> str:
        """Get formatted context for RAG query"""
        results = await self.search(query, **search_kwargs)

        if not results:
            return "No relevant documents found in knowledge base."

        context_parts = []
        current_tokens = 0

        for result in results:
            # Estimate tokens (rough: 1 token ≈ 4 chars)
            content = result["content"]
            estimated_tokens = len(content) // 4

            if current_tokens + estimated_tokens > max_tokens:
                # Truncate content to fit
                remaining_tokens = max_tokens - current_tokens
                if remaining_tokens > 100:
                    content = content[:remaining_tokens * 4] + "... [truncated]"
                else:
                    break

            source_info = f"Source: [{result['document_title']}]"
            if result["section_reference"]:
                source_info += f" Section {result['section_reference']}"
            if result["page_number"]:
                source_info += f" Page {result['page_number']}"

            context_parts.append(f"{source_info}\n{content}")
            current_tokens += estimated_tokens

        return "\n\n---\n\n".join(context_parts)

    async def answer_question(
        self,
        question: str,
        llm_provider,  # Will be injected
        **search_kwargs
    ) -> Dict[str, Any]:
        """Answer a question using RAG"""
        # Get relevant context
        context = await self.get_context_for_query(question, **search_kwargs)

        # Build prompt
        prompt = f"""You are an expert government audit assistant. Answer the question based ONLY on the provided context from official government documents.

Context:
{context}

Question: {question}

Instructions:
1. Answer based ONLY on the provided context
2. If the context doesn't contain the answer, say "I cannot find this information in the provided documents."
3. Cite sources using the format: [Document Title, Section/Page]
4. Be precise and professional
5. Distinguish between verified information and gaps

Answer:"""

        # Call LLM
        response = await llm_provider.complete(prompt)

        return {
            "answer": response,
            "context_used": context,
            "sources": [
                {
                    "document_title": r["document_title"],
                    "section_reference": r["section_reference"],
                    "page_number": r["page_number"],
                    "similarity_score": r["similarity_score"],
                }
                for r in await self.search(question, **search_kwargs)
            ],
        }


async def process_knowledge_document_task(document_id: str) -> bool:
    """Celery task to process a knowledge document"""
    from app.database import AsyncSessionLocal
    from app.services.document_processor import DocumentProcessor

    processor = DocumentProcessor()
    # Reuse document processor logic for knowledge documents
    async with AsyncSessionLocal() as db:
        from sqlalchemy import select
        from app.models.knowledge import KnowledgeDocument, KnowledgeChunk

        result = await db.execute(select(KnowledgeDocument).where(KnowledgeDocument.id == UUID(document_id)))
        document = result.scalar_one_or_none()

        if not document or not document.file_path:
            return False

        try:
            # Extract text using document processor
            from pathlib import Path
            from app.models.document import DocumentType

            # Map knowledge document to document type for processing
            file_path = Path(document.file_path)

            # Simple extraction based on file extension
            suffix = file_path.suffix.lower()
            if suffix == ".pdf":
                doc_type = DocumentType.PDF
            elif suffix in [".docx", ".doc"]:
                doc_type = DocumentType.WORD
            elif suffix in [".xlsx", ".xls"]:
                doc_type = DocumentType.EXCEL
            elif suffix == ".csv":
                doc_type = DocumentType.CSV
            elif suffix in [".png", ".jpg", ".jpeg", ".tiff", ".bmp"]:
                doc_type = DocumentType.IMAGE
            else:
                doc_type = DocumentType.OTHER

            # Create a temporary document object for processing
            from app.models.document import Document
            temp_doc = Document(
                id=document.id,
                file_path=document.file_path,
                document_type=doc_type,
                filename=file_path.name,
            )

            extracted_text, metadata, page_count = await processor._extract_text(temp_doc)

            # Chunk and embed
            chunks = processor._chunk_text(extracted_text, metadata)

            for i, (chunk_text, chunk_metadata) in enumerate(chunks):
                embedding = await embedding_service.get_embedding(chunk_text)

                chunk = KnowledgeChunk(
                    knowledge_document_id=document.id,
                    chunk_index=i,
                    content=chunk_text,
                    embedding=embedding,
                    page_number=chunk_metadata.get("page_number"),
                    section_reference=chunk_metadata.get("section_title"),
                    metadata=chunk_metadata,
                )
                db.add(chunk)

            await db.commit()
            logger.info("Knowledge document processed", document_id=document_id, chunks=len(chunks))
            return True

        except Exception as e:
            logger.error("Knowledge document processing failed", document_id=document_id, error=str(e))
            await db.rollback()
            return False