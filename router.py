"""API v1 Router - Main Router Aggregator"""
from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    users,
    audits,
    findings,
    documents,
    knowledge,
    financial,
    procurement,
    risk,
    control,
    agents,
    llm,
    dashboard,
)

api_router = APIRouter()

# Authentication
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])

# Users & Roles
api_router.include_router(users.router, prefix="/users", tags=["Users"])

# Audit Engagements
api_router.include_router(audits.router, prefix="/audits", tags=["Audits"])

# Findings
api_router.include_router(findings.router, prefix="/findings", tags=["Findings"])

# Documents
api_router.include_router(documents.router, prefix="/documents", tags=["Documents"])

# Knowledge Base
api_router.include_router(knowledge.router, prefix="/knowledge", tags=["Knowledge Base"])

# Financial Analysis
api_router.include_router(financial.router, prefix="/financial", tags=["Financial Analysis"])

# Procurement
api_router.include_router(procurement.router, prefix="/procurement", tags=["Procurement"])

# Risk Assessment
api_router.include_router(risk.router, prefix="/risk", tags=["Risk Assessment"])

# Control Evaluation
api_router.include_router(control.router, prefix="/control", tags=["Control Evaluation"])

# AI Agents
api_router.include_router(agents.router, prefix="/agents", tags=["AI Agents"])

# LLM Providers
api_router.include_router(llm.router, prefix="/llm", tags=["LLM Providers"])

# Dashboard
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["Dashboard"])