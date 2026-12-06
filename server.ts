import express, { Request, Response, NextFunction } from 'express'
import cors from 'cors'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'
import fs from 'fs'
import { createServer as createViteServer } from 'vite'

const PORT = Number(process.env.PORT || 3000)
const HOST = '0.0.0.0'
const JWT_SECRET = process.env.JWT_SECRET || process.env.SECRET_KEY || 'dev-audit-intelligence-secret-key'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@audit.gov.gm'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ChangeMe123!@#'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
})

interface RoleRecord {
  id: string
  name: string
  description: string | null
  permissions: Record<string, string[]>
  created_at: string
}

interface UserRecord {
  id: string
  email: string
  password_hash: string
  full_name: string
  role_id: string | null
  department: string | null
  position: string | null
  is_active: boolean
  last_login: string | null
  created_at: string
  updated_at: string
}

interface AuditRecord {
  id: string
  audit_number: string
  title: string
  description: string | null
  audit_type: string
  status: string
  risk_rating: string | null
  lead_auditor_id: string | null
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

interface FindingRecord {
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
  implementation_deadline: string | null
  risk_level: string
  finding_category: string
  status: string
  evidence_references: string[]
  financial_exposure: number | null
  created_by: string | null
  approved_by: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

interface DocumentRecord {
  id: string
  audit_id: string | null
  filename: string
  original_filename: string
  file_size: number
  mime_type: string
  document_type: string
  category: string | null
  status: string
  ocr_status: string
  page_count: number | null
  extracted_text: string | null
  metadata: Record<string, unknown>
  uploaded_by: string | null
  content_buffer?: Buffer
  created_at: string
  updated_at: string
}

interface KnowledgeDocRecord {
  id: string
  title: string
  description: string | null
  document_type: string
  jurisdiction: string | null
  effective_date: string | null
  expiry_date: string | null
  version: string | null
  source_url: string | null
  tags: string[]
  file_path: string | null
  file_size: number | null
  mime_type: string | null
  status: string
  uploaded_by: string | null
  content_text: string
  content_buffer?: Buffer
  created_at: string
  updated_at: string
}

interface KnowledgeChunkRecord {
  id: string
  document_id: string
  content: string
  page_number: number | null
  section_reference: string | null
  metadata: Record<string, unknown>
}

interface ConversationRecord {
  id: string
  audit_id: string
  agent_type: string
  user_id: string | null
  title: string | null
  context: Record<string, unknown>
  status: string
  created_at: string
  updated_at: string
}

interface MessageRecord {
  id: string
  conversation_id: string
  role: string
  content: string
  tool_calls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>
  tool_results: Array<{ tool_call_id: string; name: string; content: string; is_error: boolean }>
  metadata: Record<string, unknown>
  token_usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | null
  model_used: string | null
  created_at: string
}

interface TaskRecord {
  id: string
  audit_id: string
  conversation_id: string | null
  agent_type: string
  task_type: string
  input_data: Record<string, unknown>
  output_data: Record<string, unknown> | null
  status: string
  progress: number
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

interface LLMProviderRecord {
  id: string
  name: string
  provider_type: string
  api_base_url: string | null
  api_key?: string
  models: Array<{ id: string; purpose: string; max_tokens: number }>
  is_primary: boolean
  is_fallback: boolean
  is_active: boolean
  timeout_seconds: number
  max_retries: number
  created_at: string
  updated_at: string
}

interface FinancialTxRecord {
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

interface ProcurementRecord {
  id: string
  audit_id: string
  document_id: string | null
  record_type: string
  reference_number: string | null
  title: string | null
  description: string | null
  procurement_method: string | null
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
  payment_status: string | null
  compliance_status: string | null
  compliance_issues: string[]
  created_at: string
  updated_at: string
}

interface RiskAssessmentRecord {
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
  status: string
  assessed_by: string | null
  assessed_at: string | null
  created_at: string
  updated_at: string
}

interface ControlEvaluationRecord {
  id: string
  audit_id: string
  control_area: string
  control_objective: string
  control_description: string | null
  control_type: string | null
  control_frequency: string | null
  design_effectiveness: string | null
  operating_effectiveness: string | null
  testing_approach: string | null
  sample_size: number | null
  exceptions_found: number
  exception_details: string | null
  overall_rating: string | null
  evaluated_by: string | null
  evaluated_at: string | null
  created_at: string
  updated_at: string
}

const nowIso = () => new Date().toISOString()

function qStr(val: unknown): string {
  if (typeof val === 'string') return val
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0]
  return ''
}

function pStr(val: unknown): string {
  if (typeof val === 'string') return val
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0]
  return ''
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  if (!cookieHeader) return result
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx > 0) {
      const k = part.slice(0, idx).trim()
      const v = decodeURIComponent(part.slice(idx + 1).trim())
      result[k] = v
    }
  }
  return result
}

// -------------------- Seed Data --------------------
const roles: RoleRecord[] = [
  {
    id: 'role-admin',
    name: 'admin',
    description: 'System Administrator with full access',
    permissions: {
      users: ['create', 'read', 'update', 'delete', 'manage_roles'],
      audits: ['create', 'read', 'update', 'delete', 'manage_all'],
      findings: ['create', 'read', 'update', 'delete', 'approve', 'manage_all'],
      documents: ['create', 'read', 'update', 'delete', 'manage_all'],
      knowledge_base: ['create', 'read', 'update', 'delete', 'manage_all'],
      agents: ['run', 'configure', 'view_logs'],
      llm_providers: ['create', 'read', 'update', 'delete', 'test'],
      reports: ['generate', 'export', 'manage_templates'],
      settings: ['read', 'update'],
      audit_logs: ['read'],
    },
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-audit-manager',
    name: 'audit_manager',
    description: 'Audit Manager overseeing multiple engagements',
    permissions: {
      users: ['read'],
      audits: ['create', 'read', 'update', 'manage_assigned'],
      findings: ['create', 'read', 'update', 'approve', 'manage_assigned'],
      documents: ['create', 'read', 'update', 'manage_assigned'],
      knowledge_base: ['create', 'read', 'update'],
      agents: ['run', 'view_logs'],
      llm_providers: ['read'],
      reports: ['generate', 'export'],
      settings: ['read'],
      audit_logs: ['read'],
    },
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-senior-auditor',
    name: 'senior_auditor',
    description: 'Senior Auditor leading fieldwork and supervision',
    permissions: {
      users: ['read'],
      audits: ['create', 'read', 'update', 'manage_assigned'],
      findings: ['create', 'read', 'update', 'manage_assigned'],
      documents: ['create', 'read', 'update', 'manage_assigned'],
      knowledge_base: ['read'],
      agents: ['run', 'view_logs'],
      llm_providers: ['read'],
      reports: ['generate'],
      settings: ['read'],
      audit_logs: [],
    },
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-auditor',
    name: 'auditor',
    description: 'Field Auditor executing testing and evidence review',
    permissions: {
      users: ['read'],
      audits: ['read', 'update_own'],
      findings: ['create', 'read', 'update_own'],
      documents: ['create', 'read', 'update_own'],
      knowledge_base: ['read'],
      agents: ['run'],
      llm_providers: [],
      reports: ['generate'],
      settings: ['read'],
      audit_logs: [],
    },
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-viewer',
    name: 'viewer',
    description: 'Read-only stakeholder access',
    permissions: {
      users: [],
      audits: ['read'],
      findings: ['read'],
      documents: ['read'],
      knowledge_base: ['read'],
      agents: [],
      llm_providers: [],
      reports: ['read'],
      settings: [],
      audit_logs: [],
    },
    created_at: '2026-01-01T00:00:00.000Z',
  },
]

const adminHash = bcrypt.hashSync(ADMIN_PASSWORD, 10)
const users: UserRecord[] = [
  {
    id: 'user-admin',
    email: ADMIN_EMAIL,
    password_hash: adminHash,
    full_name: 'System Administrator',
    role_id: 'role-admin',
    department: 'National Audit Office',
    position: 'Director of Audit Systems',
    is_active: true,
    last_login: '2026-06-15T08:30:00.000Z',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-06-15T08:30:00.000Z',
  },
  {
    id: 'user-manager',
    email: 'manager@audit.gov.gm',
    password_hash: adminHash,
    full_name: 'Aminata Jallow',
    role_id: 'role-audit-manager',
    department: 'Central Government Audit',
    position: 'Audit Manager',
    is_active: true,
    last_login: '2026-06-14T14:20:00.000Z',
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-06-14T14:20:00.000Z',
  },
  {
    id: 'user-senior',
    email: 'senior@audit.gov.gm',
    password_hash: adminHash,
    full_name: 'Lamin Touray',
    role_id: 'role-senior-auditor',
    department: 'Procurement & Infrastructure Audit',
    position: 'Senior Auditor',
    is_active: true,
    last_login: '2026-06-13T11:10:00.000Z',
    created_at: '2026-01-15T09:00:00.000Z',
    updated_at: '2026-06-13T11:10:00.000Z',
  },
  {
    id: 'user-auditor',
    email: 'auditor@audit.gov.gm',
    password_hash: adminHash,
    full_name: 'Mariama Ceesay',
    role_id: 'role-auditor',
    department: 'IT & Financial Systems Audit',
    position: 'IS Auditor',
    is_active: true,
    last_login: '2026-06-12T16:45:00.000Z',
    created_at: '2026-02-01T09:00:00.000Z',
    updated_at: '2026-06-12T16:45:00.000Z',
  },
]

const audits: AuditRecord[] = [
  {
    id: 'audit-001',
    audit_number: 'AUD-2026-001',
    title: 'Financial & Compliance Audit of Ministry of Health FY 2025',
    description: 'Comprehensive statutory audit of medical supplies procurement, payroll controls, and donor fund disbursements for FY 2025.',
    audit_type: 'financial',
    status: 'fieldwork',
    risk_rating: 'high',
    lead_auditor_id: 'user-manager',
    assigned_team: ['user-manager', 'user-senior', 'user-auditor'],
    entity_name: 'Ministry of Health',
    entity_code: 'MOH',
    financial_year: '2025',
    planning_start_date: '2026-01-15',
    planning_end_date: '2026-02-15',
    fieldwork_start_date: '2026-02-20',
    fieldwork_end_date: '2026-07-15',
    reporting_deadline: '2026-08-30',
    actual_completion_date: null,
    budget_hours: 480,
    actual_hours: 312,
    created_by: 'user-admin',
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-06-15T10:00:00.000Z',
  },
  {
    id: 'audit-002',
    audit_number: 'AUD-2026-002',
    title: 'Public Procurement Audit - Road Infrastructure Rehabilitation',
    description: 'Audit of GPPA compliance, contract variations, and milestone verification for national highway contracts.',
    audit_type: 'procurement',
    status: 'reporting',
    risk_rating: 'high',
    lead_auditor_id: 'user-senior',
    assigned_team: ['user-senior', 'user-auditor'],
    entity_name: 'National Roads Authority',
    entity_code: 'NRA',
    financial_year: '2025',
    planning_start_date: '2026-01-05',
    planning_end_date: '2026-01-30',
    fieldwork_start_date: '2026-02-01',
    fieldwork_end_date: '2026-05-20',
    reporting_deadline: '2026-07-10',
    actual_completion_date: null,
    budget_hours: 360,
    actual_hours: 342,
    created_by: 'user-admin',
    created_at: '2026-01-04T08:00:00.000Z',
    updated_at: '2026-06-12T14:00:00.000Z',
  },
  {
    id: 'audit-003',
    audit_number: 'AUD-2026-003',
    title: 'IFMIS General Controls & Cybersecurity Review',
    description: 'IS audit of the Integrated Financial Management Information System covering access management, segregation of duties, and backup resilience.',
    audit_type: 'it',
    status: 'planning',
    risk_rating: 'medium',
    lead_auditor_id: 'user-auditor',
    assigned_team: ['user-auditor', 'user-admin'],
    entity_name: 'Ministry of Finance and Economic Affairs',
    entity_code: 'MOFEA',
    financial_year: '2026',
    planning_start_date: '2026-06-01',
    planning_end_date: '2026-06-30',
    fieldwork_start_date: '2026-07-05',
    fieldwork_end_date: '2026-09-15',
    reporting_deadline: '2026-10-30',
    actual_completion_date: null,
    budget_hours: 300,
    actual_hours: 68,
    created_by: 'user-admin',
    created_at: '2026-05-25T10:00:00.000Z',
    updated_at: '2026-06-15T09:00:00.000Z',
  },
  {
    id: 'audit-004',
    audit_number: 'AUD-2025-019',
    title: 'Performance Audit of Agricultural Input Subsidy Program',
    description: 'Value-for-money assessment of fertilizer distribution timeliness, farmer targeting accuracy, and storage losses.',
    audit_type: 'performance',
    status: 'completed',
    risk_rating: 'medium',
    lead_auditor_id: 'user-manager',
    assigned_team: ['user-manager', 'user-senior'],
    entity_name: 'Ministry of Agriculture',
    entity_code: 'MOA',
    financial_year: '2024',
    planning_start_date: '2025-09-01',
    planning_end_date: '2025-10-01',
    fieldwork_start_date: '2025-10-10',
    fieldwork_end_date: '2026-03-15',
    reporting_deadline: '2026-05-15',
    actual_completion_date: '2026-05-12',
    budget_hours: 420,
    actual_hours: 410,
    created_by: 'user-admin',
    created_at: '2025-08-25T09:00:00.000Z',
    updated_at: '2026-05-12T17:00:00.000Z',
  },
]

const findings: FindingRecord[] = [
  {
    id: 'find-001',
    audit_id: 'audit-001',
    finding_number: 'F-2026-001',
    title: 'Unsupported Expenditure on Emergency Medical Supplies',
    criteria: 'Public Finance Act 2014, Section 29(1) & Financial Regulations 2016 Regulation 112 require complete payment vouchers, delivery notes, and Goods Received Notes (GRN) prior to disbursement.',
    condition: 'Testing of 45 payment vouchers totaling GMD 18,450,000 revealed 7 disbursements amounting to GMD 4,250,000 lacked signed Goods Received Notes and inspection certificates.',
    cause: 'Accounts Payable processed urgent supplier invoices upon verbal confirmation without enforcing mandatory three-way matching in IFMIS.',
    effect_risk: 'High risk of payment for undelivered or substandard pharmaceuticals, leading to irregular expenditure and potential financial loss of GMD 4,250,000.',
    recommendation: 'Enforce strict system-level three-way matching (PO, GRN, Invoice) before payment authorization and obtain retrospective verification from Central Medical Stores.',
    management_response: 'Management agrees and has instructed Internal Audit to verify physical stock receipts within 14 days.',
    responsible_officer_id: 'user-manager',
    implementation_deadline: '2026-07-31',
    risk_level: 'critical',
    finding_category: 'financial',
    status: 'open',
    evidence_references: ['doc-001', 'doc-002'],
    financial_exposure: 4250000,
    created_by: 'user-senior',
    approved_by: null,
    approved_at: null,
    created_at: '2026-04-12T10:00:00.000Z',
    updated_at: '2026-06-01T09:00:00.000Z',
  },
  {
    id: 'find-002',
    audit_id: 'audit-002',
    finding_number: 'F-2026-002',
    title: 'Contract Variations Exceeding Statutory Threshold Without GPPA Approval',
    criteria: 'Gambia Public Procurement Act 2022, Section 56 limits cumulative contract variations to 15% of the original contract price unless prior GPPA Board approval is obtained.',
    condition: 'Contract NRA/HWY/2025/04 originally awarded for GMD 24,000,000 received three consecutive variations totaling GMD 6,720,000 (28% increase) without documented GPPA approval.',
    cause: 'Incomplete pre-tender engineering designs and lack of automated variation tracking in the procurement register.',
    effect_risk: 'Circumvention of competitive bidding safeguards, unbudgeted fiscal commitments of GMD 6,720,000, and elevated value-for-money exposure.',
    recommendation: 'Require mandatory GPPA prior no-objection for any cumulative variation exceeding 10%, and conduct independent quantity surveyor verification.',
    management_response: 'NRA has instituted a Variation Control Committee and submitted retrospective justification to GPPA.',
    responsible_officer_id: 'user-senior',
    implementation_deadline: '2026-05-30',
    risk_level: 'high',
    finding_category: 'procurement',
    status: 'in_progress',
    evidence_references: ['doc-003'],
    financial_exposure: 6720000,
    created_by: 'user-senior',
    approved_by: 'user-admin',
    approved_at: '2026-05-22T15:00:00.000Z',
    created_at: '2026-05-10T11:30:00.000Z',
    updated_at: '2026-05-22T15:00:00.000Z',
  },
  {
    id: 'find-003',
    audit_id: 'audit-001',
    finding_number: 'F-2026-003',
    title: 'Duplicate Vendor Bank Details Across Separate Supplier Registrations',
    criteria: 'Financial Regulations 2016, Regulation 48 requires unique verified vendor master records and periodic duplicate detection reviews.',
    condition: 'Vendor master analytics identified two distinct supplier IDs (VND-1042 and VND-1889) sharing the same BBAN bank account and tax identification number, receiving split payments of GMD 980,000.',
    cause: 'Absence of automated duplicate bank-account validation during vendor onboarding.',
    effect_risk: 'Potential splitting of procurements below tender thresholds and heightened fraud exposure.',
    recommendation: 'Deactivate duplicate vendor profiles immediately, enforce unique TIN/bank account constraints, and audit all split transactions.',
    management_response: null,
    responsible_officer_id: 'user-auditor',
    implementation_deadline: '2026-08-15',
    risk_level: 'high',
    finding_category: 'fraud',
    status: 'open',
    evidence_references: ['doc-001'],
    financial_exposure: 980000,
    created_by: 'user-auditor',
    approved_by: null,
    approved_at: null,
    created_at: '2026-06-03T14:15:00.000Z',
    updated_at: '2026-06-03T14:15:00.000Z',
  },
  {
    id: 'find-004',
    audit_id: 'audit-004',
    finding_number: 'F-2025-014',
    title: 'Delayed Reconciliation of Regional Warehouse Fertilizer Stock Cards',
    criteria: 'Government Stores Regulations Section 18 mandates monthly physical stock counts reconciled to bin cards within 5 business days.',
    condition: 'Two regional depots recorded variances of 410 bags (valued at GMD 492,000) due to unposted dispatch notes.',
    cause: 'Manual paper bin cards were not digitized or reviewed monthly by headquarters.',
    effect_risk: 'Inaccurate inventory reporting and potential undetected stock shrinkage.',
    recommendation: 'Deploy digital inventory tracking across all regional depots with monthly sign-off.',
    management_response: 'Implemented digital stock sheet template across all 6 depots.',
    responsible_officer_id: 'user-manager',
    implementation_deadline: '2026-04-30',
    risk_level: 'medium',
    finding_category: 'control',
    status: 'implemented',
    evidence_references: [],
    financial_exposure: 492000,
    created_by: 'user-manager',
    approved_by: 'user-admin',
    approved_at: '2026-05-02T12:00:00.000Z',
    created_at: '2026-02-18T10:00:00.000Z',
    updated_at: '2026-05-05T11:00:00.000Z',
  },
]

const documents: DocumentRecord[] = [
  {
    id: 'doc-001',
    audit_id: 'audit-001',
    filename: 'moh_fy2025_payment_ledger.csv',
    original_filename: 'MOH_FY2025_Payment_Ledger.csv',
    file_size: 245760,
    mime_type: 'text/csv',
    document_type: 'csv',
    category: 'financial_statement',
    status: 'processed',
    ocr_status: 'not_required',
    page_count: 14,
    extracted_text: 'VoucherRef,Date,Vendor,Account,DebitGMD,Status\nPV-2025-0412,2025-04-12,Atlantic MedSupply Ltd,221401,1850000,Missing GRN\nPV-2025-0419,2025-04-18,Atlantic MedSupply Ltd,221401,2400000,Missing GRN\nPV-2025-0501,2025-05-03,Banjul Pharma Co,221401,490000,Duplicate Bank Match\nPV-2025-0502,2025-05-03,Banjul Logistics Co,221401,490000,Duplicate Bank Match',
    metadata: { rows: 1420, anomalies_detected: 4, currency: 'GMD' },
    uploaded_by: 'user-senior',
    created_at: '2026-03-01T10:15:00.000Z',
    updated_at: '2026-03-01T10:16:00.000Z',
  },
  {
    id: 'doc-002',
    audit_id: 'audit-001',
    filename: 'central_medical_stores_grn_pack.pdf',
    original_filename: 'Central_Medical_Stores_GRN_Pack.pdf',
    file_size: 1843200,
    mime_type: 'application/pdf',
    document_type: 'pdf',
    category: 'evidence',
    status: 'processed',
    ocr_status: 'completed',
    page_count: 28,
    extracted_text: 'CENTRAL MEDICAL STORES - GOODS RECEIVED VERIFICATION SUMMARY\nPeriod: Q1-Q2 2025\nNote: Seven emergency procurement batches totaling GMD 4,250,000 lack countersigned inspection certificates from the Pharmacy Quality Control Unit.',
    metadata: { ocr_engine: 'tesseract', confidence: 0.96 },
    uploaded_by: 'user-auditor',
    created_at: '2026-03-14T13:40:00.000Z',
    updated_at: '2026-03-14T13:42:00.000Z',
  },
  {
    id: 'doc-003',
    audit_id: 'audit-002',
    filename: 'nra_highway_variation_orders.pdf',
    original_filename: 'NRA_Highway_Variation_Orders_2025.pdf',
    file_size: 3120400,
    mime_type: 'application/pdf',
    document_type: 'pdf',
    category: 'contract',
    status: 'processed',
    ocr_status: 'completed',
    page_count: 42,
    extracted_text: 'NATIONAL ROADS AUTHORITY - CONTRACT NRA/HWY/2025/04\nOriginal Contract Sum: GMD 24,000,000\nVariation Order #1: GMD 2,100,000 (Culvert Redesign)\nVariation Order #2: GMD 2,420,000 (Sub-base Stabilization)\nVariation Order #3: GMD 2,200,000 (Drainage Extension)\nCumulative Variation: 28.0% above award.',
    metadata: { contract_ref: 'NRA/HWY/2025/04' },
    uploaded_by: 'user-senior',
    created_at: '2026-04-02T09:20:00.000Z',
    updated_at: '2026-04-02T09:25:00.000Z',
  },
]

const knowledgeDocs: KnowledgeDocRecord[] = [
  {
    id: 'know-001',
    title: 'Public Finance Act 2014',
    description: 'Principal statutory framework governing public financial management, treasury controls, and expenditure authorization.',
    document_type: 'legislation',
    jurisdiction: 'Republic of The Gambia',
    effective_date: '2014-07-01',
    expiry_date: null,
    version: '2014 (Consolidated)',
    source_url: 'https://mofea.gm/legislation/public-finance-act-2014',
    tags: ['public finance', 'expenditure', 'treasury', 'vouchers'],
    file_path: '/knowledge/public-finance-act-2014.txt',
    file_size: 84200,
    mime_type: 'text/plain',
    status: 'active',
    uploaded_by: 'user-admin',
    content_text: 'Section 29(1): No payment shall be made from the Consolidated Revenue Fund unless supported by properly certified vouchers, purchase orders, and delivery verification. Section 34: Accounting Officers are personally responsible for preventing irregular, fruitless, or wasteful expenditure.',
    created_at: '2026-01-05T10:00:00.000Z',
    updated_at: '2026-01-05T10:00:00.000Z',
  },
  {
    id: 'know-002',
    title: 'Gambia Public Procurement Act 2022 & Thresholds',
    description: 'Public procurement rules, competitive bidding thresholds, single-source justifications, and contract variation limits.',
    document_type: 'legislation',
    jurisdiction: 'Republic of The Gambia (GPPA)',
    effective_date: '2022-03-15',
    expiry_date: null,
    version: '2022',
    source_url: 'https://gppa.gm/acts/procurement-act-2022',
    tags: ['procurement', 'thresholds', 'variations', 'competitive bidding'],
    file_path: '/knowledge/gppa-act-2022.txt',
    file_size: 102400,
    mime_type: 'text/plain',
    status: 'active',
    uploaded_by: 'user-admin',
    content_text: 'Section 41: Open competitive tendering is the default method for goods and works above GMD 1,000,000. Splitting procurements to evade thresholds is strictly prohibited. Section 56: Cumulative contract variations shall not exceed 15% of the initial contract sum without prior written approval from the GPPA Board.',
    created_at: '2026-01-06T10:00:00.000Z',
    updated_at: '2026-01-06T10:00:00.000Z',
  },
  {
    id: 'know-003',
    title: 'ISSAI 100 & ISSAI 200 Financial Audit Principles',
    description: 'INTOSAI Fundamental Principles of Public-Sector Auditing and Financial Audit Standards for Criteria-Condition-Cause-Effect-Recommendation reporting.',
    document_type: 'standard',
    jurisdiction: 'INTOSAI / AFROSAI-E',
    effective_date: '2019-01-01',
    expiry_date: null,
    version: '2019',
    source_url: 'https://www.issai.org',
    tags: ['issai', 'audit standards', 'findings', 'materiality'],
    file_path: '/knowledge/issai-100-200.txt',
    file_size: 64500,
    mime_type: 'text/plain',
    status: 'active',
    uploaded_by: 'user-manager',
    content_text: 'ISSAI 100 requires auditors to obtain sufficient appropriate audit evidence to reduce audit risk to an acceptably low level. Every audit finding must document five core elements: Criteria, Condition, Cause, Effect/Risk, and Recommendation.',
    created_at: '2026-01-08T10:00:00.000Z',
    updated_at: '2026-01-08T10:00:00.000Z',
  },
  {
    id: 'know-004',
    title: 'CISA IS Audit & COSO Internal Control Guidance',
    description: 'IT general controls, segregation of duties, change management, and COSO 17 internal control principles for government ERP systems.',
    document_type: 'cisa_material',
    jurisdiction: 'ISACA / COSO',
    effective_date: '2024-01-01',
    expiry_date: null,
    version: '2024',
    source_url: null,
    tags: ['cisa', 'coso', 'itgc', 'ifmis', 'segregation of duties'],
    file_path: '/knowledge/cisa-coso-guidance.txt',
    file_size: 51200,
    mime_type: 'text/plain',
    status: 'active',
    uploaded_by: 'user-auditor',
    content_text: 'Segregation of duties in financial ERP systems requires strict separation between vendor master creation, purchase order approval, goods receipt confirmation, and payment release. Privileged superuser activity must undergo independent log review.',
    created_at: '2026-02-01T10:00:00.000Z',
    updated_at: '2026-02-01T10:00:00.000Z',
  },
]

const knowledgeChunks: KnowledgeChunkRecord[] = [
  {
    id: 'chunk-001',
    document_id: 'know-001',
    content: 'Section 29(1) of the Public Finance Act 2014 mandates that no payment shall be made from public funds unless supported by properly certified vouchers, authorized purchase orders, and verified Goods Received Notes (GRN).',
    page_number: 18,
    section_reference: 'Section 29(1)',
    metadata: { topic: 'expenditure_controls' },
  },
  {
    id: 'chunk-002',
    document_id: 'know-002',
    content: 'Under the Gambia Public Procurement Act 2022 Section 41, open tender is mandatory for goods and works exceeding GMD 1,000,000, and splitting contracts to remain below RFQ thresholds is a compliance violation.',
    page_number: 27,
    section_reference: 'Section 41',
    metadata: { topic: 'procurement_thresholds' },
  },
  {
    id: 'chunk-003',
    document_id: 'know-002',
    content: 'Section 56 stipulates that cumulative contract variations exceeding 15% of the original awarded contract value require prior written approval from the Gambia Public Procurement Authority (GPPA) Board.',
    page_number: 39,
    section_reference: 'Section 56',
    metadata: { topic: 'contract_variations' },
  },
  {
    id: 'chunk-004',
    document_id: 'know-003',
    content: 'ISSAI 100 & 200 mandate structured audit findings comprising five elements: Criteria (authoritative benchmark), Condition (factual observation), Cause (root cause), Effect/Risk (financial or operational impact), and Recommendation.',
    page_number: 12,
    section_reference: 'ISSAI 100.47',
    metadata: { topic: 'finding_structure' },
  },
  {
    id: 'chunk-005',
    document_id: 'know-004',
    content: 'COBIT / CISA IT General Controls require strict Segregation of Duties (SoD) between vendor master maintenance, purchase order creation, goods receipt posting, and payment authorization in IFMIS.',
    page_number: 9,
    section_reference: 'CISA Domain 5',
    metadata: { topic: 'it_controls' },
  },
]

const conversations: ConversationRecord[] = [
  {
    id: 'conv-001',
    audit_id: 'audit-001',
    agent_type: 'financial',
    user_id: 'user-admin',
    title: 'MOH Payment Ledger Anomaly Review',
    context: { entity: 'Ministry of Health' },
    status: 'active',
    created_at: '2026-06-10T09:00:00.000Z',
    updated_at: '2026-06-10T09:05:00.000Z',
  },
]

const messages: MessageRecord[] = [
  {
    id: 'msg-001',
    conversation_id: 'conv-001',
    role: 'user',
    content: 'Summarize the high-risk payment anomalies detected in the Ministry of Health FY 2025 ledger.',
    tool_calls: [],
    tool_results: [],
    metadata: {},
    token_usage: null,
    model_used: null,
    created_at: '2026-06-10T09:01:00.000Z',
  },
  {
    id: 'msg-002',
    conversation_id: 'conv-001',
    role: 'assistant',
    content:
      '**Financial Analysis Summary (AUD-2026-001)**\n\nTwo high-priority anomaly clusters were flagged in `MOH_FY2025_Payment_Ledger.csv`:\n1. **Missing GRN Three-Way Match**: 7 payments totaling **GMD 4,250,000** to Atlantic MedSupply Ltd lack countersigned Goods Received Notes (ref: Public Finance Act 2014 §29(1)).\n2. **Duplicate Vendor Bank Details & Potential Split Payments**: Two same-day payments of **GMD 490,000** each (GMD 980,000 total) to Banjul Pharma Co and Banjul Logistics Co share identical bank account metadata, sitting just under the GMD 1,000,000 open tender threshold.',
    tool_calls: [{ id: 'tc-1', name: 'analyze_ledger_anomalies', arguments: { audit_id: 'audit-001' } }],
    tool_results: [{ tool_call_id: 'tc-1', name: 'analyze_ledger_anomalies', content: 'Found 4 flagged transactions totaling GMD 5,230,000', is_error: false }],
    metadata: {},
    token_usage: { prompt_tokens: 420, completion_tokens: 185, total_tokens: 605 },
    model_used: 'gpt-4o',
    created_at: '2026-06-10T09:01:05.000Z',
  },
]

const tasks: TaskRecord[] = [
  {
    id: 'task-001',
    audit_id: 'audit-001',
    conversation_id: null,
    agent_type: 'financial',
    task_type: 'anomaly_detection',
    input_data: { document_id: 'doc-001' },
    output_data: {
      summary: 'Scanned 1,420 payment transactions in MOH FY 2025 ledger.',
      flagged_count: 4,
      total_flagged_amount_gmd: 5230000,
      categories: ['Missing GRN', 'Duplicate Bank Account', 'Threshold Splitting'],
    },
    status: 'completed',
    progress: 100,
    error_message: null,
    started_at: '2026-06-10T08:40:00.000Z',
    completed_at: '2026-06-10T08:41:12.000Z',
    created_at: '2026-06-10T08:40:00.000Z',
  },
  {
    id: 'task-002',
    audit_id: 'audit-002',
    conversation_id: null,
    agent_type: 'procurement',
    task_type: 'comprehensive_analysis',
    input_data: { contract_ref: 'NRA/HWY/2025/04' },
    output_data: {
      summary: 'Reviewed GPPA compliance for National Roads Authority highway contracts.',
      variations_checked: 3,
      non_compliant_items: 1,
      exposure_gmd: 6720000,
    },
    status: 'completed',
    progress: 100,
    error_message: null,
    started_at: '2026-06-11T10:10:00.000Z',
    completed_at: '2026-06-11T10:11:05.000Z',
    created_at: '2026-06-11T10:10:00.000Z',
  },
  {
    id: 'task-003',
    audit_id: 'audit-001',
    conversation_id: null,
    agent_type: 'report',
    task_type: 'report_generation',
    input_data: { standard: 'ISSAI-200' },
    output_data: null,
    status: 'running',
    progress: 65,
    error_message: null,
    started_at: '2026-06-15T09:15:00.000Z',
    completed_at: null,
    created_at: '2026-06-15T09:15:00.000Z',
  },
]

const llmProviders: LLMProviderRecord[] = [
  {
    id: 'llm-001',
    name: 'openai-primary',
    provider_type: 'openai',
    api_base_url: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o', purpose: 'primary', max_tokens: 128000 },
      { id: 'gpt-4o-mini', purpose: 'fast', max_tokens: 128000 },
      { id: 'gpt-4-turbo', purpose: 'reasoning', max_tokens: 128000 },
    ],
    is_primary: true,
    is_fallback: false,
    is_active: true,
    timeout_seconds: 60,
    max_retries: 3,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'llm-002',
    name: 'freellm-fallback',
    provider_type: 'freellm',
    api_base_url: 'https://free-llm-api.example.com/v1',
    models: [
      { id: 'llama-3.1-70b', purpose: 'fallback', max_tokens: 8192 },
      { id: 'mixtral-8x7b', purpose: 'fast', max_tokens: 4096 },
    ],
    is_primary: false,
    is_fallback: true,
    is_active: true,
    timeout_seconds: 120,
    max_retries: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'llm-003',
    name: 'ollama-local',
    provider_type: 'ollama',
    api_base_url: 'http://localhost:11434/v1',
    models: [
      { id: 'llama3.1:70b', purpose: 'fallback', max_tokens: 8192 },
      { id: 'codellama:34b', purpose: 'code', max_tokens: 4096 },
    ],
    is_primary: false,
    is_fallback: false,
    is_active: false,
    timeout_seconds: 180,
    max_retries: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
]

const financialTransactions: FinancialTxRecord[] = [
  {
    id: 'tx-001',
    audit_id: 'audit-001',
    document_id: 'doc-001',
    transaction_date: '2025-04-12',
    transaction_ref: 'PV-2025-0412',
    description: 'Emergency pharmaceutical supply batch A',
    account_code: '221401',
    account_name: 'Medical Supplies & Drugs',
    debit_amount: 1850000,
    credit_amount: 0,
    balance: 1850000,
    cost_center: 'MOH-CMS',
    project_code: 'HLTH-25',
    vendor_name: 'Atlantic MedSupply Ltd',
    invoice_number: 'INV-8812',
    payment_method: 'EFT',
    batch_reference: 'B-2025-04',
    is_anomaly: true,
    anomaly_reasons: ['Missing GRN & Inspection Certificate'],
    created_at: '2026-03-01T10:15:00.000Z',
  },
  {
    id: 'tx-002',
    audit_id: 'audit-001',
    document_id: 'doc-001',
    transaction_date: '2025-04-18',
    transaction_ref: 'PV-2025-0419',
    description: 'Emergency surgical consumables batch B',
    account_code: '221401',
    account_name: 'Medical Supplies & Drugs',
    debit_amount: 2400000,
    credit_amount: 0,
    balance: 4250000,
    cost_center: 'MOH-CMS',
    project_code: 'HLTH-25',
    vendor_name: 'Atlantic MedSupply Ltd',
    invoice_number: 'INV-8840',
    payment_method: 'EFT',
    batch_reference: 'B-2025-04',
    is_anomaly: true,
    anomaly_reasons: ['Missing GRN & Inspection Certificate'],
    created_at: '2026-03-01T10:15:00.000Z',
  },
  {
    id: 'tx-003',
    audit_id: 'audit-001',
    document_id: 'doc-001',
    transaction_date: '2025-05-03',
    transaction_ref: 'PV-2025-0501',
    description: 'Cold chain clinic equipment Lot 1',
    account_code: '221401',
    account_name: 'Medical Equipment',
    debit_amount: 490000,
    credit_amount: 0,
    balance: 4740000,
    cost_center: 'MOH-EPI',
    project_code: 'HLTH-25',
    vendor_name: 'Banjul Pharma Co',
    invoice_number: 'INV-3101',
    payment_method: 'EFT',
    batch_reference: 'B-2025-05',
    is_anomaly: true,
    anomaly_reasons: ['Duplicate Vendor Bank Account / Potential Split'],
    created_at: '2026-03-01T10:15:00.000Z',
  },
  {
    id: 'tx-004',
    audit_id: 'audit-001',
    document_id: 'doc-001',
    transaction_date: '2025-05-03',
    transaction_ref: 'PV-2025-0502',
    description: 'Cold chain clinic equipment Lot 2',
    account_code: '221401',
    account_name: 'Medical Equipment',
    debit_amount: 490000,
    credit_amount: 0,
    balance: 5230000,
    cost_center: 'MOH-EPI',
    project_code: 'HLTH-25',
    vendor_name: 'Banjul Logistics Co',
    invoice_number: 'INV-3102',
    payment_method: 'EFT',
    batch_reference: 'B-2025-05',
    is_anomaly: true,
    anomaly_reasons: ['Duplicate Vendor Bank Account / Potential Split'],
    created_at: '2026-03-01T10:15:00.000Z',
  },
  {
    id: 'tx-005',
    audit_id: 'audit-001',
    document_id: 'doc-001',
    transaction_date: '2025-05-14',
    transaction_ref: 'PV-2025-0530',
    description: 'Routine vaccine cold storage maintenance',
    account_code: '221203',
    account_name: 'Repairs & Maintenance',
    debit_amount: 165000,
    credit_amount: 0,
    balance: 5395000,
    cost_center: 'MOH-EPI',
    project_code: 'HLTH-25',
    vendor_name: 'West Coast Engineering',
    invoice_number: 'INV-0921',
    payment_method: 'EFT',
    batch_reference: 'B-2025-05',
    is_anomaly: false,
    anomaly_reasons: [],
    created_at: '2026-03-01T10:15:00.000Z',
  },
]

const procurementRecords: ProcurementRecord[] = [
  {
    id: 'proc-001',
    audit_id: 'audit-002',
    document_id: 'doc-003',
    record_type: 'variation',
    reference_number: 'NRA/HWY/2025/04',
    title: 'North Bank Feeder Road Rehabilitation (Variations 1-3)',
    description: 'Road resurfacing and drainage extension contract.',
    procurement_method: 'open_tender',
    estimated_value: 23500000,
    awarded_value: 24000000,
    currency: 'GMD',
    supplier_name: 'Sahel Civil Works Ltd',
    supplier_tax_id: 'TIN-0049281',
    tender_open_date: '2025-01-15',
    tender_close_date: '2025-02-20',
    award_date: '2025-03-10',
    contract_start_date: '2025-03-20',
    contract_end_date: '2025-12-20',
    variation_number: 3,
    variation_reason: 'Drainage extension & sub-base stabilization',
    variation_amount: 6720000,
    payment_status: 'partial',
    compliance_status: 'non_compliant',
    compliance_issues: ['Cumulative variation (28%) exceeds 15% statutory limit without GPPA Board approval'],
    created_at: '2026-04-02T09:20:00.000Z',
    updated_at: '2026-05-10T11:30:00.000Z',
  },
  {
    id: 'proc-002',
    audit_id: 'audit-001',
    document_id: 'doc-002',
    record_type: 'contract',
    reference_number: 'MOH/CMS/2025/11',
    title: 'Emergency Essential Medicines Supply',
    description: 'Direct emergency procurement of critical hospital stock.',
    procurement_method: 'emergency',
    estimated_value: 4250000,
    awarded_value: 4250000,
    currency: 'GMD',
    supplier_name: 'Atlantic MedSupply Ltd',
    supplier_tax_id: 'TIN-0081234',
    tender_open_date: null,
    tender_close_date: null,
    award_date: '2025-04-02',
    contract_start_date: '2025-04-05',
    contract_end_date: '2025-06-30',
    variation_number: 0,
    variation_reason: null,
    variation_amount: null,
    payment_status: 'paid',
    compliance_status: 'non_compliant',
    compliance_issues: ['Missing Goods Received Notes on 7 invoices'],
    created_at: '2026-03-14T13:40:00.000Z',
    updated_at: '2026-04-12T10:00:00.000Z',
  },
]

const riskAssessments: RiskAssessmentRecord[] = [
  {
    id: 'risk-001',
    audit_id: 'audit-001',
    risk_area: 'Pharmaceutical Procurement & Receiving',
    risk_description: 'Disbursements made without independent physical receipt confirmation and quality inspection.',
    inherent_likelihood: 5,
    inherent_impact: 5,
    inherent_risk_score: 25,
    control_effectiveness: 2,
    residual_likelihood: 4,
    residual_impact: 5,
    residual_risk_score: 20,
    risk_owner_id: 'user-manager',
    mitigation_strategy: 'Enforce IFMIS three-way match and independent Central Medical Stores inspection.',
    status: 'assessed',
    assessed_by: 'user-senior',
    assessed_at: '2026-02-25T11:00:00.000Z',
    created_at: '2026-02-25T11:00:00.000Z',
    updated_at: '2026-02-25T11:00:00.000Z',
  },
  {
    id: 'risk-002',
    audit_id: 'audit-002',
    risk_area: 'Contract Variation Governance',
    risk_description: 'Post-award scope changes exceeding GPPA statutory thresholds without oversight.',
    inherent_likelihood: 4,
    inherent_impact: 5,
    inherent_risk_score: 20,
    control_effectiveness: 2,
    residual_likelihood: 4,
    residual_impact: 4,
    residual_risk_score: 16,
    risk_owner_id: 'user-senior',
    mitigation_strategy: 'Institute Variation Control Committee and automated GPPA approval gates.',
    status: 'mitigated',
    assessed_by: 'user-senior',
    assessed_at: '2026-02-10T10:00:00.000Z',
    created_at: '2026-02-10T10:00:00.000Z',
    updated_at: '2026-05-15T10:00:00.000Z',
  },
]

const controlEvaluations: ControlEvaluationRecord[] = [
  {
    id: 'ctrl-001',
    audit_id: 'audit-001',
    control_area: 'Expenditure Three-Way Matching',
    control_objective: 'Ensure all vendor payments match approved PO, invoice, and signed GRN.',
    control_description: 'Accounts payable verification prior to EFT batch release.',
    control_type: 'preventive',
    control_frequency: 'daily',
    design_effectiveness: 'effective',
    operating_effectiveness: 'ineffective',
    testing_approach: 'Sample of 45 high-value medical supply vouchers.',
    sample_size: 45,
    exceptions_found: 7,
    exception_details: '7 emergency supply vouchers paid without signed GRN.',
    overall_rating: 'weak',
    evaluated_by: 'user-senior',
    evaluated_at: '2026-04-10T14:00:00.000Z',
    created_at: '2026-04-10T14:00:00.000Z',
    updated_at: '2026-04-10T14:00:00.000Z',
  },
  {
    id: 'ctrl-002',
    audit_id: 'audit-003',
    control_area: 'IFMIS Privileged Access & SoD',
    control_objective: 'Prevent incompatible duties between vendor setup and payment release.',
    control_description: 'Quarterly user access recertification and SoD matrix enforcement.',
    control_type: 'detective',
    control_frequency: 'quarterly',
    design_effectiveness: 'effective',
    operating_effectiveness: 'partially_effective',
    testing_approach: 'Full population role conflict analysis across 184 active IFMIS users.',
    sample_size: 184,
    exceptions_found: 3,
    exception_details: '3 regional finance officers retain temporary dual vendor/payment roles.',
    overall_rating: 'needs_improvement',
    evaluated_by: 'user-auditor',
    evaluated_at: '2026-06-12T16:00:00.000Z',
    created_at: '2026-06-12T16:00:00.000Z',
    updated_at: '2026-06-12T16:00:00.000Z',
  },
]

// -------------------- Helpers --------------------
function formatUser(u: UserRecord) {
  const role = roles.find((r) => r.id === u.role_id)
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role_id: u.role_id,
    role_name: role?.name ?? null,
    department: u.department,
    position: u.position,
    is_active: u.is_active,
    last_login: u.last_login,
    created_at: u.created_at,
    updated_at: u.updated_at,
    role_permissions: role?.permissions ?? {},
  }
}

function formatAudit(a: AuditRecord) {
  const lead = users.find((u) => u.id === a.lead_auditor_id)
  return {
    ...a,
    lead_auditor_name: lead?.full_name ?? null,
  }
}

function formatFinding(f: FindingRecord) {
  const officer = users.find((u) => u.id === f.responsible_officer_id)
  return {
    ...f,
    responsible_officer_name: officer?.full_name ?? null,
  }
}

function formatDocument(d: DocumentRecord) {
  const uploader = users.find((u) => u.id === d.uploaded_by)
  const { content_buffer: _buf, ...rest } = d
  return {
    ...rest,
    uploaded_by_name: uploader?.full_name ?? null,
  }
}

function formatKnowledgeDoc(k: KnowledgeDocRecord) {
  const uploader = users.find((u) => u.id === k.uploaded_by)
  const { content_buffer: _buf, content_text: _txt, ...rest } = k
  return {
    ...rest,
    uploaded_by_name: uploader?.full_name ?? null,
  }
}

function formatConversation(c: ConversationRecord) {
  const convMessages = messages.filter((m) => m.conversation_id === c.id)
  return {
    ...c,
    messages: convMessages,
  }
}

function paginate<T>(items: T[], pageRaw: unknown, pageSizeRaw: unknown) {
  const page = Math.max(1, Number(qStr(pageRaw)) || 1)
  const pageSize = Math.min(200, Math.max(1, Number(qStr(pageSizeRaw)) || 20))
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = (page - 1) * pageSize
  const sliced = items.slice(start, start + pageSize)
  return { sliced, total, page, page_size: pageSize, total_pages: totalPages }
}

function signTokens(userId: string) {
  const accessToken = jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' })
  const refreshToken = jwt.sign({ sub: userId, type: 'refresh' }, JWT_SECRET, { expiresIn: '7d' })
  return { accessToken, refreshToken }
}

function generateAgentReply(agentType: string, auditId: string, prompt: string): string {
  const audit = audits.find((a) => a.id === auditId)
  const auditFindings = findings.filter((f) => f.audit_id === auditId)
  const auditDocs = documents.filter((d) => d.audit_id === auditId)
  const lower = prompt.toLowerCase()

  const header = audit ? `**${agentType.toUpperCase()} Agent — ${audit.audit_number} (${audit.entity_name || audit.title})**` : `**${agentType.toUpperCase()} Agent**`

  if (lower.includes('finding') || lower.includes('issai') || lower.includes('draft')) {
    return `${header}\n\nBased on ${auditFindings.length} recorded finding(s) and ${auditDocs.length} evidence file(s), here is an ISSAI-aligned assessment:\n- **Criteria**: Public Finance Act 2014 & GPPA 2022 statutory controls.\n- **Condition**: ${auditFindings[0]?.condition || 'Active fieldwork evidence review is underway across target samples.'}\n- **Recommendation**: Enforce preventive system controls, complete three-way verification, and assign an implementation deadline within 30 days.`
  }

  if (lower.includes('procurement') || lower.includes('contract') || lower.includes('threshold')) {
    return `${header}\n\nUnder the **Gambia Public Procurement Act 2022**:\n- Open tender applies above **GMD 1,000,000** (§41).\n- Cumulative variations cannot exceed **15%** without GPPA Board approval (§56).\n- Currently flagged exposure for this engagement: **GMD ${auditFindings.reduce((acc, f) => acc + (f.financial_exposure || 0), 0).toLocaleString()}**.`
  }

  return `${header}\n\nI reviewed your query: *"${prompt.trim()}"*\n\n**Engagement Context**:\n- Status: \`${audit?.status || 'active'}\` | Risk Rating: \`${audit?.risk_rating || 'medium'}\`\n- Linked Documents: ${auditDocs.length} | Recorded Findings: ${auditFindings.length}\n- Suggested next action: Cross-reference sample transactions against supporting GRNs and statutory criteria in the Knowledge Base.`
}

// -------------------- Server Setup --------------------
async function startServer() {
  const app = express()

  app.use(cors({ origin: true, credentials: true }))
  app.use(express.json({ limit: '10mb' }))
  app.use(express.urlencoded({ extended: true }))

  // Health endpoints
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'healthy', service: 'audit-intelligence-api', timestamp: nowIso() })
  })
  app.get('/health/ready', (_req: Request, res: Response) => {
    res.json({ status: 'ready', store: 'in-memory', timestamp: nowIso() })
  })

  const api = express.Router()

  interface AuthedRequest extends Request {
    currentUser?: UserRecord
  }

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    const cookies = parseCookies(req.headers.cookie)
    const token = bearer || cookies.access_token

    if (!token) {
      res.status(401).json({ message: 'Authentication required' })
      return
    }
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string; type?: string }
      const user = users.find((u) => u.id === payload.sub && u.is_active)
      if (!user) {
        res.status(401).json({ message: 'User not found or inactive' })
        return
      }
      req.currentUser = user
      next()
    } catch {
      res.status(401).json({ message: 'Invalid or expired token' })
    }
  }

  // ---- Auth Routes ----
  api.post('/auth/login', (req: Request, res: Response) => {
    const emailInput = String(req.body?.username || req.body?.email || '').trim().toLowerCase()
    const passwordInput = String(req.body?.password || '')
    const user = users.find((u) => u.email.toLowerCase() === emailInput)

    if (!user || !user.is_active || !bcrypt.compareSync(passwordInput, user.password_hash)) {
      res.status(401).json({ message: 'Invalid email or password' })
      return
    }

    user.last_login = nowIso()
    user.updated_at = nowIso()
    const { accessToken, refreshToken } = signTokens(user.id)

    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })

    res.json({
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: 900,
      user: formatUser(user),
    })
  })

  api.post('/auth/refresh', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies.refresh_token || req.body?.refresh_token
    if (!token) {
      res.status(401).json({ message: 'Refresh token missing' })
      return
    }
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string }
      const user = users.find((u) => u.id === payload.sub && u.is_active)
      if (!user) {
        res.status(401).json({ message: 'User not found' })
        return
      }
      const { accessToken, refreshToken } = signTokens(user.id)
      res.cookie('refresh_token', refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      res.json({ access_token: accessToken, token_type: 'bearer', expires_in: 900 })
    } catch {
      res.status(401).json({ message: 'Invalid refresh token' })
    }
  })

  api.post('/auth/logout', (_req: Request, res: Response) => {
    res.clearCookie('refresh_token')
    res.json({ message: 'Logged out successfully' })
  })

  api.post('/auth/register', (req: Request, res: Response) => {
    const { email, password, full_name, department, position } = req.body || {}
    if (!email || !password || !full_name) {
      res.status(400).json({ message: 'Email, password, and full_name are required' })
      return
    }
    if (users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
      res.status(409).json({ message: 'Email already registered' })
      return
    }
    const newUser: UserRecord = {
      id: uuidv4(),
      email: String(email).trim(),
      password_hash: bcrypt.hashSync(String(password), 10),
      full_name: String(full_name).trim(),
      role_id: 'role-auditor',
      department: department || null,
      position: position || null,
      is_active: true,
      last_login: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    users.push(newUser)
    res.status(201).json(formatUser(newUser))
  })

  api.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(formatUser(req.currentUser!))
  })

  api.patch('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!
    const { full_name, department, position } = req.body || {}
    if (full_name !== undefined) user.full_name = String(full_name)
    if (department !== undefined) user.department = department || null
    if (position !== undefined) user.position = position || null
    user.updated_at = nowIso()
    res.json(formatUser(user))
  })

  api.post('/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.currentUser!
    const { current_password, new_password } = req.body || {}
    if (!current_password || !new_password) {
      res.status(400).json({ message: 'Current and new passwords are required' })
      return
    }
    if (!bcrypt.compareSync(String(current_password), user.password_hash)) {
      res.status(400).json({ message: 'Current password is incorrect' })
      return
    }
    if (String(new_password).length < 12) {
      res.status(400).json({ message: 'New password must be at least 12 characters' })
      return
    }
    user.password_hash = bcrypt.hashSync(String(new_password), 10)
    user.updated_at = nowIso()
    res.json({ message: 'Password updated successfully' })
  })

  // Protected routes below
  api.use(requireAuth)

  // ---- Users & Roles (note /users/roles MUST precede /users/:id) ----
  api.get('/users/roles', (_req: Request, res: Response) => {
    res.json(roles)
  })

  api.post('/users/roles', (req: Request, res: Response) => {
    const { name, description, permissions } = req.body || {}
    if (!name) {
      res.status(400).json({ message: 'Role name is required' })
      return
    }
    if (roles.some((r) => r.name.toLowerCase() === String(name).toLowerCase())) {
      res.status(409).json({ message: 'Role already exists' })
      return
    }
    const role: RoleRecord = {
      id: uuidv4(),
      name: String(name),
      description: description || null,
      permissions: permissions || {},
      created_at: nowIso(),
    }
    roles.push(role)
    res.status(201).json(role)
  })

  api.patch('/users/roles/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const role = roles.find((r) => r.id === id)
    if (!role) {
      res.status(404).json({ message: 'Role not found' })
      return
    }
    const { description, permissions } = req.body || {}
    if (description !== undefined) role.description = description
    if (permissions !== undefined) role.permissions = permissions
    res.json(role)
  })

  api.delete('/users/roles/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = roles.findIndex((r) => r.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Role not found' })
      return
    }
    roles.splice(idx, 1)
    res.status(204).send()
  })

  api.get('/users', (req: Request, res: Response) => {
    const search = qStr(req.query.search).toLowerCase()
    const filtered = users
      .filter((u) => !search || u.email.toLowerCase().includes(search) || u.full_name.toLowerCase().includes(search))
      .map(formatUser)
    const { sliced, total, page, page_size, total_pages } = paginate(filtered, req.query.page, req.query.page_size)
    res.json({ users: sliced, items: sliced, total, page, page_size, total_pages })
  })

  api.post('/users', (req: Request, res: Response) => {
    const { email, full_name, password, role_id, department, position, is_active } = req.body || {}
    if (!email || !full_name) {
      res.status(400).json({ message: 'Email and full name are required' })
      return
    }
    if (users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
      res.status(409).json({ message: 'User email already exists' })
      return
    }
    const newUser: UserRecord = {
      id: uuidv4(),
      email: String(email).trim(),
      password_hash: bcrypt.hashSync(String(password || 'TempPassword123!'), 10),
      full_name: String(full_name).trim(),
      role_id: role_id || 'role-auditor',
      department: department || null,
      position: position || null,
      is_active: is_active ?? true,
      last_login: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    users.push(newUser)
    res.status(201).json(formatUser(newUser))
  })

  api.patch('/users/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const user = users.find((u) => u.id === id)
    if (!user) {
      res.status(404).json({ message: 'User not found' })
      return
    }
    const { full_name, role_id, department, position, is_active } = req.body || {}
    if (full_name !== undefined) user.full_name = full_name
    if (role_id !== undefined) user.role_id = role_id || null
    if (department !== undefined) user.department = department || null
    if (position !== undefined) user.position = position || null
    if (is_active !== undefined) user.is_active = Boolean(is_active)
    user.updated_at = nowIso()
    res.json(formatUser(user))
  })

  api.delete('/users/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = users.findIndex((u) => u.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'User not found' })
      return
    }
    users.splice(idx, 1)
    res.status(204).send()
  })

  // ---- Audits ----
  api.get('/audits/stats', (_req: Request, res: Response) => {
    const byStatus: Record<string, number> = {}
    const byType: Record<string, number> = {}
    const byRisk: Record<string, number> = {}
    let overdue = 0
    const now = new Date()

    for (const a of audits) {
      byStatus[a.status] = (byStatus[a.status] || 0) + 1
      byType[a.audit_type] = (byType[a.audit_type] || 0) + 1
      if (a.risk_rating) byRisk[a.risk_rating] = (byRisk[a.risk_rating] || 0) + 1
      if (a.reporting_deadline && a.status !== 'completed' && new Date(a.reporting_deadline) < now) {
        overdue += 1
      }
    }

    res.json({
      total: audits.length,
      by_status: byStatus,
      by_type: byType,
      by_risk_rating: byRisk,
      overdue,
      completed_this_month: audits.filter((a) => a.status === 'completed').length,
    })
  })

  api.get('/audits', (req: Request, res: Response) => {
    const search = qStr(req.query.search).toLowerCase()
    const status = qStr(req.query.status)
    const auditType = qStr(req.query.audit_type)

    const filtered = audits
      .filter((a) => {
        if (status && a.status !== status) return false
        if (auditType && a.audit_type !== auditType) return false
        if (search) {
          const hay = `${a.audit_number} ${a.title} ${a.entity_name || ''}`.toLowerCase()
          if (!hay.includes(search)) return false
        }
        return true
      })
      .map(formatAudit)

    const { sliced, total, page, page_size, total_pages } = paginate(filtered, req.query.page, req.query.page_size)
    res.json({ audits: sliced, items: sliced, total, page, page_size, total_pages })
  })

  api.get('/audits/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const audit = audits.find((a) => a.id === id)
    if (!audit) {
      res.status(404).json({ message: 'Audit not found' })
      return
    }
    res.json(formatAudit(audit))
  })

  api.post('/audits', (req: AuthedRequest, res: Response) => {
    const body = req.body || {}
    if (!body.audit_number || !body.title) {
      res.status(400).json({ message: 'Audit number and title are required' })
      return
    }
    const audit: AuditRecord = {
      id: uuidv4(),
      audit_number: String(body.audit_number),
      title: String(body.title),
      description: body.description || null,
      audit_type: body.audit_type || 'financial',
      status: body.status || 'planning',
      risk_rating: body.risk_rating || 'medium',
      lead_auditor_id: body.lead_auditor_id || null,
      assigned_team: Array.isArray(body.assigned_team) ? body.assigned_team : [],
      entity_name: body.entity_name || null,
      entity_code: body.entity_code || null,
      financial_year: body.financial_year || null,
      planning_start_date: body.planning_start_date || null,
      planning_end_date: body.planning_end_date || null,
      fieldwork_start_date: body.fieldwork_start_date || null,
      fieldwork_end_date: body.fieldwork_end_date || null,
      reporting_deadline: body.reporting_deadline || null,
      actual_completion_date: null,
      budget_hours: body.budget_hours ? Number(body.budget_hours) : null,
      actual_hours: 0,
      created_by: req.currentUser?.id || null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    audits.unshift(audit)
    res.status(201).json(formatAudit(audit))
  })

  api.patch('/audits/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const audit = audits.find((a) => a.id === id)
    if (!audit) {
      res.status(404).json({ message: 'Audit not found' })
      return
    }
    const body = req.body || {}
    const fields: Array<keyof AuditRecord> = [
      'audit_number', 'title', 'description', 'audit_type', 'status', 'risk_rating',
      'lead_auditor_id', 'assigned_team', 'entity_name', 'entity_code', 'financial_year',
      'planning_start_date', 'planning_end_date', 'fieldwork_start_date', 'fieldwork_end_date',
      'reporting_deadline', 'budget_hours', 'actual_hours',
    ]
    const auditRecord = audit as unknown as Record<string, unknown>
    for (const field of fields) {
      if (body[field] !== undefined) {
        auditRecord[field] = body[field] === '' ? null : body[field]
      }
    }
    audit.updated_at = nowIso()
    res.json(formatAudit(audit))
  })

  api.delete('/audits/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = audits.findIndex((a) => a.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Audit not found' })
      return
    }
    audits.splice(idx, 1)
    res.status(204).send()
  })

  api.post('/audits/:auditId/findings', (req: AuthedRequest, res: Response) => {
    const auditId = pStr(req.params.auditId)
    if (!audits.some((a) => a.id === auditId)) {
      res.status(404).json({ message: 'Audit not found' })
      return
    }
    const body = req.body || {}
    const finding: FindingRecord = {
      id: uuidv4(),
      audit_id: auditId,
      finding_number: body.finding_number || `F-${new Date().getFullYear()}-${String(findings.length + 1).padStart(3, '0')}`,
      title: body.title,
      criteria: body.criteria,
      condition: body.condition,
      cause: body.cause,
      effect_risk: body.effect_risk,
      recommendation: body.recommendation,
      management_response: body.management_response || null,
      responsible_officer_id: body.responsible_officer_id || null,
      implementation_deadline: body.implementation_deadline || null,
      risk_level: body.risk_level || 'medium',
      finding_category: body.finding_category || 'other',
      status: body.status || 'open',
      evidence_references: Array.isArray(body.evidence_references) ? body.evidence_references : [],
      financial_exposure: body.financial_exposure !== undefined && body.financial_exposure !== null ? Number(body.financial_exposure) : null,
      created_by: req.currentUser?.id || null,
      approved_by: null,
      approved_at: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    findings.unshift(finding)
    res.status(201).json(formatFinding(finding))
  })

  // ---- Findings ----
  api.get('/findings', (req: Request, res: Response) => {
    const search = qStr(req.query.search).toLowerCase()
    const status = qStr(req.query.status)
    const riskLevel = qStr(req.query.risk_level)
    const category = qStr(req.query.finding_category)
    const auditId = qStr(req.query.audit_id)

    const filtered = findings
      .filter((f) => {
        if (status && f.status !== status) return false
        if (riskLevel && f.risk_level !== riskLevel) return false
        if (category && f.finding_category !== category) return false
        if (auditId && f.audit_id !== auditId) return false
        if (search) {
          const hay = `${f.finding_number} ${f.title} ${f.condition} ${f.criteria}`.toLowerCase()
          if (!hay.includes(search)) return false
        }
        return true
      })
      .map(formatFinding)

    const { sliced, total, page, page_size, total_pages } = paginate(filtered, req.query.page, req.query.page_size)
    res.json({ findings: sliced, items: sliced, total, page, page_size, total_pages })
  })

  api.get('/findings/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const finding = findings.find((f) => f.id === id)
    if (!finding) {
      res.status(404).json({ message: 'Finding not found' })
      return
    }
    res.json(formatFinding(finding))
  })

  api.patch('/findings/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const finding = findings.find((f) => f.id === id)
    if (!finding) {
      res.status(404).json({ message: 'Finding not found' })
      return
    }
    const body = req.body || {}
    const fields: Array<keyof FindingRecord> = [
      'finding_number', 'title', 'criteria', 'condition', 'cause', 'effect_risk',
      'recommendation', 'management_response', 'responsible_officer_id',
      'implementation_deadline', 'risk_level', 'finding_category', 'status',
      'evidence_references', 'financial_exposure',
    ]
    const findingRecord = finding as unknown as Record<string, unknown>
    for (const field of fields) {
      if (body[field] !== undefined) {
        findingRecord[field] = body[field] === '' ? null : body[field]
      }
    }
    finding.updated_at = nowIso()
    res.json(formatFinding(finding))
  })

  api.post('/findings/:id/approve', (req: AuthedRequest, res: Response) => {
    const id = pStr(req.params.id)
    const finding = findings.find((f) => f.id === id)
    if (!finding) {
      res.status(404).json({ message: 'Finding not found' })
      return
    }
    finding.approved_by = req.currentUser?.id || null
    finding.approved_at = nowIso()
    finding.updated_at = nowIso()
    res.json(formatFinding(finding))
  })

  api.delete('/findings/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = findings.findIndex((f) => f.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Finding not found' })
      return
    }
    findings.splice(idx, 1)
    res.status(204).send()
  })

  // ---- Documents ----
  api.get('/documents', (req: Request, res: Response) => {
    const search = qStr(req.query.search).toLowerCase()
    const status = qStr(req.query.status)
    const category = qStr(req.query.category)
    const docType = qStr(req.query.document_type)
    const auditId = qStr(req.query.audit_id)

    const filtered = documents
      .filter((d) => {
        if (status && d.status !== status) return false
        if (category && d.category !== category) return false
        if (docType && d.document_type !== docType) return false
        if (auditId && d.audit_id !== auditId) return false
        if (search && !d.original_filename.toLowerCase().includes(search)) return false
        return true
      })
      .map(formatDocument)

    const { sliced, total, page, page_size, total_pages } = paginate(filtered, req.query.page, req.query.page_size)
    res.json({ documents: sliced, items: sliced, total, page, page_size, total_pages })
  })

  api.post('/documents/upload', upload.single('file'), (req: AuthedRequest, res: Response) => {
    const file = req.file
    if (!file) {
      res.status(400).json({ message: 'No file provided' })
      return
    }
    const ext = path.extname(file.originalname).toLowerCase()
    const docType = ext === '.pdf' ? 'pdf'
      : ext === '.docx' || ext === '.doc' ? 'word'
      : ext === '.xlsx' || ext === '.xls' ? 'excel'
      : ext === '.csv' ? 'csv'
      : ['.png', '.jpg', '.jpeg', '.tiff', '.bmp'].includes(ext) ? 'image'
      : 'other'

    const isTextReadable = ext === '.csv' || ext === '.txt' || file.mimetype.startsWith('text/')
    const extractedText = isTextReadable
      ? file.buffer.toString('utf8').slice(0, 8000)
      : `Extracted preview for ${file.originalname} (${file.size} bytes, ${file.mimetype}). Processed in-memory.`

    const doc: DocumentRecord = {
      id: uuidv4(),
      audit_id: req.body?.audit_id || null,
      filename: `${Date.now()}_${file.originalname}`,
      original_filename: file.originalname,
      file_size: file.size,
      mime_type: file.mimetype || 'application/octet-stream',
      document_type: docType,
      category: req.body?.category || 'evidence',
      status: 'processed',
      ocr_status: docType === 'image' || docType === 'pdf' ? 'completed' : 'not_required',
      page_count: 1,
      extracted_text: extractedText,
      metadata: { uploaded_via: 'web_ui' },
      uploaded_by: req.currentUser?.id || null,
      content_buffer: file.buffer,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    documents.unshift(doc)
    res.status(201).json(formatDocument(doc))
  })

  api.get('/documents/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = documents.find((d) => d.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Document not found' })
      return
    }
    res.json(formatDocument(doc))
  })

  api.get('/documents/:id/content', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = documents.find((d) => d.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Document not found' })
      return
    }
    res.json({ id: doc.id, extracted_text: doc.extracted_text || '' })
  })

  api.get('/documents/:id/download', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = documents.find((d) => d.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Document not found' })
      return
    }
    res.setHeader('Content-Disposition', `attachment; filename="${doc.original_filename}"`)
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream')
    if (doc.content_buffer) {
      res.send(doc.content_buffer)
      return
    }
    res.send(Buffer.from(doc.extracted_text || `Audit document: ${doc.original_filename}`, 'utf8'))
  })

  api.post('/documents/:id/reprocess', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = documents.find((d) => d.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Document not found' })
      return
    }
    doc.status = 'processed'
    doc.ocr_status = 'completed'
    doc.updated_at = nowIso()
    res.json(formatDocument(doc))
  })

  api.delete('/documents/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = documents.findIndex((d) => d.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Document not found' })
      return
    }
    documents.splice(idx, 1)
    res.status(204).send()
  })

  // ---- Knowledge Base ----
  api.get('/knowledge', (req: Request, res: Response) => {
    const search = qStr(req.query.search).toLowerCase()
    const docType = qStr(req.query.document_type)
    const status = qStr(req.query.status)
    const jurisdiction = qStr(req.query.jurisdiction).toLowerCase()
    const tag = qStr(req.query.tag).toLowerCase()

    const filtered = knowledgeDocs
      .filter((k) => {
        if (docType && k.document_type !== docType) return false
        if (status && k.status !== status) return false
        if (jurisdiction && !(k.jurisdiction || '').toLowerCase().includes(jurisdiction)) return false
        if (tag && !k.tags.some((t) => t.toLowerCase().includes(tag))) return false
        if (search) {
          const hay = `${k.title} ${k.description || ''} ${k.tags.join(' ')}`.toLowerCase()
          if (!hay.includes(search)) return false
        }
        return true
      })
      .map(formatKnowledgeDoc)

    const { sliced, total, page, page_size, total_pages } = paginate(filtered, req.query.page, req.query.page_size)
    res.json({ documents: sliced, items: sliced, total, page, page_size, total_pages })
  })

  api.post('/knowledge/upload', upload.single('file'), (req: AuthedRequest, res: Response) => {
    const file = req.file
    const body = req.body || {}
    if (!body.title) {
      res.status(400).json({ message: 'Title is required' })
      return
    }
    const id = uuidv4()
    const text = file ? file.buffer.toString('utf8').slice(0, 12000) : String(body.description || body.title)
    const doc: KnowledgeDocRecord = {
      id,
      title: String(body.title),
      description: body.description || null,
      document_type: body.document_type || 'regulation',
      jurisdiction: body.jurisdiction || null,
      effective_date: body.effective_date || null,
      expiry_date: body.expiry_date || null,
      version: body.version || null,
      source_url: body.source_url || null,
      tags: String(body.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
      file_path: file ? `/knowledge/${file.originalname}` : null,
      file_size: file ? file.size : null,
      mime_type: file ? file.mimetype : 'text/plain',
      status: 'active',
      uploaded_by: req.currentUser?.id || null,
      content_text: text,
      content_buffer: file?.buffer,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    knowledgeDocs.unshift(doc)
    knowledgeChunks.unshift({
      id: uuidv4(),
      document_id: id,
      content: `${doc.title}: ${text.slice(0, 600)}`,
      page_number: 1,
      section_reference: 'Section 1',
      metadata: { tags: doc.tags },
    })
    res.status(201).json(formatKnowledgeDoc(doc))
  })

  api.post('/knowledge/search', (req: Request, res: Response) => {
    const query = String(req.body?.query || '').trim().toLowerCase()
    const limit = Number(req.body?.limit || 20)
    if (!query) {
      res.json({ results: [] })
      return
    }
    const terms = query.split(/\s+/).filter((t) => t.length > 2)

    const scored = knowledgeChunks
      .map((chunk) => {
        const doc = knowledgeDocs.find((d) => d.id === chunk.document_id)
        if (!doc) return null
        const haystack = `${doc.title} ${doc.tags.join(' ')} ${chunk.content}`.toLowerCase()
        let hits = 0
        for (const term of terms) {
          if (haystack.includes(term)) hits += 1
        }
        if (haystack.includes(query)) hits += 2
        const score = terms.length > 0 ? Math.min(0.98, 0.45 + (hits / (terms.length + 1)) * 0.55) : 0.5
        return {
          hits,
          result: {
            chunk_id: chunk.id,
            document_id: doc.id,
            document_title: doc.title,
            document_type: doc.document_type,
            content: chunk.content,
            page_number: chunk.page_number,
            section_reference: chunk.section_reference,
            similarity_score: Number(score.toFixed(2)),
            metadata: chunk.metadata,
          },
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null && x.hits > 0)
      .sort((a, b) => b.result.similarity_score - a.result.similarity_score)
      .slice(0, limit)
      .map((x) => x.result)

    res.json({ results: scored })
  })

  api.get('/knowledge/:id/download', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = knowledgeDocs.find((k) => k.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Knowledge document not found' })
      return
    }
    res.setHeader('Content-Disposition', `attachment; filename="${doc.title.replace(/[^a-z0-9_-]/gi, '_')}.txt"`)
    res.setHeader('Content-Type', doc.mime_type || 'text/plain')
    res.send(doc.content_buffer || Buffer.from(`${doc.title}\n\n${doc.description || ''}\n\n${doc.content_text}`, 'utf8'))
  })

  api.post('/knowledge/:id/reprocess', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const doc = knowledgeDocs.find((k) => k.id === id)
    if (!doc) {
      res.status(404).json({ message: 'Knowledge document not found' })
      return
    }
    doc.updated_at = nowIso()
    res.json(formatKnowledgeDoc(doc))
  })

  api.delete('/knowledge/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = knowledgeDocs.findIndex((k) => k.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Knowledge document not found' })
      return
    }
    knowledgeDocs.splice(idx, 1)
    res.status(204).send()
  })

  // ---- Agents ----
  api.get('/agents/conversations', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    const list = conversations
      .filter((c) => !auditId || c.audit_id === auditId)
      .map(formatConversation)
    res.json(list)
  })

  api.post('/agents/conversations', (req: AuthedRequest, res: Response) => {
    const { audit_id, agent_type, title } = req.body || {}
    if (!audit_id || !agent_type) {
      res.status(400).json({ message: 'audit_id and agent_type are required' })
      return
    }
    const conv: ConversationRecord = {
      id: uuidv4(),
      audit_id: String(audit_id),
      agent_type: String(agent_type),
      user_id: req.currentUser?.id || null,
      title: title || `${String(agent_type)} Conversation`,
      context: {},
      status: 'active',
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    conversations.unshift(conv)
    res.status(201).json(formatConversation(conv))
  })

  api.get('/agents/conversations/:id/messages', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    res.json(messages.filter((m) => m.conversation_id === id))
  })

  api.post('/agents/conversations/:id/messages', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const conv = conversations.find((c) => c.id === id)
    if (!conv) {
      res.status(404).json({ message: 'Conversation not found' })
      return
    }
    const content = String(req.body?.content || '').trim()
    if (!content) {
      res.status(400).json({ message: 'Message content is required' })
      return
    }

    const userMsg: MessageRecord = {
      id: uuidv4(),
      conversation_id: id,
      role: 'user',
      content,
      tool_calls: [],
      tool_results: [],
      metadata: {},
      token_usage: null,
      model_used: null,
      created_at: nowIso(),
    }
    messages.push(userMsg)

    const assistantReply = generateAgentReply(conv.agent_type, conv.audit_id, content)
    const assistantMsg: MessageRecord = {
      id: uuidv4(),
      conversation_id: id,
      role: 'assistant',
      content: assistantReply,
      tool_calls: [{ id: uuidv4(), name: `query_${conv.agent_type}_context`, arguments: { audit_id: conv.audit_id } }],
      tool_results: [],
      metadata: {},
      token_usage: { prompt_tokens: 280, completion_tokens: 140, total_tokens: 420 },
      model_used: 'gpt-4o',
      created_at: nowIso(),
    }
    messages.push(assistantMsg)
    conv.updated_at = nowIso()

    res.status(201).json(assistantMsg)
  })

  api.get('/agents/tasks', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    res.json(tasks.filter((t) => !auditId || t.audit_id === auditId))
  })

  api.post('/agents/tasks', (req: Request, res: Response) => {
    const { audit_id, agent_type, task_type, input_data } = req.body || {}
    if (!audit_id || !agent_type || !task_type) {
      res.status(400).json({ message: 'audit_id, agent_type, and task_type are required' })
      return
    }
    const audit = audits.find((a) => a.id === audit_id)
    const auditFindings = findings.filter((f) => f.audit_id === audit_id)
    const now = nowIso()
    const task: TaskRecord = {
      id: uuidv4(),
      audit_id: String(audit_id),
      conversation_id: null,
      agent_type: String(agent_type),
      task_type: String(task_type),
      input_data: input_data || {},
      output_data: {
        audit_number: audit?.audit_number || audit_id,
        agent: agent_type,
        task_type,
        findings_analyzed: auditFindings.length,
        total_exposure_gmd: auditFindings.reduce((acc, f) => acc + (f.financial_exposure || 0), 0),
        recommendations: [
          'Verify three-way matching controls against sampled payment vouchers',
          'Cross-check GPPA statutory approval logs for variations above 15%',
        ],
      },
      status: 'completed',
      progress: 100,
      error_message: null,
      started_at: now,
      completed_at: now,
      created_at: now,
    }
    tasks.unshift(task)
    res.status(201).json(task)
  })

  api.get('/agents/tasks/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const task = tasks.find((t) => t.id === id)
    if (!task) {
      res.status(404).json({ message: 'Task not found' })
      return
    }
    res.json(task)
  })

  api.post('/agents/tasks/:id/cancel', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const task = tasks.find((t) => t.id === id)
    if (!task) {
      res.status(404).json({ message: 'Task not found' })
      return
    }
    task.status = 'cancelled'
    task.completed_at = nowIso()
    res.json(task)
  })

  // ---- LLM Providers ----
  api.get('/llm/providers', (_req: Request, res: Response) => {
    res.json(llmProviders.map(({ api_key: _k, ...rest }) => rest))
  })

  api.post('/llm/providers', (req: Request, res: Response) => {
    const body = req.body || {}
    if (!body.name || !body.provider_type) {
      res.status(400).json({ message: 'name and provider_type are required' })
      return
    }
    if (body.is_primary) {
      llmProviders.forEach((p) => { p.is_primary = false })
    }
    const provider: LLMProviderRecord = {
      id: uuidv4(),
      name: String(body.name),
      provider_type: String(body.provider_type),
      api_base_url: body.api_base_url || null,
      api_key: body.api_key || undefined,
      models: Array.isArray(body.models) ? body.models : [],
      is_primary: Boolean(body.is_primary),
      is_fallback: Boolean(body.is_fallback),
      is_active: body.is_active ?? true,
      timeout_seconds: Number(body.timeout_seconds || 60),
      max_retries: Number(body.max_retries || 3),
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    llmProviders.push(provider)
    const { api_key: _k, ...safe } = provider
    res.status(201).json(safe)
  })

  api.patch('/llm/providers/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const provider = llmProviders.find((p) => p.id === id)
    if (!provider) {
      res.status(404).json({ message: 'Provider not found' })
      return
    }
    const body = req.body || {}
    if (body.is_primary) {
      llmProviders.forEach((p) => { p.is_primary = false })
    }
    if (body.name !== undefined) provider.name = body.name
    if (body.provider_type !== undefined) provider.provider_type = body.provider_type
    if (body.api_base_url !== undefined) provider.api_base_url = body.api_base_url || null
    if (body.api_key) provider.api_key = body.api_key
    if (body.models !== undefined) provider.models = body.models
    if (body.is_primary !== undefined) provider.is_primary = Boolean(body.is_primary)
    if (body.is_fallback !== undefined) provider.is_fallback = Boolean(body.is_fallback)
    if (body.is_active !== undefined) provider.is_active = Boolean(body.is_active)
    if (body.timeout_seconds !== undefined) provider.timeout_seconds = Number(body.timeout_seconds)
    if (body.max_retries !== undefined) provider.max_retries = Number(body.max_retries)
    provider.updated_at = nowIso()

    const { api_key: _k, ...safe } = provider
    res.json(safe)
  })

  api.delete('/llm/providers/:id', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const idx = llmProviders.findIndex((p) => p.id === id)
    if (idx === -1) {
      res.status(404).json({ message: 'Provider not found' })
      return
    }
    llmProviders.splice(idx, 1)
    res.status(204).send()
  })

  api.post('/llm/providers/:id/test', (req: Request, res: Response) => {
    const id = pStr(req.params.id)
    const provider = llmProviders.find((p) => p.id === id)
    if (!provider) {
      res.status(404).json({ message: 'Provider not found' })
      return
    }
    res.json({
      id: provider.id,
      name: provider.name,
      status: provider.is_active ? 'healthy' : 'inactive',
      latency_ms: 42,
    })
  })

  // ---- Dashboard ----
  api.get('/dashboard/metrics', (_req: Request, res: Response) => {
    const byStatus: Record<string, number> = {
      planning: 0,
      fieldwork: 0,
      reporting: 0,
      completed: 0,
      archived: 0,
    }
    for (const a of audits) {
      byStatus[a.status] = (byStatus[a.status] || 0) + 1
    }

    const now = new Date()
    const totalExposure = findings.reduce((sum, f) => sum + (f.financial_exposure || 0), 0)
    const outstandingFindings = findings.filter((f) => f.status === 'open' || f.status === 'in_progress').length
    const highRiskFindings = findings.filter((f) => f.risk_level === 'critical' || f.risk_level === 'high').length
    const implemented = findings.filter((f) => f.status === 'implemented').length
    const overdueRecs = findings.filter(
      (f) => f.status !== 'implemented' && f.implementation_deadline && new Date(f.implementation_deadline) < now
    ).length

    res.json({
      total_audits: audits.length,
      completed_audits: audits.filter((a) => a.status === 'completed').length,
      ongoing_audits: audits.filter((a) => ['planning', 'fieldwork', 'reporting'].includes(a.status)).length,
      outstanding_findings: outstandingFindings,
      high_risk_findings: highRiskFindings,
      recommendations_implemented: implemented,
      recommendations_overdue: overdueRecs,
      financial_exposure_identified: totalExposure,
      by_status: byStatus,
    })
  })

  api.get('/dashboard/ai-activities', (req: Request, res: Response) => {
    const limit = Number(qStr(req.query.limit) || 10)
    const items = tasks.slice(0, limit).map((t) => {
      const audit = audits.find((a) => a.id === t.audit_id)
      return {
        id: t.id,
        agent_type: t.agent_type,
        task_type: t.task_type,
        audit_id: t.audit_id,
        audit_title: audit?.title || t.audit_id,
        status: t.status,
        created_at: t.created_at,
        completed_at: t.completed_at,
      }
    })
    res.json(items)
  })

  // ---- Financial, Procurement, Risk, Controls ----
  api.get('/financial/transactions', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    res.json(financialTransactions.filter((t) => !auditId || t.audit_id === auditId))
  })

  api.get('/procurement/records', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    res.json(procurementRecords.filter((p) => !auditId || p.audit_id === auditId))
  })

  api.get('/risk/assessments', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    res.json(riskAssessments.filter((r) => !auditId || r.audit_id === auditId))
  })

  api.get('/control/evaluations', (req: Request, res: Response) => {
    const auditId = qStr(req.query.audit_id)
    res.json(controlEvaluations.filter((c) => !auditId || c.audit_id === auditId))
  })

  app.use('/api/v1', api)

  // ---- Vite Dev Middleware / Production Static Fallback ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(process.cwd(), 'dist')
    app.use(express.static(distDir))
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        next()
        return
      }
      const indexFile = path.join(distDir, 'index.html')
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile)
        return
      }
      next()
    })
  }

  app.listen(PORT, HOST, () => {
    console.log(`Audit Intelligence server listening on http://${HOST}:${PORT}`)
  })
}

startServer().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
