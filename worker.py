"""Celery Worker Configuration"""
import os
from celery import Celery
from celery.schedules import crontab
from kombu import Queue

from app.config import settings

# Create Celery app
celery_app = Celery(
    "audit_intelligence",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.worker",
    ],
)

# Configuration
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=settings.CELERY_TASK_TRACK_STARTED,
    task_time_limit=settings.CELERY_TASK_TIME_LIMIT,
    worker_prefetch_multiplier=settings.CELERY_WORKER_PREFETCH_MULTIPLIER,
    worker_max_tasks_per_child=100,
    result_expires=3600,
    task_routes={
        "app.worker.process_document_task": {"queue": "documents"},
        "app.worker.process_knowledge_document_task": {"queue": "knowledge"},
        "app.worker.agent_task": {"queue": "agents"},
        "app.worker.financial_analysis_task": {"queue": "analysis"},
        "app.worker.procurement_analysis_task": {"queue": "analysis"},
    },
    task_queues=(
        Queue("default", routing_key="default"),
        Queue("documents", routing_key="documents"),
        Queue("knowledge", routing_key="knowledge"),
        Queue("agents", routing_key="agents"),
        Queue("analysis", routing_key="analysis"),
    ),
    beat_schedule={
        "cleanup-old-tasks": {
            "task": "app.worker.cleanup_old_tasks",
            "schedule": crontab(hour=2, minute=0),  # Daily at 2 AM
        },
        "health-check-llm-providers": {
            "task": "app.worker.health_check_llm_providers",
            "schedule": crontab(minute="*/15"),  # Every 15 minutes
        },
    },
)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def process_document_task(self, document_id: str) -> bool:
    """Process uploaded document (extract text, OCR, chunk, embed)"""
    import asyncio
    from app.services.document_processor import DocumentProcessor

    processor = DocumentProcessor()
    return asyncio.run(processor.process_document(document_id))


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def process_knowledge_document_task(self, document_id: str) -> bool:
    """Process knowledge document (extract, chunk, embed)"""
    import asyncio
    from app.services.rag_service import process_knowledge_document_task as process_task

    return asyncio.run(process_task(document_id))


@celery_app.task(bind=True, max_retries=2)
def agent_task(self, task_id: str) -> dict:
    """Execute an agent task"""
    import asyncio
    from app.agents.orchestrator import AgentOrchestrator

    orchestrator = AgentOrchestrator()
    return asyncio.run(orchestrator.execute_task(task_id))


@celery_app.task(bind=True, max_retries=2)
def financial_analysis_task(self, audit_id: str, analysis_type: str, params: dict) -> dict:
    """Run financial analysis"""
    import asyncio
    from app.agents.financial_agent import FinancialAnalysisAgent

    agent = FinancialAnalysisAgent()
    return asyncio.run(agent.run_analysis(audit_id, analysis_type, params))


@celery_app.task(bind=True, max_retries=2)
def procurement_analysis_task(self, audit_id: str, analysis_type: str, params: dict) -> dict:
    """Run procurement analysis"""
    import asyncio
    from app.agents.procurement_agent import ProcurementAuditAgent

    agent = ProcurementAuditAgent()
    return asyncio.run(agent.run_analysis(audit_id, analysis_type, params))


@celery_app.task
def cleanup_old_tasks() -> dict:
    """Clean up old completed/failed tasks"""
    import asyncio
    from app.database import AsyncSessionLocal
    from app.models.agent import AgentTask, TaskStatus
    from datetime import datetime, timedelta
    from sqlalchemy import delete

    async def _cleanup():
        async with AsyncSessionLocal() as db:
            # Delete tasks older than 30 days that are completed/failed
            cutoff = datetime.utcnow() - timedelta(days=30)
            result = await db.execute(
                delete(AgentTask).where(
                    AgentTask.status.in_([TaskStatus.COMPLETED, TaskStatus.FAILED, TaskStatus.CANCELLED]),
                    AgentTask.completed_at < cutoff,
                )
            )
            await db.commit()
            return {"deleted_count": result.rowcount}

    return asyncio.run(_cleanup())


@celery_app.task
def health_check_llm_providers() -> dict:
    """Check health of all LLM providers"""
    import asyncio
    from app.services.llm_service import LLMService

    async def _check():
        service = LLMService()
        return await service.health_check_all()

    return asyncio.run(_check())


# For running the worker
if __name__ == "__main__":
    celery_app.start()