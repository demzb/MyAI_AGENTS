"""Initial schema migration

Revision ID: 20261205_000000
Revises:
Create Date: 2026-12-05 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '20261205_000000'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enable pgvector extension
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # Create roles table
    op.create_table(
        'roles',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(50), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('permissions', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default='{}'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name')
    )
    op.create_index('ix_roles_name', 'roles', ['name'], unique=True)

    # Create users table
    op.create_table(
        'users',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('email', sa.String(255), nullable=False),
        sa.Column('password_hash', sa.String(255), nullable=False),
        sa.Column('full_name', sa.String(255), nullable=False),
        sa.Column('role_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('department', sa.String(100), nullable=True),
        sa.Column('position', sa.String(100), nullable=True),
        sa.Column('is_active', sa.Boolean(), server_default='true', nullable=False),
        sa.Column('last_login', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['role_id'], ['roles.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email')
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    op.create_index('ix_users_role_id', 'users', ['role_id'])

    # Create audits table
    op.create_table(
        'audits',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_number', sa.String(50), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('audit_type', sa.String(50), nullable=False),
        sa.Column('status', sa.String(30), server_default='planning', nullable=False),
        sa.Column('risk_rating', sa.String(20), nullable=True),
        sa.Column('lead_auditor_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('assigned_team', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('entity_name', sa.String(255), nullable=True),
        sa.Column('entity_code', sa.String(50), nullable=True),
        sa.Column('financial_year', sa.String(20), nullable=True),
        sa.Column('planning_start_date', sa.Date(), nullable=True),
        sa.Column('planning_end_date', sa.Date(), nullable=True),
        sa.Column('fieldwork_start_date', sa.Date(), nullable=True),
        sa.Column('fieldwork_end_date', sa.Date(), nullable=True),
        sa.Column('reporting_deadline', sa.Date(), nullable=True),
        sa.Column('actual_completion_date', sa.Date(), nullable=True),
        sa.Column('budget_hours', sa.Numeric(10, 2), nullable=True),
        sa.Column('actual_hours', sa.Numeric(10, 2), server_default='0', nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['lead_auditor_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('audit_number')
    )
    op.create_index('ix_audits_status', 'audits', ['status'])
    op.create_index('ix_audits_entity_name', 'audits', ['entity_name'])
    op.create_index('ix_audits_lead_auditor_id', 'audits', ['lead_auditor_id'])
    op.create_index('ix_audits_entity_financial_year', 'audits', ['entity_name', 'financial_year'])
    op.create_index('ix_audits_status_type', 'audits', ['status', 'audit_type'])

    # Create findings table
    op.create_table(
        'findings',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('finding_number', sa.String(50), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('criteria', sa.Text(), nullable=False),
        sa.Column('condition', sa.Text(), nullable=False),
        sa.Column('cause', sa.Text(), nullable=False),
        sa.Column('effect_risk', sa.Text(), nullable=False),
        sa.Column('recommendation', sa.Text(), nullable=False),
        sa.Column('management_response', sa.Text(), nullable=True),
        sa.Column('responsible_officer_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('implementation_deadline', sa.Date(), nullable=True),
        sa.Column('risk_level', sa.String(20), server_default='medium', nullable=False),
        sa.Column('finding_category', sa.String(50), server_default='other', nullable=False),
        sa.Column('status', sa.String(30), server_default='open', nullable=False),
        sa.Column('evidence_references', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('financial_exposure', sa.Numeric(15, 2), nullable=True),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('approved_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['responsible_officer_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['approved_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('audit_id', 'finding_number', name='uq_audit_finding_number')
    )
    op.create_index('ix_findings_audit_id', 'findings', ['audit_id'])
    op.create_index('ix_findings_status', 'findings', ['status'])
    op.create_index('ix_findings_risk_level', 'findings', ['risk_level'])
    op.create_index('ix_findings_category_risk', 'findings', ['finding_category', 'risk_level'])
    op.create_index('ix_findings_deadline', 'findings', ['implementation_deadline'])

    # Create documents table
    op.create_table(
        'documents',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('filename', sa.String(255), nullable=False),
        sa.Column('original_filename', sa.String(255), nullable=False),
        sa.Column('file_path', sa.String(500), nullable=False),
        sa.Column('file_size', sa.BigInteger(), nullable=False),
        sa.Column('mime_type', sa.String(100), nullable=False),
        sa.Column('document_type', sa.String(50), nullable=False),
        sa.Column('category', sa.String(50), nullable=True),
        sa.Column('status', sa.String(30), server_default='uploaded', nullable=False),
        sa.Column('ocr_status', sa.String(30), server_default='pending', nullable=False),
        sa.Column('extracted_text', sa.Text(), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('page_count', sa.Integer(), nullable=True),
        sa.Column('uploaded_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['uploaded_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_documents_audit_id', 'documents', ['audit_id'])
    op.create_index('ix_documents_status', 'documents', ['status'])
    op.create_index('ix_documents_type_category', 'documents', ['document_type', 'category'])
    op.create_index('ix_documents_uploaded_by', 'documents', ['uploaded_by'])
    op.create_index('ix_documents_audit_status', 'documents', ['audit_id', 'status'])

    # Create document_chunks table with vector support
    op.create_table(
        'document_chunks',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('document_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('chunk_index', sa.Integer(), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('embedding', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('page_number', sa.Integer(), nullable=True),
        sa.Column('section_title', sa.String(255), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['document_id'], ['documents.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_document_chunks_document_id', 'document_chunks', ['document_id'])
    op.create_index('ix_document_chunks_document_index', 'document_chunks', ['document_id', 'chunk_index'])

    # Create vector index for document_chunks (using JSONB for now, will be updated)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_document_chunks_embedding
        ON document_chunks USING ivfflat ((embedding)::vector vector_cosine_ops)
        WITH (lists = 100)
    """)

    # Create knowledge_documents table
    op.create_table(
        'knowledge_documents',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('document_type', sa.String(50), nullable=False),
        sa.Column('jurisdiction', sa.String(100), nullable=True),
        sa.Column('effective_date', sa.Date(), nullable=True),
        sa.Column('expiry_date', sa.Date(), nullable=True),
        sa.Column('version', sa.String(50), nullable=True),
        sa.Column('source_url', sa.String(500), nullable=True),
        sa.Column('tags', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('file_path', sa.String(500), nullable=True),
        sa.Column('file_size', sa.BigInteger(), nullable=True),
        sa.Column('mime_type', sa.String(100), nullable=True),
        sa.Column('status', sa.String(30), server_default='active', nullable=False),
        sa.Column('uploaded_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['uploaded_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_knowledge_documents_type_status', 'knowledge_documents', ['document_type', 'status'])
    op.create_index('ix_knowledge_documents_effective', 'knowledge_documents', ['effective_date'])
    op.create_index('ix_knowledge_documents_tags', 'knowledge_documents', ['tags'])

    # Create knowledge_chunks table
    op.create_table(
        'knowledge_chunks',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('knowledge_document_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('chunk_index', sa.Integer(), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('embedding', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('page_number', sa.Integer(), nullable=True),
        sa.Column('section_reference', sa.String(255), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['knowledge_document_id'], ['knowledge_documents.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_knowledge_chunks_doc_id', 'knowledge_chunks', ['knowledge_document_id'])
    op.create_index('ix_knowledge_chunks_doc_index', 'knowledge_chunks', ['knowledge_document_id', 'chunk_index'])

    # Create vector index for knowledge_chunks
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_knowledge_chunks_embedding
        ON knowledge_chunks USING ivfflat ((embedding)::vector vector_cosine_ops)
        WITH (lists = 100)
    """)

    # Create financial_transactions table
    op.create_table(
        'financial_transactions',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('document_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('transaction_date', sa.Date(), nullable=False),
        sa.Column('transaction_ref', sa.String(100), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('account_code', sa.String(50), nullable=True),
        sa.Column('account_name', sa.String(255), nullable=True),
        sa.Column('debit_amount', sa.Numeric(15, 2), server_default='0', nullable=False),
        sa.Column('credit_amount', sa.Numeric(15, 2), server_default='0', nullable=False),
        sa.Column('balance', sa.Numeric(15, 2), nullable=True),
        sa.Column('cost_center', sa.String(100), nullable=True),
        sa.Column('project_code', sa.String(100), nullable=True),
        sa.Column('vendor_name', sa.String(255), nullable=True),
        sa.Column('invoice_number', sa.String(100), nullable=True),
        sa.Column('payment_method', sa.String(50), nullable=True),
        sa.Column('batch_reference', sa.String(100), nullable=True),
        sa.Column('is_anomaly', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('anomaly_reasons', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('row_hash', sa.String(64), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['document_id'], ['documents.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_financial_transactions_audit_id', 'financial_transactions', ['audit_id'])
    op.create_index('ix_financial_transactions_date', 'financial_transactions', ['transaction_date'])
    op.create_index('ix_financial_transactions_anomaly', 'financial_transactions', ['is_anomaly'])
    op.create_index('ix_financial_transactions_audit_date', 'financial_transactions', ['audit_id', 'transaction_date'])
    op.create_index('ix_financial_transactions_account', 'financial_transactions', ['account_code', 'transaction_date'])
    op.create_index('ix_financial_transactions_vendor', 'financial_transactions', ['vendor_name'])
    op.create_index('ix_financial_transactions_anomaly_hash', 'financial_transactions', ['is_anomaly', 'row_hash'])

    # Create procurement_records table
    op.create_table(
        'procurement_records',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('document_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('record_type', sa.String(50), nullable=False),
        sa.Column('reference_number', sa.String(100), nullable=True),
        sa.Column('title', sa.String(255), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('procurement_method', sa.String(50), nullable=True),
        sa.Column('estimated_value', sa.Numeric(15, 2), nullable=True),
        sa.Column('awarded_value', sa.Numeric(15, 2), nullable=True),
        sa.Column('currency', sa.String(3), server_default='GMD', nullable=False),
        sa.Column('supplier_name', sa.String(255), nullable=True),
        sa.Column('supplier_tax_id', sa.String(50), nullable=True),
        sa.Column('tender_open_date', sa.Date(), nullable=True),
        sa.Column('tender_close_date', sa.Date(), nullable=True),
        sa.Column('award_date', sa.Date(), nullable=True),
        sa.Column('contract_start_date', sa.Date(), nullable=True),
        sa.Column('contract_end_date', sa.Date(), nullable=True),
        sa.Column('variation_number', sa.Integer(), server_default='0', nullable=False),
        sa.Column('variation_reason', sa.Text(), nullable=True),
        sa.Column('variation_amount', sa.Numeric(15, 2), nullable=True),
        sa.Column('payment_status', sa.String(30), nullable=True),
        sa.Column('compliance_status', sa.String(30), nullable=True),
        sa.Column('compliance_issues', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['document_id'], ['documents.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_procurement_records_audit_id', 'procurement_records', ['audit_id'])
    op.create_index('ix_procurement_records_type', 'procurement_records', ['record_type'])
    op.create_index('ix_procurement_records_supplier', 'procurement_records', ['supplier_name'])
    op.create_index('ix_procurement_records_compliance', 'procurement_records', ['compliance_status'])
    op.create_index('ix_procurement_audit_type', 'procurement_records', ['audit_id', 'record_type'])

    # Create risk_assessments table
    op.create_table(
        'risk_assessments',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('risk_area', sa.String(100), nullable=False),
        sa.Column('risk_description', sa.Text(), nullable=False),
        sa.Column('inherent_likelihood', sa.Integer(), nullable=False),
        sa.Column('inherent_impact', sa.Integer(), nullable=False),
        sa.Column('inherent_risk_score', sa.Integer(), sa.Computed('inherent_likelihood * inherent_impact'), nullable=False),
        sa.Column('control_effectiveness', sa.Integer(), nullable=True),
        sa.Column('residual_likelihood', sa.Integer(), nullable=True),
        sa.Column('residual_impact', sa.Integer(), nullable=True),
        sa.Column('residual_risk_score', sa.Integer(), sa.Computed('residual_likelihood * residual_impact'), nullable=True),
        sa.Column('risk_owner_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('mitigation_strategy', sa.Text(), nullable=True),
        sa.Column('status', sa.String(30), server_default='identified', nullable=False),
        sa.Column('assessed_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('assessed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['risk_owner_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['assessed_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_risk_assessments_audit_id', 'risk_assessments', ['audit_id'])
    op.create_index('ix_risk_assessments_status', 'risk_assessments', ['status'])
    op.create_index('ix_risk_assessments_score', 'risk_assessments', ['inherent_risk_score'])
    op.create_index('ix_risk_assessments_audit_status', 'risk_assessments', ['audit_id', 'status'])

    # Create control_evaluations table
    op.create_table(
        'control_evaluations',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('control_area', sa.String(100), nullable=False),
        sa.Column('control_objective', sa.Text(), nullable=False),
        sa.Column('control_description', sa.Text(), nullable=True),
        sa.Column('control_type', sa.String(30), nullable=True),
        sa.Column('control_frequency', sa.String(30), nullable=True),
        sa.Column('design_effectiveness', sa.String(20), nullable=True),
        sa.Column('operating_effectiveness', sa.String(20), nullable=True),
        sa.Column('testing_approach', sa.Text(), nullable=True),
        sa.Column('sample_size', sa.Integer(), nullable=True),
        sa.Column('exceptions_found', sa.Integer(), server_default='0', nullable=False),
        sa.Column('exception_details', sa.Text(), nullable=True),
        sa.Column('overall_rating', sa.String(20), nullable=True),
        sa.Column('evaluated_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('evaluated_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['evaluated_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_control_evaluations_audit_id', 'control_evaluations', ['audit_id'])
    op.create_index('ix_control_evaluations_area', 'control_evaluations', ['control_area'])
    op.create_index('ix_control_evaluations_rating', 'control_evaluations', ['overall_rating'])
    op.create_index('ix_control_evaluations_audit_area', 'control_evaluations', ['audit_id', 'control_area'])

    # Create agent_conversations table
    op.create_table(
        'agent_conversations',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('agent_type', sa.String(50), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('title', sa.String(255), nullable=True),
        sa.Column('context', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('status', sa.String(30), server_default='active', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_agent_conversations_audit_id', 'agent_conversations', ['audit_id'])
    op.create_index('ix_agent_conversations_agent_type', 'agent_conversations', ['agent_type'])
    op.create_index('ix_agent_conversations_audit_agent', 'agent_conversations', ['audit_id', 'agent_type'])

    # Create agent_messages table
    op.create_table(
        'agent_messages',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('conversation_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('role', sa.String(20), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('tool_calls', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('tool_results', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False),
        sa.Column('token_usage', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('model_used', sa.String(100), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['conversation_id'], ['agent_conversations.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_agent_messages_conversation_id', 'agent_messages', ['conversation_id'])
    op.create_index('ix_agent_messages_conversation_created', 'agent_messages', ['conversation_id', 'created_at'])

    # Create agent_tasks table
    op.create_table(
        'agent_tasks',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('audit_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('conversation_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('agent_type', sa.String(50), nullable=False),
        sa.Column('task_type', sa.String(100), nullable=False),
        sa.Column('input_data', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('output_data', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('status', sa.String(30), server_default='pending', nullable=False),
        sa.Column('progress', sa.Integer(), server_default='0', nullable=False),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['audit_id'], ['audits.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['conversation_id'], ['agent_conversations.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_agent_tasks_audit_id', 'agent_tasks', ['audit_id'])
    op.create_index('ix_agent_tasks_status', 'agent_tasks', ['status'])
    op.create_index('ix_agent_tasks_agent_type', 'agent_tasks', ['agent_type'])
    op.create_index('ix_agent_tasks_audit_status', 'agent_tasks', ['audit_id', 'status'])
    op.create_index('ix_agent_tasks_agent_type_status', 'agent_tasks', ['agent_type', 'status'])

    # Create llm_providers table
    op.create_table(
        'llm_providers',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('provider_type', sa.String(50), nullable=False),
        sa.Column('api_base_url', sa.String(500), nullable=True),
        sa.Column('api_key_encrypted', sa.Text(), nullable=True),
        sa.Column('models', postgresql.JSONB(astext_type=sa.Text()), server_default='[]', nullable=False),
        sa.Column('is_primary', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('is_fallback', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('is_active', sa.Boolean(), server_default='true', nullable=False),
        sa.Column('health_check_endpoint', sa.String(500), nullable=True),
        sa.Column('timeout_seconds', sa.Integer(), server_default='60', nullable=False),
        sa.Column('max_retries', sa.Integer(), server_default='3', nullable=False),
        sa.Column('rate_limit_rpm', sa.Integer(), server_default='60', nullable=False),
        sa.Column('rate_limit_tpm', sa.Integer(), server_default='100000', nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name')
    )
    op.create_index('ix_llm_providers_active', 'llm_providers', ['is_active'])
    op.create_index('ix_llm_providers_primary_fallback', 'llm_providers', ['is_primary', 'is_fallback'])

    # Create audit_logs table
    op.create_table(
        'audit_logs',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('action', sa.String(100), nullable=False),
        sa.Column('resource_type', sa.String(50), nullable=True),
        sa.Column('resource_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('old_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('new_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('ip_address', sa.String(45), nullable=True),
        sa.Column('user_agent', sa.Text(), nullable=True),
        sa.Column('success', sa.Boolean(), server_default='true', nullable=False),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_audit_logs_user_id', 'audit_logs', ['user_id'])
    op.create_index('ix_audit_logs_created_at', 'audit_logs', ['created_at'])
    op.create_index('ix_audit_logs_action', 'audit_logs', ['action'])
    op.create_index('ix_audit_logs_resource', 'audit_logs', ['resource_type', 'resource_id'])
    op.create_index('ix_audit_logs_user_created', 'audit_logs', ['user_id', 'created_at'])
    op.create_index('ix_audit_logs_action_created', 'audit_logs', ['action', 'created_at'])


def downgrade() -> None:
    # Drop tables in reverse order
    op.drop_table('audit_logs')
    op.drop_table('llm_providers')
    op.drop_table('agent_tasks')
    op.drop_table('agent_messages')
    op.drop_table('agent_conversations')
    op.drop_table('control_evaluations')
    op.drop_table('risk_assessments')
    op.drop_table('procurement_records')
    op.drop_table('financial_transactions')
    op.drop_table('knowledge_chunks')
    op.drop_table('knowledge_documents')
    op.drop_table('document_chunks')
    op.drop_table('documents')
    op.drop_table('findings')
    op.drop_table('audits')
    op.drop_table('users')
    op.drop_table('roles')

    # Drop pgvector extension (optional, might affect other databases)
    # op.execute("DROP EXTENSION IF EXISTS vector")