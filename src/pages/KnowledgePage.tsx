import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/stores/authStore'
import { KnowledgeDocument, KnowledgeDocumentType, KnowledgeDocumentStatus, KnowledgeSearchResult, PaginatedResponse } from '@/types'
import {
  Upload,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  RefreshCw,
  BookOpen,
  Brain,
  FileText,
  ExternalLink,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { Button } from '@/components/Button'
import { Input, Textarea } from '@/components/Input'
import { Select } from '@/components/Select'

const KNOWLEDGE_TYPE_OPTIONS = [
  { value: 'legislation', label: 'Legislation' },
  { value: 'regulation', label: 'Regulation' },
  { value: 'standard', label: 'Standard' },
  { value: 'manual', label: 'Manual' },
  { value: 'circular', label: 'Circular' },
  { value: 'policy', label: 'Policy' },
  { value: 'cisa_material', label: 'CISA Material' },
  { value: 'guidance', label: 'Guidance' },
  { value: 'template', label: 'Template' },
  { value: 'other', label: 'Other' },
]

const KNOWLEDGE_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'draft', label: 'Draft' },
]

export function KnowledgePage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<KnowledgeDocumentType | ''>('')
  const [statusFilter, setStatusFilter] = useState<KnowledgeDocumentStatus | ''>('')
  const [jurisdictionFilter, setJurisdictionFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [activeTab, setActiveTab] = useState<'browse' | 'search'>('browse')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedDocument, setSelectedDocument] = useState<KnowledgeDocument | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const queryClient = useQueryClient()

  const { data: documentsResponse, isLoading } = useQuery({
    queryKey: ['knowledge-documents', page, pageSize, search, typeFilter, statusFilter, jurisdictionFilter, tagFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (typeFilter) params.append('document_type', typeFilter)
      if (statusFilter) params.append('status', statusFilter)
      if (jurisdictionFilter) params.append('jurisdiction', jurisdictionFilter)
      if (tagFilter) params.append('tag', tagFilter)

      const response = await api.get(`/knowledge?${params.toString()}`)
      return response.data as PaginatedResponse<KnowledgeDocument>
    },
    enabled: activeTab === 'browse',
  })

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<KnowledgeSearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)

  const handleSearch = async () => {
    if (!searchQuery.trim()) return
    setSearchLoading(true)
    try {
      const response = await api.post('/knowledge/search', {
        query: searchQuery,
        limit: 20,
        similarity_threshold: 0.5,
      })
      setSearchResults(response.data.results)
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Search failed')
    } finally {
      setSearchLoading(false)
    }
  }

  const reprocessMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/knowledge/${id}/reprocess`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] })
      toast.success('Document queued for reprocessing')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to reprocess')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/knowledge/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] })
      toast.success('Document deleted successfully')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete')
    },
  })

  const handleDownload = async (doc: KnowledgeDocument) => {
    try {
      const res = await api.get(`/knowledge/${doc.id}/download`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `${doc.title}.txt`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download knowledge document')
    }
  }

  const columns = [
    { key: 'title', header: 'Title', className: 'max-w-xs truncate' },
    {
      key: 'document_type',
      header: 'Type',
      render: (doc: KnowledgeDocument) => <span className="badge badge-primary">{doc.document_type}</span>,
    },
    { key: 'jurisdiction', header: 'Jurisdiction' },
    { key: 'version', header: 'Version' },
    {
      key: 'status',
      header: 'Status',
      render: (doc: KnowledgeDocument) => (
        <span className={clsx('badge', {
          'badge-success': doc.status === 'active',
          'badge-primary': doc.status === 'archived',
          'badge-warning': doc.status === 'superseded',
          'badge-info': doc.status === 'draft',
        })}>{doc.status}</span>
      ),
    },
    { key: 'tags', header: 'Tags', render: (doc: KnowledgeDocument) => doc.tags.slice(0, 3).map(t => <span key={t} className="badge badge-primary mr-1 text-xs">{t}</span>) },
    { key: 'effective_date', header: 'Effective', render: (doc: KnowledgeDocument) => doc.effective_date ? new Date(doc.effective_date).toLocaleDateString() : '-' },
    { key: 'uploaded_by_name', header: 'Uploaded By' },
    { key: 'created_at', header: 'Created', render: (doc: KnowledgeDocument) => new Date(doc.created_at).toLocaleDateString() },
    {
      key: 'actions',
      header: 'Actions',
      render: (doc: KnowledgeDocument) => (
        <div className="flex items-center gap-2">
          <button onClick={() => { setSelectedDocument(doc); setShowDetailModal(true); }} className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100" aria-label="View document"><FileText className="w-4 h-4" /></button>
          {doc.file_path && <button onClick={() => handleDownload(doc)} className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100" aria-label="Download document"><ExternalLink className="w-4 h-4" /></button>}
          <button onClick={() => reprocessMutation.mutate(doc.id)} disabled={reprocessMutation.isPending} className="p-1.5 rounded-lg text-gold-500 hover:bg-gold-100" aria-label="Reprocess"><RefreshCw className="w-4 h-4" /></button>
          <button onClick={() => handleDelete(doc.id)} disabled={deleteMutation.isPending} className="p-1.5 rounded-lg text-error-500 hover:bg-error-100" aria-label="Delete"><Trash2 className="w-4 h-4" /></button>
        </div>
      ),
    },
  ]

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this knowledge document?')) {
      deleteMutation.mutate(id)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Knowledge Base</h1>
          <p className="text-navy-600 mt-1">Government legislation, regulations, standards, and audit guidance</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)} icon={<Upload className="w-4 h-4" />}>
          Add Document
        </Button>
      </div>

      {/* Tab Navigation */}
      <div className="card">
        <div className="border-b border-navy-200">
          <nav className="flex gap-1 px-6" role="tablist">
            <button
              role="tab"
              aria-selected={activeTab === 'browse'}
              onClick={() => setActiveTab('browse')}
              className={clsx('tab flex items-center', activeTab === 'browse' && 'tab-active')}
            >
              <BookOpen className="w-4 h-4 mr-2" /> Browse Documents
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'search'}
              onClick={() => setActiveTab('search')}
              className={clsx('tab flex items-center', activeTab === 'search' && 'tab-active')}
            >
              <Brain className="w-4 h-4 mr-2" /> AI Search (RAG)
            </button>
          </nav>
        </div>

        {activeTab === 'browse' && (
          <div className="card-body pt-4">
            {/* Filters */}
            <div className="pb-4 border-b border-navy-200 mb-4">
              <div className="flex flex-col sm:flex-row gap-4 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-navy-400" />
                  <input type="text" placeholder="Search documents..." value={search} onChange={(e) => setSearch(e.target.value)} className="input pl-10" />
                </div>
                <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as KnowledgeDocumentType | '')} options={[{ value: '', label: 'All Types' }, ...KNOWLEDGE_TYPE_OPTIONS]} className="w-full sm:w-40" />
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as KnowledgeDocumentStatus | '')} options={[{ value: '', label: 'All Statuses' }, ...KNOWLEDGE_STATUS_OPTIONS]} className="w-full sm:w-40" />
                <Input placeholder="Jurisdiction" value={jurisdictionFilter} onChange={(e) => setJurisdictionFilter(e.target.value)} className="w-full sm:w-40" />
                <Input placeholder="Tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="w-full sm:w-36" />
                <Select value={pageSize.toString()} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} options={[{ value: '10', label: '10' }, { value: '20', label: '20' }, { value: '50', label: '50' }, { value: '100', label: '100' }]} className="w-full sm:w-36" />
              </div>
            </div>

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
        )}

        {activeTab === 'search' && (
          <div className="card-body">
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="text-center">
                <Brain className="w-12 h-12 text-gold-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-navy-900">Ask the Knowledge Base</h3>
                <p className="text-navy-600 mt-1">Search across all legislation, regulations, standards, and guidance using natural language</p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="e.g., What are the procurement thresholds in the Public Finance Act?"
                  className="flex-1 input text-lg"
                />
                <Button onClick={handleSearch} isLoading={searchLoading} size="lg" icon={<Search className="w-5 h-5" />}>
                  Search
                </Button>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-sm font-semibold text-navy-700">{searchResults.length} result(s) found</h4>
                  {searchResults.map((result) => (
                    <div key={result.chunk_id} className="card p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className="badge badge-primary">{result.document_type}</span>
                            <span className="text-sm text-navy-500 font-medium">{result.document_title}</span>
                            {result.section_reference && <span className="badge badge-gold">§ {result.section_reference}</span>}
                            {result.page_number && <span className="badge badge-primary">p. {result.page_number}</span>}
                            <span className="badge badge-success ml-auto">{(result.similarity_score * 100).toFixed(0)}% match</span>
                          </div>
                          <p className="text-navy-700 whitespace-pre-wrap">{result.content.substring(0, 500)}{result.content.length > 500 ? '...' : ''}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {searchQuery && searchResults.length === 0 && !searchLoading && (
                <div className="text-center py-12">
                  <Search className="w-12 h-12 text-navy-300 mx-auto mb-4" />
                  <p className="text-navy-600">No results found for "{searchQuery}"</p>
                  <p className="text-sm text-navy-500 mt-1">Try different keywords or check spelling</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Add Knowledge Document" size="lg">
        <KnowledgeUploadForm
          onClose={() => {
            setShowCreateModal(false)
            queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] })
          }}
        />
      </Modal>

      {/* Detail Modal */}
      {showDetailModal && selectedDocument && (
        <Modal isOpen={showDetailModal} onClose={() => setShowDetailModal(false)} title={selectedDocument.title} size="xl">
          <KnowledgeDetail
            document={selectedDocument}
            onReprocess={() => reprocessMutation.mutate(selectedDocument.id)}
            onDownload={() => handleDownload(selectedDocument)}
          />
        </Modal>
      )}
    </div>
  )
}

function KnowledgeUploadForm({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [documentType, setDocumentType] = useState<KnowledgeDocumentType>('legislation')
  const [jurisdiction, setJurisdiction] = useState('')
  const [effectiveDate, setEffectiveDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [version, setVersion] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [tags, setTags] = useState('')
  const [uploading, setUploading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file || !title) return

    setUploading(true)
    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', title)
    formData.append('description', description)
    formData.append('document_type', documentType)
    formData.append('jurisdiction', jurisdiction)
    formData.append('effective_date', effectiveDate)
    formData.append('expiry_date', expiryDate)
    formData.append('version', version)
    formData.append('source_url', sourceUrl)
    formData.append('tags', tags)

    try {
      await api.post('/knowledge/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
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
        <label className="label">Document File</label>
        <input type="file" accept=".pdf,.docx,.xlsx,.csv,.txt" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} className="input" required />
        {file && <p className="text-sm text-navy-500 mt-1">{file.name}</p>}
      </div>
      <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Public Finance Act 2014" required />
      <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Brief description of the document" />
      <Select label="Document Type" value={documentType} onChange={(e) => setDocumentType(e.target.value as KnowledgeDocumentType)} options={KNOWLEDGE_TYPE_OPTIONS} required />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input label="Jurisdiction" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} placeholder="National / Ministry of Finance" />
        <Input label="Version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input label="Effective Date" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
        <Input label="Expiry Date" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
      </div>
      <Input label="Source URL" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://gov.gm/legislation/pfa2014" />
      <Input label="Tags (comma-separated)" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="procurement, thresholds, competitive bidding" />
      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" isLoading={uploading} disabled={!file || !title}>Upload</Button>
      </div>
    </form>
  )
}

function KnowledgeDetail({
  document,
  onReprocess,
  onDownload,
}: {
  document: KnowledgeDocument
  onReprocess: () => void
  onDownload: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="text-sm text-navy-500">Type</p>
          <span className="badge badge-primary">{document.document_type}</span>
        </div>
        <div>
          <p className="text-sm text-navy-500">Jurisdiction</p>
          <p className="text-navy-900">{document.jurisdiction || 'Not specified'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Version</p>
          <p className="text-navy-900">{document.version || 'Not specified'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Status</p>
          <span className={clsx('badge', {
            'badge-success': document.status === 'active',
            'badge-primary': document.status === 'archived',
            'badge-warning': document.status === 'superseded',
            'badge-info': document.status === 'draft',
          })}>{document.status}</span>
        </div>
        <div>
          <p className="text-sm text-navy-500">Effective Date</p>
          <p className="text-navy-900">{document.effective_date ? new Date(document.effective_date).toLocaleDateString() : 'Not set'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Expiry Date</p>
          <p className="text-navy-900">{document.expiry_date ? new Date(document.expiry_date).toLocaleDateString() : 'Not set'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Uploaded By</p>
          <p className="text-navy-900">{document.uploaded_by_name || 'Unknown'}</p>
        </div>
        <div>
          <p className="text-sm text-navy-500">Created</p>
          <p className="text-navy-900">{new Date(document.created_at).toLocaleString()}</p>
        </div>
        {document.source_url && (
          <div>
            <p className="text-sm text-navy-500">Source</p>
            <a href={document.source_url} target="_blank" rel="noreferrer" className="text-gold-600 hover:text-gold-700 text-sm truncate block">{document.source_url}</a>
          </div>
        )}
      </div>

      {document.tags.length > 0 && (
        <div>
          <p className="text-sm text-navy-500">Tags</p>
          <div className="flex flex-wrap gap-2 mt-1">
            {document.tags.map((tag) => <span key={tag} className="badge badge-primary">{tag}</span>)}
          </div>
        </div>
      )}

      {document.description && (
        <div>
          <p className="text-sm text-navy-500">Description</p>
          <p className="text-navy-900">{document.description}</p>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
        {document.file_path && <Button variant="secondary" onClick={onDownload} icon={<ExternalLink className="w-4 h-4" />}>Download</Button>}
        <Button variant="gold" onClick={onReprocess} icon={<RefreshCw className="w-4 h-4" />}>Reprocess</Button>
      </div>
    </div>
  )
}
