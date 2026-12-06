import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/stores/authStore'
import { Document, DocumentStatus, DocumentCategory, DocumentType, PaginatedResponse, Audit } from '@/types'
import {
  Upload,
  Search,
  ChevronLeft,
  ChevronRight,
  Eye,
  Download,
  Trash2,
  RefreshCw,
  FileText,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { DocumentStatusBadge, DocumentTypeBadge } from '@/components/Badges'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { Button } from '@/components/Button'
import { Select } from '@/components/Select'

const DOCUMENT_CATEGORY_OPTIONS = [
  { value: 'financial_statement', label: 'Financial Statement' },
  { value: 'procurement', label: 'Procurement' },
  { value: 'contract', label: 'Contract' },
  { value: 'policy', label: 'Policy' },
  { value: 'evidence', label: 'Evidence' },
  { value: 'report', label: 'Report' },
  { value: 'correspondence', label: 'Correspondence' },
  { value: 'regulation', label: 'Regulation' },
  { value: 'standard', label: 'Standard' },
  { value: 'manual', label: 'Manual' },
  { value: 'other', label: 'Other' },
]

const DOCUMENT_STATUS_OPTIONS = [
  { value: 'uploaded', label: 'Uploaded' },
  { value: 'processing', label: 'Processing' },
  { value: 'processed', label: 'Processed' },
  { value: 'failed', label: 'Failed' },
  { value: 'archived', label: 'Archived' },
  { value: 'quarantined', label: 'Quarantined' },
]

export function DocumentsPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | ''>('')
  const [categoryFilter, setCategoryFilter] = useState<DocumentCategory | ''>('')
  const [typeFilter, setTypeFilter] = useState<DocumentType | ''>('')
  const [auditFilter, setAuditFilter] = useState<string>('')
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [isDragActive, setIsDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()

  const { data: documentsResponse, isLoading } = useQuery({
    queryKey: ['documents', page, pageSize, search, statusFilter, categoryFilter, typeFilter, auditFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (statusFilter) params.append('status', statusFilter)
      if (categoryFilter) params.append('category', categoryFilter)
      if (typeFilter) params.append('document_type', typeFilter)
      if (auditFilter) params.append('audit_id', auditFilter)

      const response = await api.get(`/documents?${params.toString()}`)
      return response.data as PaginatedResponse<Document>
    },
  })

  const { data: audits } = useQuery({
    queryKey: ['audits-for-filter'],
    queryFn: async () => {
      const response = await api.get('/audits', { params: { page_size: 100 } })
      return response.data.audits as Audit[]
    },
  })

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('Document uploaded successfully')
      setShowUploadModal(false)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to upload document')
    },
  })

  const reprocessMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/documents/${id}/reprocess`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('Document queued for reprocessing')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to reprocess document')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/documents/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('Document deleted successfully')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete document')
    },
  })

  const handleDownload = async (doc: Document) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.original_filename
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download document')
    }
  }

  const handleViewContent = async (doc: Document) => {
    try {
      const res = await api.get(`/documents/${doc.id}/content`)
      setSelectedDocument({ ...doc, extracted_text: res.data.extracted_text })
      setShowDetailModal(true)
    } catch {
      setSelectedDocument(doc)
      setShowDetailModal(true)
    }
  }

  const columns = [
    { key: 'original_filename', header: 'Filename', className: 'max-w-xs truncate' },
    {
      key: 'document_type',
      header: 'Type',
      render: (doc: Document) => <DocumentTypeBadge type={doc.document_type} />,
    },
    {
      key: 'category',
      header: 'Category',
      render: (doc: Document) => doc.category ? <span className="badge badge-primary">{doc.category}</span> : '-',
    },
    {
      key: 'status',
      header: 'Status',
      render: (doc: Document) => <DocumentStatusBadge status={doc.status} />,
    },
    {
      key: 'ocr_status',
      header: 'OCR',
      render: (doc: Document) => (
        <span className={clsx('badge', {
          'badge-primary': doc.ocr_status === 'pending' || doc.ocr_status === 'not_required',
          'badge-success': doc.ocr_status === 'completed',
          'badge-error': doc.ocr_status === 'failed',
        })}>
          {doc.ocr_status.replace('_', ' ')}
        </span>
      ),
    },
    { key: 'file_size', header: 'Size', render: (doc: Document) => formatFileSize(doc.file_size) },
    { key: 'page_count', header: 'Pages', render: (doc: Document) => doc.page_count || '-' },
    { key: 'uploaded_by_name', header: 'Uploaded By' },
    { key: 'created_at', header: 'Uploaded', render: (doc: Document) => new Date(doc.created_at).toLocaleDateString() },
    {
      key: 'actions',
      header: 'Actions',
      render: (doc: Document) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleDownload(doc)}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="Download document"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleViewContent(doc)}
            className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100 hover:text-navy-900 transition-colors"
            aria-label="View document"
          >
            <Eye className="w-4 h-4" />
          </button>
          {doc.status === 'failed' && (
            <button
              onClick={() => reprocessMutation.mutate(doc.id)}
              disabled={reprocessMutation.isPending}
              className="p-1.5 rounded-lg text-gold-500 hover:bg-gold-100 hover:text-gold-600 transition-colors"
              aria-label="Reprocess document"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => handleDelete(doc.id)}
            disabled={deleteMutation.isPending}
            className="p-1.5 rounded-lg text-error-500 hover:bg-error-100 hover:text-error-600 transition-colors"
            aria-label="Delete document"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ]

  const uploadFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      const formData = new FormData()
      formData.append('file', file)
      if (auditFilter) formData.append('audit_id', auditFilter)
      if (categoryFilter) formData.append('category', categoryFilter)
      uploadMutation.mutate(formData)
    })
  }

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this document? This action cannot be undone.')) {
      deleteMutation.mutate(id)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Documents</h1>
          <p className="text-navy-600 mt-1">Manage audit documents and evidence</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setShowUploadModal(true)} icon={<Upload className="w-4 h-4" />}>
            Upload
          </Button>
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragActive(true) }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragActive(false)
              if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files)
            }}
            className={clsx(
              'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors',
              isDragActive ? 'border-gold-500 bg-gold-100' : 'border-navy-300 hover:border-gold-500'
            )}
            role="button"
            tabIndex={0}
            aria-label="Dropzone for file upload"
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.tiff,.bmp"
              multiple
              onChange={(e) => e.target.files && uploadFiles(e.target.files)}
            />
            <Upload className="w-8 h-8 mx-auto text-navy-400 mb-2" />
            <p className="text-sm text-navy-600">
              {isDragActive ? 'Drop files here...' : 'Drag & drop files here, or click to browse'}
            </p>
            <p className="text-xs text-navy-400 mt-1">PDF, Word, Excel, CSV, Images (max 500MB)</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col sm:flex-row gap-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-navy-400" />
              <input
                type="text"
                placeholder="Search documents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-10"
              />
            </div>
            <Select value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)} options={[
              { value: '', label: 'All Audits' },
              ...(audits || []).map(a => ({ value: a.id, label: `${a.audit_number}: ${a.title}` })),
            ]} className="w-full sm:w-64" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as DocumentStatus | '')} options={[{ value: '', label: 'All Statuses' }, ...DOCUMENT_STATUS_OPTIONS]} className="w-full sm:w-40" />
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as DocumentCategory | '')} options={[{ value: '', label: 'All Categories' }, ...DOCUMENT_CATEGORY_OPTIONS]} className="w-full sm:w-40" />
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DocumentType | '')} options={[{ value: '', label: 'All Types' }, { value: 'pdf', label: 'PDF' }, { value: 'word', label: 'Word' }, { value: 'excel', label: 'Excel' }, { value: 'csv', label: 'CSV' }, { value: 'image', label: 'Image' }, { value: 'scanned', label: 'Scanned' }]} className="w-full sm:w-36" />
            <Select value={pageSize.toString()} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} options={[{ value: '10', label: '10 per page' }, { value: '20', label: '20 per page' }, { value: '50', label: '50 per page' }, { value: '100', label: '100 per page' }]} className="w-full sm:w-36" />
          </div>
        </div>
      </div>

      {/* Documents Table */}
      <div className="card">
        <DataTable columns={columns} data={documentsResponse?.documents || []} isLoading={isLoading} emptyMessage="No documents found" rowKey="id" />

        {documentsResponse && documentsResponse.total_pages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-navy-200">
            <p className="text-sm text-navy-600">Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, documentsResponse.total)} of {documentsResponse.total} documents</p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} icon={<ChevronLeft className="w-4 h-4" />} />
              <Button variant="ghost" size="sm" onClick={() => setPage(p => Math.min(documentsResponse.total_pages, p + 1))} disabled={page === documentsResponse.total_pages} icon={<ChevronRight className="w-4 h-4" />} />
            </div>
          </div>
        )}
      </div>

      {/* Upload Modal */}
      <Modal isOpen={showUploadModal} onClose={() => setShowUploadModal(false)} title="Upload Document" size="md">
        <UploadForm
          onClose={() => {
            setShowUploadModal(false)
            queryClient.invalidateQueries({ queryKey: ['documents'] })
          }}
          audits={audits || []}
        />
      </Modal>

      {/* Detail Modal */}
      {showDetailModal && selectedDocument && (
        <Modal isOpen={showDetailModal} onClose={() => setShowDetailModal(false)} title={selectedDocument.original_filename} size="lg">
          <DocumentDetail
            document={selectedDocument}
            onReprocess={() => reprocessMutation.mutate(selectedDocument.id)}
            onDownload={() => handleDownload(selectedDocument)}
          />
        </Modal>
      )}
    </div>
  )
}

function UploadForm({ onClose, audits }: { onClose: () => void; audits: Audit[] }) {
  const [file, setFile] = useState<File | null>(null)
  const [auditId, setAuditId] = useState('')
  const [category, setCategory] = useState('')
  const [uploading, setUploading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setUploading(true)
    const formData = new FormData()
    formData.append('file', file)
    if (auditId) formData.append('audit_id', auditId)
    if (category) formData.append('category', category)

    try {
      await api.post('/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Document uploaded successfully')
      onClose()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to upload')
    } finally {
      setUploading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Select File</label>
        <input
          type="file"
          accept=".pdf,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.tiff,.bmp"
          onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
          className="input"
          required
        />
        {file && <p className="text-sm text-navy-500 mt-1">{file.name} ({formatFileSize(file.size)})</p>}
      </div>
      <Select label="Audit (Optional)" options={[{ value: '', label: 'No audit' }, ...audits.map(a => ({ value: a.id, label: `${a.audit_number}: ${a.title}` }))]} value={auditId} onChange={(e) => setAuditId(e.target.value)} />
      <Select label="Category (Optional)" options={[{ value: '', label: 'Auto-detect' }, ...DOCUMENT_CATEGORY_OPTIONS]} value={category} onChange={(e) => setCategory(e.target.value)} />
      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" isLoading={uploading} disabled={!file}>Upload</Button>
      </div>
    </form>
  )
}

function DocumentDetail({
  document,
  onReprocess,
  onDownload,
}: {
  document: Document
  onReprocess: () => void
  onDownload: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="text-sm text-navy-500">Filename</p>
          <p className="text-navy-900 font-mono truncate">{document.original_filename}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Type</p>
          <DocumentTypeBadge type={document.document_type} />
        </div>
        <div>
          <p className="text-sm text-navy-500">Category</p>
          <p className="text-navy-900">{document.category || 'Not categorized'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Status</p>
          <DocumentStatusBadge status={document.status} />
        </div>
        <div>
          <p className="text-sm text-navy-500">OCR Status</p>
          <p className="text-navy-900 capitalize">{document.ocr_status.replace('_', ' ')}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">File Size</p>
          <p className="text-navy-900">{formatFileSize(document.file_size)}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Pages</p>
          <p className="text-navy-900">{document.page_count || 'Unknown'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Uploaded By</p>
          <p className="text-navy-900">{document.uploaded_by_name || 'Unknown'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Uploaded At</p>
          <p className="text-navy-900">{new Date(document.created_at).toLocaleString()}</p>
        </div>
      </div>

      {document.metadata && Object.keys(document.metadata).length > 0 && (
        <div>
          <p className="text-sm text-navy-500">Metadata</p>
          <pre className="bg-navy-50 p-4 rounded-lg text-sm text-navy-700 overflow-auto max-h-40">
            {JSON.stringify(document.metadata, null, 2)}
          </pre>
        </div>
      )}

      {document.extracted_text && (
        <div>
          <p className="text-sm text-navy-500 mb-1 flex items-center gap-1">
            <FileText className="w-4 h-4" /> Extracted Text Preview
          </p>
          <div className="bg-navy-50 p-4 rounded-lg text-sm text-navy-700 max-h-60 overflow-auto whitespace-pre-wrap">
            {document.extracted_text.substring(0, 2000)}{document.extracted_text.length > 2000 ? '...' : ''}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        <Button variant="secondary" onClick={onDownload} icon={<Download className="w-4 h-4" />}>Download</Button>
        {document.status === 'failed' && <Button variant="gold" onClick={onReprocess} icon={<RefreshCw className="w-4 h-4" />}>Reprocess</Button>}
      </div>
    </div>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}
