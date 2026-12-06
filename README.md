# Government Audit Intelligence AI Platform

A production-ready AI-powered Government Audit Intelligence Platform built with React, TypeScript, FastAPI, PostgreSQL, and pgvector. Features 9 specialized AI agents for audit planning, financial analysis, procurement audit, risk assessment, control evaluation, evidence review, report writing, follow-up, and CISA advisory.

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React + TypeScript)                        │
│  Dashboard │ Audits │ Findings │ Documents │ Knowledge │ Agents │ Settings │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │     API GATEWAY (FastAPI)      │
                    │  Auth │ RBAC │ Rate Limiting  │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                       APPLICATION LAYER (FastAPI)                           │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │   Agent      │ │  Document    │ │  Knowledge   │ │   Report     │        │
│  │ Orchestrator │ │  Processor   │ │  & RAG       │ │  Generator   │        │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │   Audit      │ │  Financial   │ │  Procurement │ │   LLM        │        │
│  │  Management  │ │  Analysis    │ │  Engine      │ │  Service     │        │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │      DATA LAYER               │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │ PostgreSQL   │ │  pgvector    │ │  MinIO/S3    │ │  Redis       │        │
│  │ (Primary)    │ │  (Vectors)   │ │  (Files)     │ │  (Cache/Queue)│       │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                      EXTERNAL INTEGRATIONS                                  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │  LLM         │ │  OCR Engine  │ │  Email/SMS   │ │  Webhooks    │        │
│  │  Providers   │ │  (Tesseract) │ │  Notifications│ │  & Integrations│      │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Git
- 8GB+ RAM recommended

### Local Development

1. **Clone and configure**
```bash
git clone <repository-url>
cd audit-intelligence
cp .env.example .env
# Edit .env with your settings
```

2. **Start all services**
```bash
docker-compose up -d
```

3. **Run database migrations**
```bash
docker-compose exec backend alembic upgrade head
```

4. **Create initial admin user**
```bash
docker-compose exec backend python -m app.scripts.create_admin
```

5. **Access the application**
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs
- MinIO Console: http://localhost:9001 (minioadmin/minioadmin123)

### Default Login
- Email: admin@audit.gov.gm
- Password: Set during admin creation

## 📦 Services

| Service | Port | Description |
|---------|------|-------------|
| Frontend | 3000 | React + TypeScript SPA |
| Backend API | 8000 | FastAPI REST API |
| PostgreSQL | 5432 | Primary database with pgvector |
| Redis | 6379 | Cache & Celery broker |
| MinIO | 9000/9001 | S3-compatible object storage |
| Celery Worker | - | Background task processing |
| Celery Beat | - | Scheduled tasks |

## 🔧 Configuration

### Environment Variables

Key configuration options in `.env`:

```bash
# Database
DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/db

# Security (CHANGE IN PRODUCTION!)
SECRET_KEY=your-32-char-minimum-secret-key

# LLM Providers - Configure in config/llm_providers.json
LLM_CONFIG_PATH=./config/llm_providers.json

# File Storage
MINIO_ENDPOINT=localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
```

### LLM Provider Configuration

Create `config/llm_providers.json`:

```json
{
  "providers": [
    {
      "name": "openai-primary",
      "type": "openai",
      "api_base_url": "https://api.openai.com/v1",
      "api_key": "${OPENAI_API_KEY}",
      "models": [
        {"id": "gpt-4o", "purpose": "primary", "max_tokens": 128000},
        {"id": "gpt-4o-mini", "purpose": "fast", "max_tokens": 128000}
      ],
      "is_primary": true,
      "timeout_seconds": 60
    },
    {
      "name": "freellm-fallback",
      "type": "openai_compatible",
      "api_base_url": "https://free-llm-api.example.com/v1",
      "api_key": "${FREELLM_API_KEY}",
      "models": [
        {"id": "llama-3.1-70b", "purpose": "fallback", "max_tokens": 8192}
      ],
      "is_fallback": true,
      "timeout_seconds": 120
    }
  ],
  "routing": {
    "default": "openai-primary",
    "fallback_chain": ["openai-primary", "freellm-fallback"],
    "task_overrides": {
      "financial_analysis": "openai-primary",
      "report_writing": "openai-primary",
      "simple_qa": "freellm-fallback"
    }
  }
}
```

## 🤖 AI Agents

The platform includes 9 specialized agents:

| Agent | Purpose | Key Capabilities |
|-------|---------|------------------|
| **Audit Planning** | Risk-based audit plans | Materiality, resource allocation, engagement letters |
| **Financial Analysis** | Financial data analysis | Anomaly detection, duplicate payments, Benford's Law, variance analysis |
| **Procurement Audit** | Procurement compliance | Tender review, contract variations, split procurement detection |
| **Risk Assessment** | Risk identification | Risk matrices, heat maps, fraud risk, IT risk |
| **Control Evaluation** | Internal controls | COSO framework, design/operating effectiveness, deficiency classification |
| **Evidence Review** | Evidence validation | Classification, sufficiency assessment, cross-referencing |
| **Report Writing** | Professional reports | ISSAI-compliant findings, executive summaries, management letters |
| **Follow-up** | Implementation tracking | Status monitoring, evidence verification, escalation |
| **CISA Advisory** | IS audit expertise | COBIT/ITIL mapping, SDLC review, security assessment |

## 📄 Document Processing

Supported formats:
- **PDF** (text extraction + OCR for scanned)
- **Word (.docx)** (including tables)
- **Excel (.xlsx)** (streaming for large files)
- **CSV** (pandas-based parsing)
- **Images** (PNG, JPEG, TIFF - OCR via Tesseract)

Features:
- Automatic classification
- Text chunking with embeddings
- Vector search (pgvector)
- Metadata extraction

## 🗃️ Database Schema

Key tables:
- `users`, `roles` - Authentication & RBAC
- `audits` - Audit engagements
- `findings` - Audit findings (Criteria, Condition, Cause, Effect, Recommendation)
- `documents` - Uploaded files with processing status
- `document_chunks`, `knowledge_chunks` - Vector embeddings
- `financial_transactions` - Parsed financial data
- `procurement_records` - Procurement data
- `risk_assessments` - Risk matrices
- `control_evaluations` - Control assessments
- `agent_conversations`, `agent_messages`, `agent_tasks` - AI interactions
- `llm_providers` - LLM configurations
- `audit_logs` - Security audit trail

## 🔐 Security Features

- JWT authentication with refresh tokens
- Role-based access control (Admin, Audit Manager, Senior Auditor, Auditor, Viewer)
- Argon2 password hashing
- Encrypted API key storage
- Comprehensive audit logging
- File type validation & quarantine
- Rate limiting
- CORS configuration

## 🧪 Testing

```bash
# Backend tests
docker-compose exec backend pytest -v

# Frontend tests
docker-compose exec frontend npm test

# Integration tests
docker-compose exec backend pytest tests/integration -v
```

## 📊 Monitoring

- Health checks: `/health` and `/health/ready`
- Prometheus metrics: `/metrics` (port 9090)
- Structured JSON logging
- Celery task monitoring via Flower (optional)

## 🚀 Production Deployment

### Docker Compose (Single Server)
```bash
# Production overrides
cp docker-compose.yml docker-compose.prod.yml
# Edit for production: SSL, secrets, resource limits
docker-compose -f docker-compose.prod.yml up -d
```

### Kubernetes
```bash
# Apply manifests
kubectl apply -f k8s/
```

### Key Production Considerations
1. **Use managed PostgreSQL** (Cloud SQL, RDS) with pgvector
2. **Use managed Redis** (ElastiCache, Memorystore)
3. **Use S3/GCS** instead of MinIO
4. **Configure TLS** with Let's Encrypt or cert-manager
5. **Use secrets manager** (Vault, AWS Secrets Manager)
6. **Enable backups** with point-in-time recovery
7. **Configure monitoring** (Prometheus + Grafana)
8. **Set up log aggregation** (Loki, ELK)

## 📁 Project Structure

```
audit-intelligence/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/     # API routes
│   │   ├── core/                 # Security, middleware, exceptions
│   │   ├── models/               # SQLAlchemy models
│   │   ├── services/             # Business logic
│   │   ├── worker.py             # Celery tasks
│   │   └── main.py               # FastAPI app
│   ├── migrations/               # Alembic migrations
│   ├── tests/                    # Test suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/           # Reusable UI components
│   │   ├── pages/                # Page components
│   │   ├── stores/               # Zustand state management
│   │   ├── types/                # TypeScript types
│   │   └── App.tsx               # Main app
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

## 🛠️ Development Commands

```bash
# Backend
cd backend
pip install -r requirements.txt
alembic revision --autogenerate -m "description"
alembic upgrade head
pytest
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev
npm run build
npm run lint

# Database
docker-compose exec postgres psql -U audit_user -d audit_intelligence
```

## 📝 License

Proprietary - Government Audit Intelligence Platform

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Create Pull Request

## 📞 Support

For issues and feature requests, please use the issue tracker.

---

**Built for professional government auditors** • **AI-powered intelligence** • **Production-ready architecture**