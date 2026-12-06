import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  FileText,
  AlertTriangle,
  DollarSign,
  ShoppingCart,
  ShieldAlert,
  CheckSquare,
  FolderOpen,
} from 'lucide-react'
import { api } from '@/stores/authStore'
import type {
  Audit,
  Finding,
  Document,
  FinancialTransaction,
  ProcurementRecord,
  RiskAssessment,
  ControlEvaluation,
} from '@/types'
import {
  AuditStatusBadge,
  AuditTypeBadge,
  RiskRatingBadge,
  FindingStatusBadge,
  RiskLevelBadge,
  DocumentStatusBadge,
} from '@/components/Badges'
import { Button } from '@/components/Button'
import { TabPanel } from '@/components/TabPanel'
import { DataTable } from '@/components/DataTable'

type DetailTab = 'overview' | 'findings' | 'documents' | 'financial' | 'procurement' | 'risk' | 'controls'

export function AuditDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<DetailTab>('overview')

  const { data: audit, isLoading } = useQuery({
    queryKey: ['audit-detail', id],
    queryFn: async () => {
      const res = await api.get(`/audits/${id}`)
      return res.data as Audit
    },
    enabled: !!id,
  })

  const { data: findingsData } = useQuery({
    queryKey: ['audit-findings', id],
    queryFn: async () => {
      const res = await api.get('/findings', { params: { audit_id: id, page_size: 100 } })
      return res.data.findings as Finding[]
    },
    enabled: !!id,
  })

  const { data: documentsData } = useQuery({
    queryKey: ['audit-documents', id],
    queryFn: async () => {
      const res = await api.get('/documents', { params: { audit_id: id, page_size: 100 } })
      return res.data.documents as Document[]
    },
    enabled: !!id,
  })

  const { data: financialData } = useQuery({
    queryKey: ['audit-financial', id],
    queryFn: async () => {
      const res = await api.get('/financial/transactions', { params: { audit_id: id } })
      return res.data as FinancialTransaction[]
    },
    enabled: !!id,
  })

  const { data: procurementData } = useQuery({
    queryKey: ['audit-procurement', id],
    queryFn: async () => {
      const res = await api.get('/procurement/records', { params: { audit_id: id } })
      return res.data as ProcurementRecord[]
    },
    enabled: !!id,
  })

  const { data: riskData } = useQuery({
    queryKey: ['audit-risk', id],
    queryFn: async () => {
      const res = await api.get('/risk/assessments', { params: { audit_id: id } })
      return res.data as RiskAssessment[]
    },
    enabled: !!id,
  })

  const { data: controlData } = useQuery({
    queryKey: ['audit-controls', id],
    queryFn: async () => {
      const res = await api.get('/control/evaluations', { params: { audit_id: id } })
      return res.data as ControlEvaluation[]
    },
    enabled: !!id,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-10 w-64" />
        <div className="card"><div className="card-body h-48"><div className="skeleton h-full" /></div></div>
      </div>
    )
  }

  if (!audit) {
    return (
      <div className="card">
        <div className="card-body text-center py-12">
          <FolderOpen className="w-12 h-12 text-navy-300 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-navy-900">Audit Not Found</h2>
          <p className="text-navy-600 mt-1 mb-4">The requested audit engagement could not be found.</p>
          <Button variant="secondary" onClick={() => navigate('/audits')} icon={<ArrowLeft className="w-4 h-4" />}>
            Back to Audits
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/audits')} icon={<ArrowLeft className="w-4 h-4" />} />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-semibold text-gold-600">{audit.audit_number}</span>
              <AuditStatusBadge status={audit.status} />
              <AuditTypeBadge type={audit.audit_type} />
              <RiskRatingBadge rating={audit.risk_rating} />
            </div>
            <h1 className="text-2xl font-bold text-navy-900 mt-1">{audit.title}</h1>
            <p className="text-navy-600 text-sm mt-1">
              {audit.entity_name || 'Government Entity'} {audit.financial_year ? `• FY ${audit.financial_year}` : ''}
            </p>
          </div>
        </div>
      </div>

      <TabPanel
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'overview', label: 'Overview', icon: FolderOpen },
          { id: 'findings', label: `Findings (${findingsData?.length || 0})`, icon: AlertTriangle },
          { id: 'documents', label: `Documents (${documentsData?.length || 0})`, icon: FileText },
          { id: 'financial', label: `Financial (${financialData?.length || 0})`, icon: DollarSign },
          { id: 'procurement', label: `Procurement (${procurementData?.length || 0})`, icon: ShoppingCart },
          { id: 'risk', label: `Risks (${riskData?.length || 0})`, icon: ShieldAlert },
          { id: 'controls', label: `Controls (${controlData?.length || 0})`, icon: CheckSquare },
        ]}
      />

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 card">
            <div className="card-header">
              <h3 className="text-lg font-semibold text-navy-900">Engagement Details</h3>
            </div>
            <div className="card-body space-y-4">
              {audit.description && (
                <div>
                  <p className="text-sm font-medium text-navy-500">Description</p>
                  <p className="text-navy-900 mt-1">{audit.description}</p>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <p className="text-xs text-navy-500">Entity Name</p>
                  <p className="font-medium text-navy-900">{audit.entity_name || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-navy-500">Entity Code</p>
                  <p className="font-mono text-navy-900">{audit.entity_code || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-navy-500">Financial Year</p>
                  <p className="font-medium text-navy-900">{audit.financial_year || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-navy-500">Lead Auditor</p>
                  <p className="font-medium text-navy-900">{audit.lead_auditor_name || 'Unassigned'}</p>
                </div>
                <div>
                  <p className="text-xs text-navy-500">Budget Hours</p>
                  <p className="font-medium text-navy-900">{audit.budget_hours ? `${audit.budget_hours}h` : '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-navy-500">Actual Hours</p>
                  <p className="font-medium text-navy-900">{audit.actual_hours}h</p>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="text-lg font-semibold text-navy-900">Schedule</h3>
            </div>
            <div className="card-body space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-navy-500">Planning Start</span>
                <span className="text-navy-900 font-medium">{audit.planning_start_date || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500">Planning End</span>
                <span className="text-navy-900 font-medium">{audit.planning_end_date || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500">Fieldwork Start</span>
                <span className="text-navy-900 font-medium">{audit.fieldwork_start_date || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500">Fieldwork End</span>
                <span className="text-navy-900 font-medium">{audit.fieldwork_end_date || '-'}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-navy-200">
                <span className="text-navy-500">Reporting Deadline</span>
                <span className="text-navy-900 font-semibold">{audit.reporting_deadline || '-'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'findings' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'finding_number', header: 'Finding #', className: 'font-mono' },
              { key: 'title', header: 'Title' },
              { key: 'risk_level', header: 'Risk', render: (f: Finding) => <RiskLevelBadge level={f.risk_level} /> },
              { key: 'status', header: 'Status', render: (f: Finding) => <FindingStatusBadge status={f.status} /> },
              {
                key: 'financial_exposure',
                header: 'Exposure',
                render: (f: Finding) => f.financial_exposure ? `GMD ${f.financial_exposure.toLocaleString()}` : '-',
              },
            ]}
            data={findingsData || []}
            emptyMessage="No findings recorded for this audit"
          />
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'original_filename', header: 'Filename' },
              { key: 'document_type', header: 'Type' },
              { key: 'category', header: 'Category', render: (d: Document) => d.category || '-' },
              { key: 'status', header: 'Status', render: (d: Document) => <DocumentStatusBadge status={d.status} /> },
              { key: 'uploaded_by_name', header: 'Uploaded By' },
            ]}
            data={documentsData || []}
            emptyMessage="No documents linked to this audit"
          />
        </div>
      )}

      {activeTab === 'financial' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'transaction_date', header: 'Date' },
              { key: 'transaction_ref', header: 'Reference', className: 'font-mono' },
              { key: 'vendor_name', header: 'Vendor' },
              { key: 'description', header: 'Description' },
              {
                key: 'debit_amount',
                header: 'Debit',
                render: (t: FinancialTransaction) => `GMD ${t.debit_amount.toLocaleString()}`,
              },
              {
                key: 'is_anomaly',
                header: 'Flag',
                render: (t: FinancialTransaction) =>
                  t.is_anomaly ? (
                    <span className="badge badge-error">{t.anomaly_reasons[0] || 'Anomaly'}</span>
                  ) : (
                    <span className="badge badge-success">Normal</span>
                  ),
              },
            ]}
            data={financialData || []}
            emptyMessage="No financial transactions imported for this audit"
          />
        </div>
      )}

      {activeTab === 'procurement' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'reference_number', header: 'Ref #', className: 'font-mono' },
              { key: 'title', header: 'Title' },
              { key: 'procurement_method', header: 'Method' },
              { key: 'supplier_name', header: 'Supplier' },
              {
                key: 'awarded_value',
                header: 'Awarded Value',
                render: (p: ProcurementRecord) =>
                  p.awarded_value ? `${p.currency} ${p.awarded_value.toLocaleString()}` : '-',
              },
              {
                key: 'compliance_status',
                header: 'Compliance',
                render: (p: ProcurementRecord) => (
                  <span className={`badge ${p.compliance_status === 'compliant' ? 'badge-success' : 'badge-error'}`}>
                    {p.compliance_status || 'pending'}
                  </span>
                ),
              },
            ]}
            data={procurementData || []}
            emptyMessage="No procurement records for this audit"
          />
        </div>
      )}

      {activeTab === 'risk' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'risk_area', header: 'Risk Area' },
              { key: 'risk_description', header: 'Description' },
              { key: 'inherent_risk_score', header: 'Inherent Score' },
              { key: 'residual_risk_score', header: 'Residual Score', render: (r: RiskAssessment) => r.residual_risk_score ?? '-' },
              { key: 'status', header: 'Status' },
            ]}
            data={riskData || []}
            emptyMessage="No risk assessments for this audit"
          />
        </div>
      )}

      {activeTab === 'controls' && (
        <div className="card">
          <DataTable
            columns={[
              { key: 'control_area', header: 'Control Area' },
              { key: 'control_objective', header: 'Objective' },
              { key: 'design_effectiveness', header: 'Design' },
              { key: 'operating_effectiveness', header: 'Operating' },
              { key: 'overall_rating', header: 'Rating' },
            ]}
            data={controlData || []}
            emptyMessage="No control evaluations for this audit"
          />
        </div>
      )}
    </div>
  )
}
