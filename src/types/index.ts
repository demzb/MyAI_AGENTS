export interface User {
  id: string
  email: string
  full_name: string
  role_id: string | null
  role_name: string | null
  department: string | null
  position: string | null
  is_active: boolean
  last_login: string | null
  created_at: string
  updated_at: string
  role_permissions?: Record<string, string[]>
}

export interface Role {
  id: string
  name: string
  description: string | null
  permissions: Record<string, string[]>
  created_at: string
}

export interface Audit {
  id: string
  audit_number: string
  title: string
  description: string | null
  audit_type: AuditType
  status: AuditStatus
  risk_rating: RiskRating | null
  lead_auditor_id: string | null
  lead_auditor_name: string | null
  assigned_team: string[]
  entity_name: string | null
  entity_code: string | null
  financial_year: string | null
  planning_start_date: string | null
  planning_end_date: string | null
  fieldwork_start_date: string | null
  fieldwork_end_date: string | null
  reporting_deadline: string | null
  actual_completion_date: string | null
  budget_hours: number | null
  actual_hours: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export type AuditType =
  | 'financial'
  | 'performance'
  | 'compliance'
  | 'it'
  | 'procurement'
  | 'follow_up'
  | 'special'
  | 'pre_implementation'
  | 'post_implementation'

export type AuditStatus =
  | 'planning'
  | 'fieldwork'
  | 'reporting'
  | 'completed'
  | 'archived'
  | 'cancelled'

export type RiskRating = 'high' | 'medium' | 'low'

export interface Finding {
  id: string
  audit_id: string
  finding_number: string
  title: string
  criteria: string
  condition: string
  cause: string
  effect_risk: string
  recommendation: string
  management_response: string | null
  responsible_officer_id: string | null
  responsible_officer_name: string | null
  implementation_deadline: string | null
  risk_level: RiskLevel
  finding_category: FindingCategory
  status: FindingStatus
  evidence_references: string[]
  financial_exposure: number | null
  created_by: string | null
  approved_by: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

export type FindingStatus =
  | 'open'
  | 'in_progress'
  | 'implemented'
  | 'rejected'
  | 'deferred'
  | 'superseded'

export type FindingCategory =
  | 'financial'
  | 'procurement'
  | 'compliance'
  | 'control'
  | 'it'
  | 'operational'
  | 'governance'
  | 'fraud'
  | 'other'

export type RiskLevel =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'informational'

export interface Document {
  id: string
  audit_id: string | null
  filename: string
  original_filename: string
  file_size: number
  mime_type: string
  document_type: DocumentType
  category: DocumentCategory | null
  status: DocumentStatus
  ocr_status: OCRStatus
  page_count: number | null
  extracted_text?: string | null
  metadata: Record<string, any>
  uploaded_by: string | null
  uploaded_by_name: string | null
  created_at: string
  updated_at: string
}

export type DocumentType =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'csv'
  | 'image'
  | 'scanned'
  | 'other'

export type DocumentCategory =
  | 'financial_statement'
  | 'procurement'
  | 'contract'
  | 'policy'
  | 'evidence'
  | 'report'
  | 'correspondence'
  | 'regulation'
  | 'standard'
  | 'manual'
  | 'other'

export type DocumentStatus =
  | 'uploaded'
  | 'processing'
  | 'processed'
  | 'failed'
  | 'archived'
  | 'quarantined'

export type OCRStatus =
  | 'pending'
  | 'completed'
  | 'failed'
  | 'not_required'

export interface KnowledgeDocument {
  id: string
  title: string
  description: string | null
  document_type: KnowledgeDocumentType
  jurisdiction: string | null
  effective_date: string | null
  expiry_date: string | null
  version: string | null
  source_url: string | null
  tags: string[]
  file_path: string | null
  file_size: number | null
  mime_type: string | null
  status: KnowledgeDocumentStatus
  uploaded_by: string | null
  uploaded_by_name: string | null
  created_at: string
  updated_at: string
}

export type KnowledgeDocumentType =
  | 'legislation'
  | 'regulation'
  | 'standard'
  | 'manual'
  | 'circular'
  | 'policy'
  | 'cisa_material'
  | 'guidance'
  | 'template'
  | 'other'

export type KnowledgeDocumentStatus =
  | 'active'
  | 'archived'
  | 'superseded'
  | 'draft'

export interface KnowledgeChunk {
  id: string
  document_id: string
  content: string
  page_number: number | null
  section_reference: string | null
  similarity_score: number
  metadata: Record<string, any>
}

export interface KnowledgeSearchResult {
  chunk_id: string
  document_id: string
  document_title: string
  document_type: KnowledgeDocumentType
  content: string
  page_number: number | null
  section_reference: string | null
  similarity_score: number
  metadata: Record<string, any>
}

export interface AgentConversation {
  id: string
  audit_id: string
  agent_type: AgentType
  user_id: string | null
  title: string | null
  context: Record<string, any>
  status: ConversationStatus
  messages?: AgentMessage[]
  created_at: string
  updated_at: string
}

export type AgentType =
  | 'planning'
  | 'financial'
  | 'procurement'
  | 'risk'
  | 'control'
  | 'evidence'
  | 'report'
  | 'followup'
  | 'cisa'

export type ConversationStatus =
  | 'active'
  | 'completed'
  | 'archived'

export interface AgentMessage {
  id: string
  conversation_id: string
  role: MessageRole
  content: string
  tool_calls: ToolCall[]
  tool_results: ToolResult[]
  metadata: Record<string, any>
  token_usage: TokenUsage | null
  model_used: string | null
  created_at: string
}

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool'

export interface ToolCall {
  id: string
  name: string
  arguments: Record<string, any>
}

export interface ToolResult {
  tool_call_id: string
  name: string
  content: string
  is_error: boolean
}

export interface TokenUsage {
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
}

export interface AgentTask {
  id: string
  audit_id: string
  conversation_id: string | null
  agent_type: AgentType
  task_type: string
  input_data: Record<string, any>
  output_data: Record<string, any> | null
  status: TaskStatus
  progress: number
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export type TaskStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type LLMProviderType =
  | 'openai'
  | 'azure'
  | 'freellm'
  | 'ollama'
  | 'custom'
  | 'anthropic'
  | 'cohere'
  | 'google'

export type ModelPurpose =
  | 'primary'
  | 'fast'
  | 'fallback'
  | 'embedding'
  | 'reasoning'
  | 'code'

export interface LLMProvider {
  id: string
  name: string
  provider_type: LLMProviderType
  api_base_url: string | null
  models: ModelConfig[]
  is_primary: boolean
  is_fallback: boolean
  is_active: boolean
  timeout_seconds?: number
  max_retries?: number
  created_at: string
  updated_at: string
}

export interface ModelConfig {
  id: string
  purpose: ModelPurpose
  max_tokens: number
}

export interface PaginatedResponse<T> {
  items?: T[]
  audits?: T[]
  findings?: T[]
  documents?: T[]
  users?: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface AuditStats {
  total: number
  by_status: Record<string, number>
  by_type: Record<string, number>
  by_risk_rating: Record<string, number>
  overdue: number
  completed_this_month: number
}

export interface DashboardMetrics {
  total_audits: number
  completed_audits: number
  ongoing_audits: number
  outstanding_findings: number
  high_risk_findings: number
  recommendations_implemented: number
  recommendations_overdue: number
  financial_exposure_identified: number
  by_status: Record<string, number>
  by_type?: Record<string, number>
  by_risk_rating?: Record<string, number>
  overdue?: number
  completed_this_month?: number
  recent_ai_activities?: AIActivity[]
}

export interface AIActivity {
  id: string
  agent_type: AgentType
  task_type: string
  audit_id: string
  audit_title: string
  status: TaskStatus
  created_at: string
  completed_at: string | null
}

export interface FinancialTransaction {
  id: string
  audit_id: string
  document_id: string | null
  transaction_date: string
  transaction_ref: string | null
  description: string | null
  account_code: string | null
  account_name: string | null
  debit_amount: number
  credit_amount: number
  balance: number | null
  cost_center: string | null
  project_code: string | null
  vendor_name: string | null
  invoice_number: string | null
  payment_method: string | null
  batch_reference: string | null
  is_anomaly: boolean
  anomaly_reasons: string[]
  created_at: string
}

export interface ProcurementRecord {
  id: string
  audit_id: string
  document_id: string | null
  record_type: ProcurementRecordType
  reference_number: string | null
  title: string | null
  description: string | null
  procurement_method: ProcurementMethod | null
  estimated_value: number | null
  awarded_value: number | null
  currency: string
  supplier_name: string | null
  supplier_tax_id: string | null
  tender_open_date: string | null
  tender_close_date: string | null
  award_date: string | null
  contract_start_date: string | null
  contract_end_date: string | null
  variation_number: number
  variation_reason: string | null
  variation_amount: number | null
  payment_status: PaymentStatus | null
  compliance_status: ComplianceStatus | null
  compliance_issues: string[]
  created_at: string
  updated_at: string
}

export type ProcurementRecordType =
  | 'plan'
  | 'tender'
  | 'quotation'
  | 'contract'
  | 'variation'
  | 'payment'
  | 'delivery'
  | 'evaluation'
  | 'award'

export type ProcurementMethod =
  | 'open_tender'
  | 'restricted_tender'
  | 'direct_procurement'
  | 'rfq'
  | 'sole_source'
  | 'framework_agreement'
  | 'emergency'

export type PaymentStatus =
  | 'pending'
  | 'partial'
  | 'paid'
  | 'overdue'
  | 'disputed'

export type ComplianceStatus =
  | 'compliant'
  | 'non_compliant'
  | 'under_review'
  | 'not_applicable'

export interface RiskAssessment {
  id: string
  audit_id: string
  risk_area: string
  risk_description: string
  inherent_likelihood: number
  inherent_impact: number
  inherent_risk_score: number
  control_effectiveness: number | null
  residual_likelihood: number | null
  residual_impact: number | null
  residual_risk_score: number | null
  risk_owner_id: string | null
  mitigation_strategy: string | null
  status: RiskStatus
  assessed_by: string | null
  assessed_at: string | null
  created_at: string
  updated_at: string
}

export type RiskStatus =
  | 'identified'
  | 'assessed'
  | 'mitigated'
  | 'monitoring'
  | 'closed'

export interface ControlEvaluation {
  id: string
  audit_id: string
  control_area: string
  control_objective: string
  control_description: string | null
  control_type: ControlType | null
  control_frequency: ControlFrequency | null
  design_effectiveness: ControlEffectiveness | null
  operating_effectiveness: ControlEffectiveness | null
  testing_approach: string | null
  sample_size: number | null
  exceptions_found: number
  exception_details: string | null
  overall_rating: OverallRating | null
  evaluated_by: string | null
  evaluated_at: string | null
  created_at: string
  updated_at: string
}

export type ControlType =
  | 'preventive'
  | 'detective'
  | 'corrective'
  | 'compensating'

export type ControlFrequency =
  | 'continuous'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'annually'
  | 'ad_hoc'

export type ControlEffectiveness =
  | 'effective'
  | 'partially_effective'
  | 'ineffective'
  | 'not_tested'

export type OverallRating =
  | 'strong'
  | 'adequate'
  | 'needs_improvement'
  | 'weak'

// Utility types
export type StatusColorMap = Record<string, string>

export const STATUS_COLORS: StatusColorMap = {
  // Audit status
  planning: 'badge-primary',
  fieldwork: 'badge-info',
  reporting: 'badge-gold',
  completed: 'badge-success',
  archived: 'badge-primary',
  cancelled: 'badge-error',

  // Finding status
  open: 'badge-error',
  in_progress: 'badge-warning',
  implemented: 'badge-success',
  rejected: 'badge-error',
  deferred: 'badge-primary',
  superseded: 'badge-primary',

  // Risk level
  critical: 'badge-error',
  high: 'badge-error',
  medium: 'badge-warning',
  low: 'badge-info',
  informational: 'badge-primary',

  // Document status
  uploaded: 'badge-primary',
  processing: 'badge-info',
  processed: 'badge-success',
  failed: 'badge-error',
  quarantined: 'badge-warning',

  // Task status
  pending: 'badge-primary',
  running: 'badge-info',
}

export const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  financial: 'Financial Audit',
  performance: 'Performance Audit',
  compliance: 'Compliance Audit',
  it: 'IT Audit',
  procurement: 'Procurement Audit',
  follow_up: 'Follow-up Audit',
  special: 'Special Audit',
  pre_implementation: 'Pre-Implementation Review',
  post_implementation: 'Post-Implementation Review',
}

export const FINDING_CATEGORY_LABELS: Record<FindingCategory, string> = {
  financial: 'Financial',
  procurement: 'Procurement',
  compliance: 'Compliance',
  control: 'Internal Control',
  it: 'Information Technology',
  operational: 'Operational',
  governance: 'Governance',
  fraud: 'Fraud',
  other: 'Other',
}

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  informational: 'Informational',
}

export const AGENT_TYPE_LABELS: Record<AgentType, string> = {
  planning: 'Audit Planning',
  financial: 'Financial Analysis',
  procurement: 'Procurement Audit',
  risk: 'Risk Assessment',
  control: 'Control Evaluation',
  evidence: 'Evidence Review',
  report: 'Report Writing',
  followup: 'Follow-up',
  cisa: 'CISA Advisory',
}

export const AGENT_TYPE_DESCRIPTIONS: Record<AgentType, string> = {
  planning: 'Develop risk-based audit plans, engagement letters, and planning memoranda',
  financial: 'Analyze financial data, detect anomalies, reconcile records, and identify unusual transactions',
  procurement: 'Examine procurement compliance, identify irregularities, review contracts and payments',
  risk: 'Identify, assess, and prioritize audit risks with risk heat maps and registers',
  control: 'Evaluate design and operating effectiveness of internal controls (COSO framework)',
  evidence: 'Review, classify, and validate audit evidence with sufficiency assessment',
  report: 'Generate professional audit reports following government standards',
  followup: 'Track implementation of recommendations and verify corrective actions',
  cisa: 'Provide IS audit expertise, CISA guidance, and IT governance advice',
}
