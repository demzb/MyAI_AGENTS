import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '@/stores/authStore'
import { Finding, FindingStatus, FindingCategory, RiskLevel, PaginatedResponse, User, Audit } from '@/types'
import {
  Plus,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Edit,
  Trash2,
  Eye,
  AlertTriangle,
  CheckCircle,
  Clock,
  X,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { FindingStatusBadge, RiskLevelBadge, FindingCategoryBadge } from '@/components/Badges'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'
import { Select } from '@/components/Select'
import { Textarea } from '@/components/Input'

const findingSchema = z.object({
  finding_number: z.string().min(1, 'Finding number is required'),
  title: z.string().min(1, 'Title is required'),
  criteria: z.string().min(1, 'Criteria is required'),
  condition: z.string().min(1, 'Condition is required'),
  cause: z.string().min(1, 'Cause is required'),
  effect_risk: z.string().min(1, 'Effect/Risk is required'),
  recommendation: z.string().min(1, 'Recommendation is required'),
  management_response: z.string().optional(),
  responsible_officer_id: z.string().optional(),
  implementation_deadline: z.string().optional(),
  risk_level: z.nativeEnum(RiskLevel).default('medium'),
  finding_category: z.nativeEnum(FindingCategory).default('other'),
  status: z.nativeEnum(FindingStatus).default('open'),
  financial_exposure: z.number().optional(),
  evidence_references: z.array(z.string()).optional(),
})

type FindingForm = z.infer<typeof findingSchema>

const RISK_LEVEL_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
  { value: 'informational', label: 'Informational' },
]

const FINDING_CATEGORY_OPTIONS = [
  { value: 'financial', label: 'Financial' },
  { value: 'procurement', label: 'Procurement' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'control', label: 'Internal Control' },
  { value: 'it', label: 'Information Technology' },
  { value: 'operational', label: 'Operational' },
  { value: 'governance', label: 'Governance' },
  { value: 'fraud', label: 'Fraud' },
  { value: 'other', label: 'Other' },
]

const FINDING_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'implemented', label: 'Implemented' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'superseded', label: 'Superseded' },
]

export function FindingsPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<FindingStatus | ''>('')
  const [riskFilter, setRiskFilter] = useState<RiskLevel | ''>('')
  const [categoryFilter, setCategoryFilter] = useState<FindingCategory | ''>('')
  const [auditFilter, setAuditFilter] = useState<string>('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const queryClient = useQueryClient()

  const { data: findingsResponse, isLoading } = useQuery({
    queryKey: ['findings', page, pageSize, search, statusFilter, riskFilter, categoryFilter, auditFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (statusFilter) params.append('status', statusFilter)
      if (riskFilter) params.append('risk_level', riskFilter)
      if (categoryFilter) params.append('finding_category', categoryFilter)
      if (auditFilter) params.append('audit_id', auditFilter)

      const response = await api.get(`/findings?${params.toString()}`)
      return response.data as PaginatedResponse<Finding>
    },
  })

  const { data: users } = useQuery({
    queryKey: ['users-for-finding'],
    queryFn: async () => {
      const response = await api.get('/users', { params: { page_size: 100 } })
      return response.data.users as User[]
    },
  })

  const { data: audits } = useQuery({
    queryKey: ['audits-for-filter'],
    queryFn: async () => {
      const response = await api.get('/audits', { params: { page_size: 100 } })
      return response.data.audits as Audit[]
    },
  })

  const createMutation = useMutation({
    mutationFn: async (data: FindingForm) => {
      const response = await api.post(`/audits/${auditFilter}/findings`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['findings'] })
      toast.success('Finding created successfully')
      setShowCreateModal(false)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create finding')
    },
  })

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<FindingForm> }) => {
      const response = await api.patch(`/findings/${id}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['findings'] })
      toast.success('Finding updated successfully')
      setShowDetailModal(false)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update finding')
    },
  })

  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/findings/${id}/approve`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['findings'] })
      toast.success('Finding approved successfully')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to approve finding')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/findings/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['findings'] })
      toast.success('Finding deleted successfully')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete finding')
    },
  })

  const handleCreate = (data: FindingForm) => {
    createMutation.mutate(data)
  }

  const handleUpdate = (data: Partial<FindingForm>) => {
    if (selectedFinding) {
      updateMutation.mutate({ id: selectedFinding.id, data })
    }
  }

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this finding? This action cannot be undone.')) {
      deleteMutation.mutate(id)
    }
  }

  const columns = [
    { key: 'finding_number', header: 'Finding #', className: 'font-mono' },
    { key: 'title', header: 'Title' },
    {
      key: 'risk_level',
      header: 'Risk',
      render: (finding: Finding) => <RiskLevelBadge level={finding.risk_level} />,
    },
    {
      key: 'finding_category',
      header: 'Category',
      render: (finding: Finding) => <FindingCategoryBadge category={finding.finding_category} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (finding: Finding) => <FindingStatusBadge status={finding.status} />,
    },
    { key: 'responsible_officer_name', header: 'Responsible Officer' },
    { key: 'implementation_deadline', header: 'Deadline', render: (finding: Finding) => finding.implementation_deadline ? new Date(finding.implementation_deadline).toLocaleDateString() : '-' },
    {
      key: 'actions',
      header: 'Actions',
      render: (finding: Finding) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setSelectedFinding(finding); setShowDetailModal(true); }}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="View finding"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            onClick={() => { setSelectedFinding(finding); setShowCreateModal(true); }}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="Edit finding"
          >
            <Edit className="w-4 h-4" />
          </button>
          {finding.status === 'open' && (
            <button
              onClick={() => approveMutation.mutate(finding.id)}
              disabled={approveMutation.isPending}
              className="p-1.5 rounded-lg text-success-500 hover:bg-success-100 hover:text-success-600 transition-colors"
              aria-label="Approve finding"
            >
              <CheckCircle className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => handleDelete(finding.id)}
            disabled={deleteMutation.isPending}
            className="p-1.5 rounded-lg text-error-500 hover:bg-error-100 hover:text-error-600 transition-colors"
            aria-label="Delete finding"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Findings</h1>
          <p className="text-navy-600 mt-1">Manage audit findings</p>
        </div>
        <Button onClick={() => { setSelectedFinding(null); setShowCreateModal(true); }} icon={<Plus className="w-4 h-4" />}>
          New Finding
        </Button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-navy-400" />
              <input
                type="text"
                placeholder="Search findings..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-10"
              />
            </div>
            <Select
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              options={[
                { value: '', label: 'All Audits' },
                ...(audits || []).map(a => ({ value: a.id, label: `${a.audit_number}: ${a.title}` })),
              ]}
              className="w-full sm:w-64"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as FindingStatus)}
              options={[{ value: '', label: 'All Statuses' }, ...FINDING_STATUS_OPTIONS]}
              className="w-full sm:w-40"
            />
            <Select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskLevel)}
              options={[{ value: '', label: 'All Risk Levels' }, ...RISK_LEVEL_OPTIONS]}
              className="w-full sm:w-40"
            />
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as FindingCategory)}
              options={[{ value: '', label: 'All Categories' }, ...FINDING_CATEGORY_OPTIONS]}
              className="w-full sm:w-40"
            />
            <Select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              options={[
                { value: '10', label: '10 per page' },
                { value: '20', label: '20 per page' },
                { value: '50', label: '50 per page' },
                { value: '100', label: '100 per page' },
              ]}
              className="w-full sm:w-36"
            />
          </div>
        </div>
      </div>

      {/* Findings Table */}
      <div className="card">
        <DataTable
          columns={columns}
          data={findingsResponse?.findings || []}
          isLoading={isLoading}
          emptyMessage="No findings found"
          rowKey="id"
        />

        {/* Pagination */}
        {findingsResponse && findingsResponse.total_pages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-navy-200">
            <p className="text-sm text-navy-600">
              Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, findingsResponse.total)} of {findingsResponse.total} findings
            </p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} icon={<ChevronLeft className="w-4 h-4" />} />
              <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.min(findingsResponse.total_pages, p + 1))} disabled={page === findingsResponse.total_pages} icon={<ChevronRight className="w-4 h-4" />} />
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => { setShowCreateModal(false); setSelectedFinding(null); }}
        title={selectedFinding ? 'Edit Finding' : 'Create New Finding'}
        size="xl"
      >
        <FindingForm
          defaultValues={selectedFinding || {}}
          onSubmit={selectedFinding ? handleUpdate : handleCreate}
          isLoading={createMutation.isPending || updateMutation.isPending}
          users={users || []}
        />
      </Modal>

      {/* Detail Modal */}
      {showDetailModal && selectedFinding && (
        <Modal
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          title={selectedFinding.title}
          size="xl"
        >
          <FindingDetail finding={selectedFinding} onApprove={() => approveMutation.mutate(selectedFinding.id)} canApprove={selectedFinding.status === 'open'} />
        </Modal>
      )}
    </div>
  )
}

function FindingForm({
  defaultValues,
  onSubmit,
  isLoading,
  users,
}: {
  defaultValues: Partial<Finding>
  onSubmit: (data: FindingForm) => void
  isLoading: boolean
  users: User[]
}) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FindingForm>({
    resolver: zodResolver(findingSchema),
    defaultValues: {
      finding_number: '',
      title: '',
      criteria: '',
      condition: '',
      cause: '',
      effect_risk: '',
      recommendation: '',
      management_response: '',
      responsible_officer_id: '',
      implementation_deadline: '',
      risk_level: 'medium',
      finding_category: 'other',
      status: 'open',
      financial_exposure: undefined,
      evidence_references: [],
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
      {/* Required Fields Section */}
      <div className="border-b border-navy-200 pb-6">
        <h3 className="text-lg font-semibold text-navy-900 mb-4 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-gold-500" />
          Required Finding Structure (ISSAI Compliant)
        </h3>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Finding Number" error={errors.finding_number?.message} {...register('finding_number')} placeholder="F-2024-001" />
            <Select label="Category" error={errors.finding_category?.message} options={FINDING_CATEGORY_OPTIONS} {...register('finding_category')} />
          </div>

          <Input label="Title" error={errors.title?.message} {...register('title')} placeholder="Unsupported Expenditure on Contract XYZ" />

          <div>
            <label className="label">1. Criteria <span className="text-error-500">*</span></label>
            <Textarea error={errors.criteria?.message} {...register('criteria')} rows={3} placeholder="Reference to standards, laws, regulations, policies, or procedures (e.g., Public Finance Act 2014, Section 12(3))" />
          </div>

          <div>
            <label className="label">2. Condition <span className="text-error-500">*</span></label>
            <Textarea error={errors.condition?.message} {...register('condition')} rows={3} placeholder="What actually exists - the factual situation found during the audit" />
          </div>

          <div>
            <label className="label">3. Cause <span className="text-error-500">*</span></label>
            <Textarea error={errors.cause?.message} {...register('cause')} rows={3} placeholder="Why the condition exists - root cause analysis" />
          </div>

          <div>
            <label className="label">4. Effect / Risk <span className="text-error-500">*</span></label>
            <Textarea error={errors.effect_risk?.message} {...register('effect_risk')} rows={3} placeholder="Impact or risk resulting from the condition (financial, operational, compliance, reputational)" />
          </div>

          <div>
            <label className="label">5. Recommendation <span className="text-error-500">*</span></label>
            <Textarea error={errors.recommendation?.message} {...register('recommendation')} rows={3} placeholder="Specific, actionable recommendation to address the cause" />
          </div>
        </div>
      </div>

      {/* Additional Fields */}
      <div className="space-y-6">
        <h3 className="text-lg font-semibold text-navy-900">Additional Information</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">6. Management Response</label>
            <Textarea {...register('management_response')} rows={3} placeholder="Management's response to the finding and recommendation" />
          </div>
          <div>
            <label className="label">7. Responsible Officer</label>
            <Select options={[{ value: '', label: 'Select officer' }, ...users.map(u => ({ value: u.id, label: u.full_name }))]} {...register('responsible_officer_id')} />
          </div>
          <div>
            <label className="label">8. Implementation Deadline</label>
            <input type="date" {...register('implementation_deadline')} className="input" />
          </div>
          <div>
            <Select label="Risk Level" error={errors.risk_level?.message} options={RISK_LEVEL_OPTIONS} {...register('risk_level')} />
          </div>
          <div>
            <Select label="Status" options={FINDING_STATUS_OPTIONS} {...register('status')} />
          </div>
          <div>
            <label className="label">Financial Exposure (GMD)</label>
            <input type="number" step="0.01" min="0" {...register('financial_exposure', { valueAsNumber: true })} className="input" placeholder="0.00" />
          </div>
        </div>

        <div>
          <label className="label">Evidence References (Document IDs)</label>
          <textarea
            {...register('evidence_references', {
              setValueAs: (value) => value.split(',').map(v => v.trim()).filter(Boolean),
              getValue: (value) => value.join(', '),
            })}
            rows={2}
            className="input font-mono text-sm"
            placeholder="doc-id-1, doc-id-2, doc-id-3"
          />
          <p className="text-xs text-navy-500 mt-1">Comma-separated document IDs from the evidence repository</p>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200 sticky bottom-0 bg-white">
        <Button type="button" variant="secondary" onClick={() => { setShowCreateModal(false); setSelectedFinding(null); }}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isLoading}>
          {defaultValues.id ? 'Update Finding' : 'Create Finding'}
        </Button>
      </div>
    </form>
  )
}

function FindingDetail({ finding, onApprove, canApprove }: { finding: Finding; onApprove: () => void; canApprove: boolean }) {
  return (
    <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
      {/* Required Structure */}
      <div className="border-b border-navy-200 pb-6">
        <h3 className="text-lg font-semibold text-navy-900 mb-4">Finding Structure</h3>

        <div className="space-y-4">
          {[
            { label: '1. Criteria', content: finding.criteria },
            { label: '2. Condition', content: finding.condition },
            { label: '3. Cause', content: finding.cause },
            { label: '4. Effect / Risk', content: finding.effect_risk },
            { label: '5. Recommendation', content: finding.recommendation },
          ].map((item, index) => (
            <div key={index} className="bg-navy-50 rounded-lg p-4">
              <p className="text-sm font-semibold text-navy-700 mb-1">{item.label}</p>
              <p className="text-navy-900 whitespace-pre-wrap">{item.content}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Additional Fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {finding.management_response && (
          <div className="bg-gold-50 rounded-lg p-4">
            <p className="text-sm font-semibold text-gold-700 mb-1">6. Management Response</p>
            <p className="text-gold-900 whitespace-pre-wrap">{finding.management_response}</p>
          </div>
        )}
        <div>
          <p className="text-sm text-navy-500">7. Responsible Officer</p>
          <p className="text-navy-900">{finding.responsible_officer_name || 'Not assigned'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">8. Implementation Deadline</p>
          <p className={clsx('text-navy-900', finding.implementation_deadline && new Date(finding.implementation_deadline) < new Date() && 'text-error-500 font-medium')}>
            {finding.implementation_deadline ? new Date(finding.implementation_deadline).toLocaleDateString() : 'Not set'}
          </p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Risk Level</p>
          <RiskLevelBadge level={finding.risk_level} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Category</p>
          <FindingCategoryBadge category={finding.finding_category} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Status</p>
          <FindingStatusBadge status={finding.status} />
        </div>
        {finding.financial_exposure && (
          <div>
            <p className="text-sm text-navy-500">Financial Exposure</p>
            <p className="text-navy-900 font-semibold">GMD {finding.financial_exposure.toLocaleString()}</p>
          </div>
        )}
        {finding.evidence_references?.length && (
          <div className="md:col-span-2">
            <p className="text-sm text-navy-500">Evidence References</p>
            <div className="flex flex-wrap gap-2">
              {finding.evidence_references.map((ref) => (
                <span key={ref} className="badge badge-primary font-mono text-xs">{ref}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        {canApprove && (
          <Button variant="gold" onClick={onApprove} icon={<CheckCircle className="w-4 h-4" />}>
            Approve Finding
          </Button>
        )}
        <Button variant="secondary" onClick={() => window.open(`/audits/${finding.audit_id}`, '_blank')}>
          View Audit
        </Button>
      </div>
    </div>
  )
}