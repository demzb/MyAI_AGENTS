import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '@/stores/authStore'
import { Audit, AuditType, AuditStatus, RiskRating, PaginatedResponse, User } from '@/types'
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Edit,
  Trash2,
  Eye,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { AuditStatusBadge, AuditTypeBadge, RiskRatingBadge } from '@/components/Badges'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'
import { Select } from '@/components/Select'

const auditSchema = z.object({
  audit_number: z.string().min(1, 'Audit number is required'),
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional().nullable(),
  audit_type: z.enum([
    'financial',
    'performance',
    'compliance',
    'it',
    'procurement',
    'follow_up',
    'special',
    'pre_implementation',
    'post_implementation',
  ]),
  entity_name: z.string().optional().nullable(),
  entity_code: z.string().optional().nullable(),
  financial_year: z.string().optional().nullable(),
  planning_start_date: z.string().optional().nullable(),
  planning_end_date: z.string().optional().nullable(),
  fieldwork_start_date: z.string().optional().nullable(),
  fieldwork_end_date: z.string().optional().nullable(),
  reporting_deadline: z.string().optional().nullable(),
  budget_hours: z.number().optional().nullable(),
  risk_rating: z.enum(['high', 'medium', 'low']).optional().nullable(),
  lead_auditor_id: z.string().optional().nullable(),
  assigned_team: z.array(z.string()).optional(),
})

type AuditFormValues = z.infer<typeof auditSchema>

const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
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

export function AuditsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<AuditStatus | ''>('')
  const [typeFilter, setTypeFilter] = useState<AuditType | ''>('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedAudit, setSelectedAudit] = useState<Audit | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const queryClient = useQueryClient()

  const { data: auditsResponse, isLoading } = useQuery({
    queryKey: ['audits', page, pageSize, search, statusFilter, typeFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (statusFilter) params.append('status', statusFilter)
      if (typeFilter) params.append('audit_type', typeFilter)

      const response = await api.get(`/audits?${params.toString()}`)
      return response.data as PaginatedResponse<Audit>
    },
  })

  const { data: users } = useQuery({
    queryKey: ['users-for-audit'],
    queryFn: async () => {
      const response = await api.get('/users', { params: { page_size: 100 } })
      return response.data.users as User[]
    },
  })

  const createMutation = useMutation({
    mutationFn: async (data: AuditFormValues) => {
      const response = await api.post('/audits', data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['audits'] })
      toast.success('Audit created successfully')
      setShowCreateModal(false)
      setSelectedAudit(null)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create audit')
    },
  })

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<AuditFormValues> }) => {
      const response = await api.patch(`/audits/${id}`, data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['audits'] })
      toast.success('Audit updated successfully')
      setShowCreateModal(false)
      setShowDetailModal(false)
      setSelectedAudit(null)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update audit')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/audits/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['audits'] })
      toast.success('Audit deleted successfully')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete audit')
    },
  })

  const handleCreate = (data: AuditFormValues) => {
    createMutation.mutate(data)
  }

  const handleUpdate = (data: Partial<AuditFormValues>) => {
    if (selectedAudit) {
      updateMutation.mutate({ id: selectedAudit.id, data })
    }
  }

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this audit? This action cannot be undone.')) {
      deleteMutation.mutate(id)
    }
  }

  const columns = [
    { key: 'audit_number', header: 'Audit Number', className: 'font-mono' },
    { key: 'title', header: 'Title' },
    {
      key: 'status',
      header: 'Status',
      render: (audit: Audit) => <AuditStatusBadge status={audit.status} />,
    },
    {
      key: 'audit_type',
      header: 'Type',
      render: (audit: Audit) => <AuditTypeBadge type={audit.audit_type} />,
    },
    {
      key: 'risk_rating',
      header: 'Risk',
      render: (audit: Audit) => <RiskRatingBadge rating={audit.risk_rating} />,
    },
    { key: 'entity_name', header: 'Entity' },
    { key: 'reporting_deadline', header: 'Deadline', render: (audit: Audit) => audit.reporting_deadline ? new Date(audit.reporting_deadline).toLocaleDateString() : '-' },
    {
      key: 'actions',
      header: 'Actions',
      render: (audit: Audit) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setSelectedAudit(audit); setShowDetailModal(true); }}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="View audit"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            onClick={() => { setSelectedAudit(audit); setShowCreateModal(true); }}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="Edit audit"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleDelete(audit.id)}
            disabled={deleteMutation.isPending}
            className="p-1.5 rounded-lg text-error-500 hover:bg-error-100 hover:text-error-600 transition-colors"
            aria-label="Delete audit"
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
          <h1 className="text-2xl font-bold text-navy-900">Audits</h1>
          <p className="text-navy-600 mt-1">Manage audit engagements</p>
        </div>
        <Button onClick={() => { setSelectedAudit(null); setShowCreateModal(true); }} icon={<Plus className="w-4 h-4" />}>
          New Audit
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
                placeholder="Search audits..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-10"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as AuditStatus | '')}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'planning', label: 'Planning' },
                { value: 'fieldwork', label: 'Fieldwork' },
                { value: 'reporting', label: 'Reporting' },
                { value: 'completed', label: 'Completed' },
                { value: 'archived', label: 'Archived' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
              className="w-full sm:w-48"
            />
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as AuditType | '')}
              options={[
                { value: '', label: 'All Types' },
                ...Object.entries(AUDIT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
              ]}
              className="w-full sm:w-48"
            />
            <Select
              value={pageSize.toString()}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              options={[
                { value: '10', label: '10 per page' },
                { value: '20', label: '20 per page' },
                { value: '50', label: '50 per page' },
                { value: '100', label: '100 per page' },
              ]}
              className="w-full sm:w-40"
            />
          </div>
        </div>
      </div>

      {/* Audits Table */}
      <div className="card">
        <DataTable
          columns={columns}
          data={auditsResponse?.audits || []}
          isLoading={isLoading}
          emptyMessage="No audits found"
        />

        {auditsResponse && auditsResponse.total_pages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-navy-200">
            <p className="text-sm text-navy-600">
              Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, auditsResponse.total)} of {auditsResponse.total} audits
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                icon={<ChevronLeft className="w-4 h-4" />}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage(p => Math.min(auditsResponse.total_pages, p + 1))}
                disabled={page === auditsResponse.total_pages}
                icon={<ChevronRight className="w-4 h-4" />}
              />
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => { setShowCreateModal(false); setSelectedAudit(null); }}
        title={selectedAudit ? 'Edit Audit' : 'Create New Audit'}
        size="lg"
      >
        <AuditForm
          defaultValues={selectedAudit || {}}
          onSubmit={selectedAudit ? handleUpdate : handleCreate}
          onCancel={() => { setShowCreateModal(false); setSelectedAudit(null); }}
          isLoading={createMutation.isPending || updateMutation.isPending}
          users={users || []}
          auditTypes={Object.entries(AUDIT_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </Modal>

      {/* Detail Modal */}
      {showDetailModal && selectedAudit && (
        <Modal
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          title={selectedAudit.title}
          size="lg"
        >
          <AuditDetail
            audit={selectedAudit}
            onViewFull={() => {
              setShowDetailModal(false)
              navigate(`/audits/${selectedAudit.id}`)
            }}
          />
        </Modal>
      )}
    </div>
  )
}

function AuditForm({
  defaultValues,
  onSubmit,
  onCancel,
  isLoading,
  users,
  auditTypes,
}: {
  defaultValues: Partial<Audit>
  onSubmit: (data: AuditFormValues) => void
  onCancel: () => void
  isLoading: boolean
  users: User[]
  auditTypes: { value: string; label: string }[]
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AuditFormValues>({
    resolver: zodResolver(auditSchema),
    defaultValues: {
      audit_number: defaultValues.audit_number || '',
      title: defaultValues.title || '',
      description: defaultValues.description || '',
      audit_type: defaultValues.audit_type || 'financial',
      entity_name: defaultValues.entity_name || '',
      entity_code: defaultValues.entity_code || '',
      financial_year: defaultValues.financial_year || '',
      planning_start_date: defaultValues.planning_start_date || '',
      planning_end_date: defaultValues.planning_end_date || '',
      fieldwork_start_date: defaultValues.fieldwork_start_date || '',
      fieldwork_end_date: defaultValues.fieldwork_end_date || '',
      reporting_deadline: defaultValues.reporting_deadline || '',
      budget_hours: defaultValues.budget_hours ?? undefined,
      risk_rating: (defaultValues.risk_rating as RiskRating) || 'medium',
      lead_auditor_id: defaultValues.lead_auditor_id || '',
      assigned_team: defaultValues.assigned_team || [],
    },
  })

  useEffect(() => {
    reset({
      audit_number: defaultValues.audit_number || '',
      title: defaultValues.title || '',
      description: defaultValues.description || '',
      audit_type: defaultValues.audit_type || 'financial',
      entity_name: defaultValues.entity_name || '',
      entity_code: defaultValues.entity_code || '',
      financial_year: defaultValues.financial_year || '',
      planning_start_date: defaultValues.planning_start_date || '',
      planning_end_date: defaultValues.planning_end_date || '',
      fieldwork_start_date: defaultValues.fieldwork_start_date || '',
      fieldwork_end_date: defaultValues.fieldwork_end_date || '',
      reporting_deadline: defaultValues.reporting_deadline || '',
      budget_hours: defaultValues.budget_hours ?? undefined,
      risk_rating: (defaultValues.risk_rating as RiskRating) || 'medium',
      lead_auditor_id: defaultValues.lead_auditor_id || '',
      assigned_team: defaultValues.assigned_team || [],
    })
  }, [defaultValues, reset])

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <Input
            label="Audit Number"
            error={errors.audit_number?.message}
            {...register('audit_number')}
            placeholder="AUD-2026-001"
          />
        </div>
        <div>
          <Select
            label="Audit Type"
            error={errors.audit_type?.message}
            options={auditTypes}
            {...register('audit_type')}
          />
        </div>
        <div className="md:col-span-2">
          <Input
            label="Title"
            error={errors.title?.message}
            {...register('title')}
            placeholder="Audit of Financial Statements for FY 2026"
          />
        </div>
        <div className="md:col-span-2">
          <label className="label">Description</label>
          <textarea
            {...register('description')}
            rows={3}
            className="input"
            placeholder="Brief description of the audit engagement..."
          />
        </div>
        <div>
          <Input
            label="Entity Name"
            {...register('entity_name')}
            placeholder="Ministry of Finance"
          />
        </div>
        <div>
          <Input
            label="Entity Code"
            {...register('entity_code')}
            placeholder="MOF"
          />
        </div>
        <div>
          <Input
            label="Financial Year"
            {...register('financial_year')}
            placeholder="2026"
          />
        </div>
        <div>
          <Select
            label="Risk Rating"
            options={[
              { value: 'high', label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low', label: 'Low' },
            ]}
            {...register('risk_rating')}
          />
        </div>
        <div>
          <Select
            label="Lead Auditor"
            options={[
              { value: '', label: 'Select lead auditor' },
              ...users.map(u => ({ value: u.id, label: `${u.full_name} (${u.email})` })),
            ]}
            {...register('lead_auditor_id')}
          />
        </div>
        <div className="md:col-span-2">
          <label className="label">Assigned Team</label>
          <select
            {...register('assigned_team')}
            multiple
            className="input min-h-[120px]"
          >
            {users.map(u => (
              <option key={u.id} value={u.id}>{u.full_name}</option>
            ))}
          </select>
          <p className="text-xs text-navy-500 mt-1">Hold Ctrl/Cmd to select multiple</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 border-t border-navy-200 pt-6">
        <div>
          <label className="label">Planning Start</label>
          <input type="date" {...register('planning_start_date')} className="input" />
        </div>
        <div>
          <label className="label">Planning End</label>
          <input type="date" {...register('planning_end_date')} className="input" />
        </div>
        <div>
          <label className="label">Fieldwork Start</label>
          <input type="date" {...register('fieldwork_start_date')} className="input" />
        </div>
        <div>
          <label className="label">Fieldwork End</label>
          <input type="date" {...register('fieldwork_end_date')} className="input" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <label className="label">Reporting Deadline</label>
          <input type="date" {...register('reporting_deadline')} className="input" />
        </div>
        <div>
          <label className="label">Budget Hours</label>
          <input
            type="number"
            step="0.5"
            min="0"
            {...register('budget_hours', { setValueAs: v => (v === '' || Number.isNaN(Number(v)) ? undefined : Number(v)) })}
            className="input"
            placeholder="0"
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isLoading}>
          {defaultValues.id ? 'Update Audit' : 'Create Audit'}
        </Button>
      </div>
    </form>
  )
}

function AuditDetail({ audit, onViewFull }: { audit: Audit; onViewFull: () => void }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="text-sm text-navy-500">Audit Number</p>
          <p className="font-mono text-navy-900">{audit.audit_number}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Status</p>
          <AuditStatusBadge status={audit.status} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Type</p>
          <AuditTypeBadge type={audit.audit_type} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Risk Rating</p>
          <RiskRatingBadge rating={audit.risk_rating} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Entity</p>
          <p className="text-navy-900">{audit.entity_name || '-'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Financial Year</p>
          <p className="text-navy-900">{audit.financial_year || '-'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Lead Auditor</p>
          <p className="text-navy-900">{audit.lead_auditor_name || 'Not assigned'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Reporting Deadline</p>
          <p className="text-navy-900">{audit.reporting_deadline ? new Date(audit.reporting_deadline).toLocaleDateString() : 'Not set'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Budget Hours</p>
          <p className="text-navy-900">{audit.budget_hours ? `${audit.budget_hours}h` : 'Not set'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Actual Hours</p>
          <p className="text-navy-900">{audit.actual_hours}h</p>
        </div>
      </div>

      {audit.description && (
        <div>
          <p className="text-sm text-navy-500">Description</p>
          <p className="text-navy-900">{audit.description}</p>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        <Button variant="secondary" onClick={onViewFull}>
          View Full Details
        </Button>
      </div>
    </div>
  )
}
