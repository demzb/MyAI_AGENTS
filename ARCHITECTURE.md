# Government Audit Intelligence AI Platform - System Architecture

## 1. High-Level Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER (React + TypeScript)                    │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐            │
│  │  Dashboard  │ │   Agents    │ │  Documents  │ │  Knowledge  │            │
│  │  Workspace  │ │  Workspace  │ │  Manager    │ │  Base       │            │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘            │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │     API Gateway / Load Balancer │
                    └───────────────┬───────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                       APPLICATION LAYER (FastAPI)                           │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │   Auth &     │ │   Agent      │ │  Document    │ │  Knowledge   │        │
│  │   RBAC       │ │  Orchestrator│ │  Processor   │ │  & RAG       │        │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │   Audit      │ │  Financial   │ │  Procurement │ │   Report     │        │
│  │  Management  │ │  Analysis    │ │  Engine      │ │  Generator   │        │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │      DATA LAYER               │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │ PostgreSQL   │ │  Vector DB   │ │  File Store  │ │  Redis       │        │
│  │ (Primary)    │ │  (pgvector)  │ │  (S3/MinIO)  │ │  (Cache/Queue)│       │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                      EXTERNAL INTEGRATIONS                                  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │  LLM Providers│ │  OCR Engine  │ │  Email/SMS   │ │  Webhooks    │        │
│  │  (OpenAI,    │ │  (Tesseract/ │ │  Notifications│ │  & Integrations│      │
│  │  FreeLLM, etc)│ │  Azure)      │ │              │ │              │        │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Technology Stack

### Frontend
- **Framework**: React 18+ with TypeScript
- **Build Tool**: Vite
- **UI Library**: Custom components with Tailwind CSS
- **State Management**: Zustand + React Query (TanStack Query)
- **Charts**: Recharts
- **Forms**: React Hook Form + Zod validation
- **Real-time**: Socket.io client

### Backend
- **Framework**: FastAPI (Python 3.11+)
- **Database**: PostgreSQL 15+ with pgvector extension
- **ORM**: SQLAlchemy 2.0+ (async)
- **Migrations**: Alembic
- **Auth**: JWT with refresh tokens, Argon2 password hashing
- **File Storage**: MinIO (S3-compatible) for local/cloud
- **Task Queue**: Celery + Redis
- **Vector Search**: pgvector (embedded in PostgreSQL)
- **OCR**: Tesseract + pdf2image
- **Document Processing**: python-docx, openpyxl, pdfplumber, pytesseract

### Infrastructure
- **Containerization**: Docker + Docker Compose
- **Reverse Proxy**: Nginx
- **SSL**: Let's Encrypt / self-signed for local
- **Monitoring**: Prometheus + Grafana (optional)
- **Logging**: Structured JSON logging with Loki

## 3. Database Schema Design

### Core Tables

```sql
-- Users and Authentication
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role_id UUID REFERENCES roles(id),
    department VARCHAR(100),
    position VARCHAR(100),
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL, -- 'admin', 'audit_manager', 'senior_auditor', 'auditor', 'viewer'
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Engagements
CREATE TABLE audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_number VARCHAR(50) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    audit_type VARCHAR(50), -- 'financial', 'performance', 'compliance', 'it', 'procurement', 'follow_up'
    status VARCHAR(30) DEFAULT 'planning', -- 'planning', 'fieldwork', 'reporting', 'completed', 'archived'
    risk_rating VARCHAR(20), -- 'high', 'medium', 'low'
    lead_auditor_id UUID REFERENCES users(id),
    assigned_team JSONB DEFAULT '[]',
    entity_name VARCHAR(255), -- Ministry/Department/Agency name
    entity_code VARCHAR(50),
    financial_year VARCHAR(20),
    planning_start_date DATE,
    planning_end_date DATE,
    fieldwork_start_date DATE,
    fieldwork_end_date DATE,
    reporting_deadline DATE,
    actual_completion_date DATE,
    budget_hours DECIMAL(10,2),
    actual_hours DECIMAL(10,2) DEFAULT 0,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Findings (following the required structure)
CREATE TABLE findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    finding_number VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    criteria TEXT NOT NULL, -- Standards, laws, regulations, policies
    condition TEXT NOT NULL, -- What actually exists
    cause TEXT NOT NULL, -- Why the condition exists
    effect_risk TEXT NOT NULL, -- Impact or risk
    recommendation TEXT NOT NULL,
    management_response TEXT,
    responsible_officer_id UUID REFERENCES users(id),
    implementation_deadline DATE,
    risk_level VARCHAR(20), -- 'critical', 'high', 'medium', 'low'
    finding_category VARCHAR(50), -- 'financial', 'procurement', 'compliance', 'control', 'it'
    status VARCHAR(30) DEFAULT 'open', -- 'open', 'in_progress', 'implemented', 'rejected', 'deferred'
    evidence_references JSONB DEFAULT '[]', -- Links to supporting documents
    financial_exposure DECIMAL(15,2),
    created_by UUID REFERENCES users(id),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(audit_id, finding_number)
);

-- Documents
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE SET NULL,
    filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    document_type VARCHAR(50), -- 'pdf', 'word', 'excel', 'csv', 'image', 'scanned'
    category VARCHAR(50), -- 'financial_statement', 'procurement', 'contract', 'policy', 'evidence', 'report'
    status VARCHAR(30) DEFAULT 'uploaded', -- 'uploaded', 'processing', 'processed', 'failed', 'archived'
    ocr_status VARCHAR(30), -- 'pending', 'completed', 'failed', 'not_required'
    extracted_text TEXT,
    metadata JSONB DEFAULT '{}',
    page_count INTEGER,
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document Chunks for RAG
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector(1536), -- OpenAI embedding dimension
    page_number INTEGER,
    section_title VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Knowledge Base Documents
CREATE TABLE knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    document_type VARCHAR(50), -- 'legislation', 'regulation', 'standard', 'manual', 'circular', 'policy', 'cisa_material'
    jurisdiction VARCHAR(100), -- 'national', 'ministry', 'agency'
    effective_date DATE,
    expiry_date DATE,
    version VARCHAR(50),
    source_url VARCHAR(500),
    tags JSONB DEFAULT '[]',
    file_path VARCHAR(500),
    file_size BIGINT,
    mime_type VARCHAR(100),
    status VARCHAR(30) DEFAULT 'active', -- 'active', 'archived', 'superseded'
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE knowledge_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    knowledge_document_id UUID REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector(1536),
    page_number INTEGER,
    section_reference VARCHAR(255), -- e.g., "Section 4.2", "Article 15"
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Financial Transactions (for analysis)
CREATE TABLE financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    transaction_date DATE NOT NULL,
    transaction_ref VARCHAR(100),
    description TEXT,
    account_code VARCHAR(50),
    account_name VARCHAR(255),
    debit_amount DECIMAL(15,2) DEFAULT 0,
    credit_amount DECIMAL(15,2) DEFAULT 0,
    balance DECIMAL(15,2),
    cost_center VARCHAR(100),
    project_code VARCHAR(100),
    vendor_name VARCHAR(255),
    invoice_number VARCHAR(100),
    payment_method VARCHAR(50),
    batch_reference VARCHAR(100),
    is_anomaly BOOLEAN DEFAULT false,
    anomaly_reasons JSONB DEFAULT '[]',
    row_hash VARCHAR(64), -- For duplicate detection
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Procurement Records
CREATE TABLE procurement_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    record_type VARCHAR(50), -- 'plan', 'tender', 'quotation', 'contract', 'variation', 'payment', 'delivery'
    reference_number VARCHAR(100),
    title VARCHAR(255),
    description TEXT,
    procurement_method VARCHAR(50), -- 'open_tender', 'restricted_tender', 'direct_procurement', 'rfq'
    estimated_value DECIMAL(15,2),
    awarded_value DECIMAL(15,2),
    currency VARCHAR(3) DEFAULT 'GMD',
    supplier_name VARCHAR(255),
    supplier_tax_id VARCHAR(50),
    tender_open_date DATE,
    tender_close_date DATE,
    award_date DATE,
    contract_start_date DATE,
    contract_end_date DATE,
    variation_number INTEGER DEFAULT 0,
    variation_reason TEXT,
    variation_amount DECIMAL(15,2),
    payment_status VARCHAR(30), -- 'pending', 'partial', 'paid', 'overdue'
    compliance_status VARCHAR(30), -- 'compliant', 'non_compliant', 'under_review'
    compliance_issues JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Risk Assessments
CREATE TABLE risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    risk_area VARCHAR(100) NOT NULL,
    risk_description TEXT NOT NULL,
    inherent_likelihood INTEGER CHECK (inherent_likelihood BETWEEN 1 AND 5),
    inherent_impact INTEGER CHECK (inherent_impact BETWEEN 1 AND 5),
    inherent_risk_score INTEGER GENERATED ALWAYS AS (inherent_likelihood * inherent_impact) STORED,
    control_effectiveness INTEGER CHECK (control_effectiveness BETWEEN 1 AND 5),
    residual_likelihood INTEGER CHECK (residual_likelihood BETWEEN 1 AND 5),
    residual_impact INTEGER CHECK (residual_impact BETWEEN 1 AND 5),
    residual_risk_score INTEGER GENERATED ALWAYS AS (residual_likelihood * residual_impact) STORED,
    risk_owner_id UUID REFERENCES users(id),
    mitigation_strategy TEXT,
    status VARCHAR(30) DEFAULT 'identified', -- 'identified', 'assessed', 'mitigated', 'monitoring'
    assessed_by UUID REFERENCES users(id),
    assessed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Internal Control Evaluations
CREATE TABLE control_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    control_area VARCHAR(100) NOT NULL,
    control_objective TEXT NOT NULL,
    control_description TEXT,
    control_type VARCHAR(30), -- 'preventive', 'detective', 'corrective', 'compensating'
    control_frequency VARCHAR(30), -- 'continuous', 'daily', 'weekly', 'monthly', 'quarterly', 'annually'
    design_effectiveness VARCHAR(20), -- 'effective', 'partially_effective', 'ineffective'
    operating_effectiveness VARCHAR(20),
    testing_approach TEXT,
    sample_size INTEGER,
    exceptions_found INTEGER DEFAULT 0,
    exception_details TEXT,
    overall_rating VARCHAR(20),
    evaluated_by UUID REFERENCES users(id),
    evaluated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agent Conversations and Tasks
CREATE TABLE agent_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    agent_type VARCHAR(50) NOT NULL, -- 'planning', 'financial', 'procurement', 'risk', 'control', 'evidence', 'report', 'followup', 'cisa'
    user_id UUID REFERENCES users(id),
    title VARCHAR(255),
    context JSONB DEFAULT '{}',
    status VARCHAR(30) DEFAULT 'active', -- 'active', 'completed', 'archived'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE agent_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES agent_conversations(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL, -- 'user', 'assistant', 'system', 'tool'
    content TEXT NOT NULL,
    tool_calls JSONB DEFAULT '[]',
    tool_results JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    token_usage JSONB,
    model_used VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE agent_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES agent_conversations(id) ON DELETE SET NULL,
    agent_type VARCHAR(50) NOT NULL,
    task_type VARCHAR(100) NOT NULL,
    input_data JSONB NOT NULL,
    output_data JSONB,
    status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'running', 'completed', 'failed', 'cancelled'
    progress INTEGER DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- LLM Provider Configurations
CREATE TABLE llm_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    provider_type VARCHAR(50) NOT NULL, -- 'openai', 'azure', 'freellm', 'ollama', 'custom'
    api_base_url VARCHAR(500),
    api_key_encrypted TEXT, -- Encrypted at rest
    models JSONB NOT NULL DEFAULT '[]', -- Array of model configs
    is_primary BOOLEAN DEFAULT false,
    is_fallback BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    health_check_endpoint VARCHAR(500),
    timeout_seconds INTEGER DEFAULT 60,
    max_retries INTEGER DEFAULT 3,
    rate_limit_rpm INTEGER DEFAULT 60,
    rate_limit_tpm INTEGER DEFAULT 100000,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN DEFAULT true,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for Performance
CREATE INDEX idx_audits_status ON audits(status);
CREATE INDEX idx_audits_entity ON audits(entity_name);
CREATE INDEX idx_audits_lead_auditor ON audits(lead_auditor_id);
CREATE INDEX idx_findings_audit ON findings(audit_id);
CREATE INDEX idx_findings_status ON findings(status);
CREATE INDEX idx_findings_risk_level ON findings(risk_level);
CREATE INDEX idx_documents_audit ON documents(audit_id);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_document_chunks_document ON document_chunks(document_id);
CREATE INDEX idx_knowledge_chunks_doc ON knowledge_chunks(knowledge_document_id);
CREATE INDEX idx_financial_transactions_audit ON financial_transactions(audit_id);
CREATE INDEX idx_financial_transactions_date ON financial_transactions(transaction_date);
CREATE INDEX idx_financial_transactions_anomaly ON financial_transactions(is_anomaly);
CREATE INDEX idx_procurement_audit ON procurement_records(audit_id);
CREATE INDEX idx_procurement_compliance ON procurement_records(compliance_status);
CREATE INDEX idx_risk_assessments_audit ON risk_assessments(audit_id);
CREATE INDEX idx_control_evaluations_audit ON control_evaluations(audit_id);
CREATE INDEX idx_agent_conversations_audit ON agent_conversations(audit_id);
CREATE INDEX idx_agent_messages_conversation ON agent_messages(conversation_id);
CREATE INDEX idx_agent_tasks_audit ON agent_tasks(audit_id);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);

-- Vector similarity search indexes (pgvector)
CREATE INDEX idx_document_chunks_embedding ON document_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX idx_knowledge_chunks_embedding ON knowledge_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
```

## 4. AI Agent Architecture

### Agent Communication Protocol

```
┌─────────────────────────────────────────────────────────────────┐
│                    AGENT ORCHESTRATOR                           │
│  (Routes tasks, manages context, handles inter-agent comms)    │
└─────────────────────────────────────────────────────────────────┘
          │                    │                    │
    ┌─────┴─────┐        ┌─────┴─────┐        ┌─────┴─────┐
    ▼           ▼        ▼           ▼        ▼           ▼
┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
│Planning │ │Financial│ │Procure- │ │ Risk    │ │ Control │
│ Agent   │ │ Agent   │ │ ment    │ │ Agent   │ │ Agent   │
└─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘
    │           │           │           │           │
    └─────┬─────┴─────┬─────┴─────┬─────┴─────┬─────┘
          ▼           ▼           ▼           ▼
    ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
    │Evidence │ │ Report  │ │Follow-up│ │ CISA    │
    │ Agent   │ │ Agent   │ │ Agent   │ │ Agent   │
    └─────────┘ └─────────┘ └─────────┘ └─────────┘
```

### Agent Definitions

#### 1. Audit Planning Agent
- **Purpose**: Develop risk-based audit plans, engagement letters, planning memoranda
- **Inputs**: Entity background, previous audit reports, risk assessments, regulatory changes
- **Outputs**: Audit planning memorandum, audit work programme, resource allocation, timeline
- **Key Capabilities**:
  - Entity risk profiling
  - Materiality calculation
  - Audit universe definition
  - Resource planning
  - Engagement letter drafting

#### 2. Financial Analysis Agent
- **Purpose**: Analyse financial data, detect anomalies, reconcile records
- **Inputs**: Trial balances, general ledgers, bank statements, budgets, supporting documents
- **Outputs**: Variance analysis, anomaly reports, reconciliation reports, trend analysis
- **Key Capabilities**:
  - Duplicate payment detection (fuzzy matching)
  - Benford's Law analysis
  - Journal entry testing
  - Cut-off testing
  - Budget vs actual analysis
  - Missing document identification
  - Arithmetic consistency checks
  - Large file processing (100k+ rows)

#### 3. Procurement Audit Agent
- **Purpose**: Examine procurement compliance, identify irregularities
- **Inputs**: Procurement plans, tender documents, contracts, payment records, regulations
- **Outputs**: Procurement compliance report, irregularity register, contract variation analysis
- **Key Capabilities**:
  - Procurement plan vs actual comparison
  - Tender evaluation compliance checking
  - Contract variation analysis
  - Supplier payment verification
  - Split procurement detection
  - Conflict of interest screening
  - Missing documentation identification

#### 4. Risk Assessment Agent
- **Purpose**: Identify, assess, and prioritize audit risks
- **Inputs**: Entity information, financial data, previous findings, regulatory changes, fraud risks
- **Outputs**: Risk assessment matrix, risk heat map, risk register, audit priority ranking
- **Key Capabilities**:
  - Inherent risk assessment
  - Control risk assessment
  - Fraud risk assessment
  - IT risk assessment
  - Emerging risk identification
  - Risk appetite alignment

#### 5. Internal Control Evaluation Agent
- **Purpose**: Evaluate design and operating effectiveness of controls
- **Inputs**: Control documentation, walkthrough notes, test results, exception data
- **Outputs**: Control evaluation matrix, deficiency classification, management letter points
- **Key Capabilities**:
  - Control design assessment
  - Operating effectiveness testing
  - COSO framework mapping
  - Deficiency classification (material weakness, significant deficiency, control deficiency)
  - Compensating control identification

#### 6. Evidence Review Agent
- **Purpose**: Review, classify, and validate audit evidence
- **Inputs**: Uploaded documents, workpapers, external confirmations, analytical procedures
- **Outputs**: Evidence inventory, sufficiency assessment, evidence gap analysis
- **Key Capabilities**:
  - Document classification and tagging
  - Evidence relevance scoring
  - Cross-referencing evidence to findings
  - Evidence chain validation
  - Sufficiency and appropriateness assessment

#### 7. Audit Report Writing Agent
- **Purpose**: Generate professional audit reports following government standards
- **Inputs**: Findings, evidence, management responses, templates, standards
- **Outputs**: Draft audit reports, executive summaries, management letters, presentations
- **Key Capabilities**:
  - Finding structure enforcement (Criteria, Condition, Cause, Effect, Recommendation, etc.)
  - Professional language generation
  - Template-based report assembly
  - Multi-audience reporting (executive, technical, parliamentary)
  - Review workflow support

#### 8. Audit Follow-up Agent
- **Purpose**: Track implementation of recommendations, verify corrective actions
- **Inputs**: Previous findings, management responses, implementation plans, progress reports
- **Outputs**: Follow-up reports, implementation status dashboard, overdue alerts
- **Key Capabilities**:
  - Implementation tracking
  - Evidence verification
  - Status classification (implemented, partial, not implemented, superseded)
  - Escalation workflows
  - Trend analysis of recurring issues

#### 9. CISA Knowledge and Advisory Agent
- **Purpose**: Provide IS audit expertise, CISA guidance, IT governance advice
- **Inputs**: CISA materials, IT policies, system documentation, audit standards
- **Outputs**: IT audit programs, control guidance, best practice recommendations
- **Key Capabilities**:
  - IT governance framework mapping (COBIT, ITIL)
  - System development lifecycle review
  - Information security assessment
  - Business continuity/disaster recovery review
  - Data analytics for IT audit
  - CISA exam preparation support

### Inter-Agent Collaboration Patterns

1. **Sequential Handoff**: Planning → Risk → Financial/Procurement/Control → Evidence → Report → Follow-up
2. **Parallel Analysis**: Financial, Procurement, and Control agents work simultaneously on same audit
3. **Consultative**: CISA agent consulted during IT-related financial/procurement audits
4. **Validation Loop**: Evidence agent validates findings from other agents
5. **Synthesis**: Report agent synthesizes outputs from all specialist agents

## 5. Document Intelligence Pipeline

### Processing Flow
```
Upload → Virus Scan → Type Detection → Extraction → Classification → 
Chunking → Embedding → Vector Store → Index → Ready for Analysis
```

### Supported Formats
| Format | Library | Max Size | OCR Support |
|--------|---------|----------|-------------|
| PDF | pdfplumber, pymupdf | 500MB | Yes (Tesseract) |
| Word (.docx) | python-docx | 100MB | N/A |
| Excel (.xlsx) | openpyxl | 200MB | N/A |
| CSV | pandas | 500MB | N/A |
| Images | PIL + pytesseract | 50MB | Yes |

### Excel Large File Handling
- Streaming parsing with openpyxl (read-only mode)
- Chunked processing (1000 rows per batch)
- Background job with progress tracking
- Memory-efficient anomaly detection

### Document Classification
- Rule-based + ML classification
- Categories: financial_statement, procurement, contract, policy, evidence, report, correspondence, other
- Confidence scoring with human review queue for low confidence

## 6. LLM Integration Module

### Provider Abstraction Layer
```python
class LLMProvider(ABC):
    @abstractmethod
    async def complete(self, messages, model, **kwargs) -> LLMResponse
    @abstractmethod
    async def stream_complete(self, messages, model, **kwargs) -> AsyncGenerator
    @abstractmethod
    async def health_check(self) -> HealthStatus
    @abstractmethod
    def get_models(self) -> List[ModelConfig]
```

### Configuration Schema
```json
{
  "providers": [
    {
      "name": "primary",
      "type": "openai_compatible",
      "api_base_url": "https://api.openai.com/v1",
      "api_key": "${OPENAI_API_KEY}",
      "models": [
        {"id": "gpt-4o", "purpose": "primary", "max_tokens": 128000},
        {"id": "gpt-4o-mini", "purpose": "fast", "max_tokens": 128000}
      ],
      "timeout": 60,
      "max_retries": 3
    },
    {
      "name": "freellm",
      "type": "openai_compatible",
      "api_base_url": "https://free-llm-api.example.com/v1",
      "api_key": "${FREELLM_API_KEY}",
      "models": [
        {"id": "llama-3.1-70b", "purpose": "fallback", "max_tokens": 8192}
      ],
      "timeout": 120,
      "max_retries": 2
    }
  ],
  "routing": {
    "default": "primary",
    "fallback_chain": ["primary", "freellm"],
    "task_overrides": {
      "financial_analysis": "primary",
      "report_writing": "primary",
      "simple_qa": "freellm"
    }
  }
}
```

### Security
- API keys encrypted at rest using AES-256-GCM
- Keys never exposed to frontend
- Key rotation support
- Audit log of all LLM calls

## 7. Knowledge Base & RAG

### Ingestion Pipeline
```
Document Upload → Text Extraction → Section Detection → 
Semantic Chunking → Embedding Generation → Vector Store → 
Metadata Indexing → Search Ready
```

### Chunking Strategy
- **Legislation/Regulations**: By section/article (preserve legal structure)
- **Standards/Manuals**: By clause/paragraph with hierarchy
- **General Documents**: Semantic chunking (512 tokens, 50 overlap)
- **Tables**: Preserve as structured chunks with headers

### Retrieval
- Hybrid search: Vector similarity (70%) + BM25 keyword (30%)
- Re-ranking with cross-encoder
- Context window management
- Citation tracking with page/section references

### Citation Format
> Source: [Public Finance Act 2014] Section 12(3), Page 45
> "All payments must be supported by valid vouchers..."

## 8. Dashboard Analytics

### Key Metrics
- **Audit Portfolio**: Total, by status, by type, by risk rating
- **Findings**: Open/Closed, by risk level, by category, aging
- **Financial**: Exposure identified, recovered, questionable
- **Procurement**: Contracts reviewed, non-compliance rate, value at risk
- **Productivity**: Hours budgeted vs actual, completion rate, overdue findings
- **AI Activity**: Agent tasks completed, tokens used, accuracy feedback

### Visualizations
- Risk heat maps
- Trend charts (monthly/quarterly)
- Drill-down tables with filtering
- Export to PDF/Excel

## 9. Security & Governance

### Authentication & Authorization
- JWT access tokens (15 min) + refresh tokens (7 days)
- Role-based permissions matrix:
  | Permission | Admin | Audit Manager | Senior Auditor | Auditor | Viewer |
  |------------|-------|---------------|----------------|---------|--------|
  | Manage Users | ✓ | | | | |
  | Create Audits | ✓ | ✓ | ✓ | | |
  | Approve Findings | ✓ | ✓ | | | |
  | Upload Documents | ✓ | ✓ | ✓ | ✓ | |
  | Run AI Agents | ✓ | ✓ | ✓ | ✓ | |
  | View All Audits | ✓ | ✓ | ✓ | Own | Assigned |
  | Manage Knowledge Base | ✓ | ✓ | | | |
  | Configure LLM | ✓ | | | | |
  | View Audit Logs | ✓ | | | | |

### Data Protection
- Encryption at rest (PostgreSQL TDE / volume encryption)
- Encryption in transit (TLS 1.3)
- PII masking in logs
- Document access controls (audit-level, user-level)
- Secure file upload (type validation, size limits, quarantine)

### AI Governance
- Human approval required for:
  - Final finding creation
  - Report issuance
  - Financial record modifications
  - Official communications
- AI output labeled clearly
- Confidence scores displayed
- Override audit trail

## 10. UI/UX Design System

### Color Palette
```css
:root {
  --navy-900: #0B1D3A;      /* Primary background */
  --navy-800: #112D4E;      /* Sidebar, cards */
  --navy-700: #1A3C5E;      /* Hover states */
  --navy-600: #25506E;      /* Borders */
  --gold-500: #D4A843;      /* Primary accent */
  --gold-400: #E8C56D;      /* Hover accent */
  --gold-300: #F0D99E;      /* Subtle highlights */
  --white: #FFFFFF;         /* Text on dark */
  --gray-100: #F5F5F5;      /* Light backgrounds */
  --gray-200: #E5E5E5;      /* Borders light mode */
  --gray-600: #757575;      /* Muted text */
  --gray-900: #212121;      /* Dark text */
  --success: #2E7D32;
  --warning: #F57F17;
  --error: #C62828;
  --info: #1565C0;
}
```

### Typography
- **Headings**: Inter, weight 600-700
- **Body**: Inter, weight 400-500
- **Code/Mono**: JetBrains Mono

### Component Library
- Sidebar navigation (collapsible)
- Data tables (sortable, filterable, paginated, virtualized)
- Cards with consistent elevation
- Modal dialogs (accessible)
- Toast notifications
- Loading skeletons
- Progress indicators
- File upload zone (drag-drop, progress)
- Chat interface (markdown, code blocks, citations)
- Agent workspace (split view: context + conversation)

## 11. Implementation Roadmap

### Phase 1: Foundation (Weeks 1-3)
- [ ] Project setup: Monorepo structure, Docker, CI/CD
- [ ] Database: Schema, migrations, seed data
- [ ] Auth: JWT, RBAC, user management API
- [ ] Core API: CRUD for audits, users, documents
- [ ] Frontend: Layout, routing, auth pages, design system

### Phase 2: Document Intelligence (Weeks 4-5)
- [ ] File upload with validation
- [ ] Text extraction pipeline (PDF, Word, Excel, CSV, Images)
- [ ] OCR integration
- [ ] Document classification
- [ ] Vector embedding and storage
- [ ] Search API

### Phase 3: LLM Integration (Weeks 6-7)
- [ ] Provider abstraction layer
- [ ] Configuration management UI
- [ ] Health checks, fallback logic
- [ ] Token tracking, cost monitoring
- [ ] Prompt template system

### Phase 4: Knowledge Base & RAG (Weeks 8-9)
- [ ] Knowledge document management
- [ ] Ingestion pipeline with section detection
- [ ] Hybrid retrieval (vector + BM25)
- [ ] Citation generation
- [ ] Q&A interface

### Phase 5: Agent Framework (Weeks 10-12)
- [ ] Agent orchestrator
- [ ] Base agent class with tools
- [ ] All 9 specialized agents
- [ ] Inter-agent communication
- [ ] Task queue integration

### Phase 6: Specialized Capabilities (Weeks 13-15)
- [ ] Financial Analysis Agent (full implementation)
- [ ] Procurement Audit Agent (full implementation)
- [ ] Risk Assessment Agent
- [ ] Control Evaluation Agent
- [ ] Evidence Review Agent
- [ ] Report Writing Agent
- [ ] Follow-up Agent
- [ ] CISA Advisory Agent

### Phase 7: Dashboard & Analytics (Weeks 16-17)
- [ ] Dashboard metrics API
- [ ] Interactive charts
- [ ] Filtering and drill-down
- [ ] Export functionality
- [ ] Real-time updates

### Phase 8: Production Hardening (Weeks 18-20)
- [ ] Comprehensive testing (unit, integration, e2e)
- [ ] Security audit
- [ ] Performance optimization
- [ ] Backup/restore procedures
- [ ] Deployment documentation
- [ ] User guides
- [ ] Load testing

## 12. Deployment Architecture

### Local Development
```yaml
# docker-compose.yml
services:
  postgres:
    image: pgvector/pgvector:pg15
    environment:
      POSTGRES_DB: audit_intelligence
      POSTGRES_USER: audit_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports: ["5432:5432"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_USER}
      MINIO_ROOT_PASSWORD: ${MINIO_PASSWORD}
    ports: ["9000:9000", "9001:9001"]
    volumes:
      - minio_data:/data

  backend:
    build: ./backend
    environment:
      DATABASE_URL: postgresql+asyncpg://audit_user:${DB_PASSWORD}@postgres:5432/audit_intelligence
      REDIS_URL: redis://redis:6379
      MINIO_ENDPOINT: minio:9000
      MINIO_ACCESS_KEY: ${MINIO_USER}
      MINIO_SECRET_KEY: ${MINIO_PASSWORD}
    ports: ["8000:8000"]
    depends_on: [postgres, redis, minio]

  frontend:
    build: ./frontend
    ports: ["3000:3000"]
    depends_on: [backend]

  celery_worker:
    build: ./backend
    command: celery -A app.worker worker --loglevel=info
    depends_on: [backend, redis]

  celery_beat:
    build: ./backend
    command: celery -A app.worker beat --loglevel=info
    depends_on: [backend, redis]
```

### Production (Kubernetes)
- Namespace separation
- Ingress with TLS
- Horizontal pod autoscaling
- PostgreSQL: Cloud SQL / Patroni cluster
- Redis: Cluster mode
- MinIO: Distributed mode or S3
- Secrets: Vault / Sealed Secrets
- Monitoring: Prometheus Operator + Grafana
- Logging: Loki + Promtail

## 13. Testing Strategy

### Unit Tests (Target: 80% coverage)
- Domain logic (calculations, validations)
- Agent tools and utilities
- Document processing functions
- RAG retrieval and ranking

### Integration Tests
- API endpoints
- Database operations
- File upload/download
- LLM provider integration
- Celery task execution

### End-to-End Tests
- Critical user journeys
- Agent workflows
- Report generation
- Multi-user scenarios

### Performance Tests
- Large file upload (500MB)
- Excel processing (100k rows)
- Concurrent users (100+)
- Vector search latency

## 14. Backup & Recovery

### Database
- Daily automated backups (pg_dump)
- Point-in-time recovery (WAL archiving)
- Cross-region replication
- Monthly restore testing

### Files
- MinIO versioning enabled
- Cross-region replication
- Regular integrity checks

### Configuration
- GitOps for infrastructure
- Secrets in Vault
- Documentation in repository

---

*This architecture document serves as the single source of truth for the Government Audit Intelligence AI Platform implementation.*