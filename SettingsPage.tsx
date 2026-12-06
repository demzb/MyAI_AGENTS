import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '@/stores/authStore'
import { User, Role, LLMProvider, LLMProviderType, ModelPurpose, PaginatedResponse } from '@/types'
import {
  UserCog,
  Key,
  Shield,
  Database,
  Cpu,
  Save,
  TestTube,
  Trash2,
  Edit,
  Plus,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle,
  XCircle,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'
import { Select } from '@/components/Select'
import { Textarea } from '@/components/Input'
import { TabPanel } from '@/components/TabPanel'

const userSchema = z.object({
  email: z.string().email('Invalid email'),
  full_name: z.string().min(1, 'Name is required'),
  role_id: z.string().optional(),
  department: z.string().optional(),
  position: z.string().optional(),
  is_active: z.boolean().default(true),
})

const roleSchema = z.object({
  name: z.string().min(1, 'Role name is required'),
  description: z.string().optional(),
  permissions: z.record(z.array(z.string())).optional(),
})

const llmProviderSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  provider_type: z.nativeEnum(LLMProviderType),
  api_base_url: z.string().url('Invalid URL').optional().or(z.literal('')),
  api_key: z.string().optional(),
  models: z.array(z.object({
    id: z.string(),
    purpose: z.nativeEnum(ModelPurpose),
    max_tokens: z.number().default(4096),
  })).default([]),
  is_primary: z.boolean().default(false),
  is_fallback: z.boolean().default(false),
  timeout_seconds: z.number().default(60),
  max_retries: z.number().default(3),
})

type UserForm = z.infer<typeof userSchema>
type RoleForm = z.infer<typeof roleSchema>
type LLMProviderForm = z.infer<typeof llmProviderSchema>

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'llm' | 'system'>('users')
  const [showCreateUserModal, setShowCreateUserModal] = useState(false)
  const [showCreateRoleModal, setShowCreateRoleModal] = useState(false)
  const [showCreateLLMModal, setShowCreateLLMModal] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [editingRole, setEditingRole] = useState<Role | null>(null)
  const [editingProvider, setEditingProvider] = useState<LLMProvider | null>(null)
  const [testingProvider, setTestingProvider] = useState<string | null>(null)
  const queryClient = useQueryClient()

  // Users
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['users-settings'],
    queryFn: async () => {
      const response = await api.get('/users', { params: { page_size: 100 } })
      return response.data as PaginatedResponse<User>
    },
  })

  // Roles
  const { data: rolesData } = useQuery({
    queryKey: ['roles-settings'],
    queryFn: async () => {
      const response = await api.get('/users/roles')
      return response.data as Role[]
    },
  })

  // LLM Providers
  const { data: providersData } = useQuery({
    queryKey: ['llm-providers'],
    queryFn: async () => {
      const response = await api.get('/llm/providers')
      return response.data as LLMProvider[]
    },
  })

  // Mutations
  const createUserMutation = useMutation({
    mutationFn: (data: UserForm) => api.post('/users', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users-settings'] }); toast.success('User created'); setShowCreateUserModal(false); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to create user'),
  })

  const updateUserMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<UserForm> }) => api.patch(`/users/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users-settings'] }); toast.success('User updated'); setEditingUser(null); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update user'),
  })

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users-settings'] }); toast.success('User deleted'); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete user'),
  })

  const createRoleMutation = useMutation({
    mutationFn: (data: RoleForm) => api.post('/users/roles', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['roles-settings'] }); toast.success('Role created'); setShowCreateRoleModal(false); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to create role'),
  })

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<RoleForm> }) => api.patch(`/users/roles/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['roles-settings'] }); toast.success('Role updated'); setEditingRole(null); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update role'),
  })

  const deleteRoleMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/users/roles/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['roles-settings'] }); toast.success('Role deleted'); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete role'),
  })

  const createProviderMutation = useMutation({
    mutationFn: (data: LLMProviderForm) => api.post('/llm/providers', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['llm-providers'] }); toast.success('Provider created'); setShowCreateLLMModal(false); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to create provider'),
  })

  const updateProviderMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LLMProviderForm> }) => api.patch(`/llm/providers/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['llm-providers'] }); toast.success('Provider updated'); setEditingProvider(null); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update provider'),
  })

  const deleteProviderMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/llm/providers/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['llm-providers'] }); toast.success('Provider deleted'); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete provider'),
  })

  const testProviderMutation = useMutation({
    mutationFn: (id: string) => api.post(`/llm/providers/${id}/test`),
    onSuccess: (data) => toast.success(`Health check: ${data.status}`),
    onError: (e: any) => toast.error(e.response?.data?.message || 'Health check failed'),
  })

  const userColumns = [
    { key: 'email', header: 'Email' },
    { key: 'full_name', header: 'Name' },
    { key: 'role_name', header: 'Role' },
    { key: 'department', header: 'Department' },
    { key: 'position', header: 'Position' },
    { key: 'is_active', header: 'Status', render: (u: User) => <span className={clsx('badge', u.is_active ? 'badge-success' : 'badge-error')}>{u.is_active ? 'Active' : 'Inactive'}</span> },
    { key: 'last_login', header: 'Last Login', render: (u: User) => u.last_login ? new Date(u.last_login).toLocaleString() : 'Never' },
    {
      key: 'actions', header: 'Actions', render: (u: User) => (
        <div className="flex items-center gap-2">
          <button onClick={() => { setEditingUser(u); setShowCreateUserModal(true); }} className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100"><Edit className="w-4 h-4" /></button>
          <button onClick={() => handleDeleteUser(u.id)} disabled={deleteUserMutation.isPending} className="p-1.5 rounded-lg text-error-500 hover:bg-error-100"><Trash2 className="w-4 h-4" /></button>
        </div>
      ),
    },
  ]

  const roleColumns = [
    { key: 'name', header: 'Name' },
    { key: 'description', header: 'Description', render: (r: Role) => r.description || '-' },
    { key: 'permissions', header: 'Permissions', render: (r: Role) => <div className="flex flex-wrap gap-1">{Object.keys(r.permissions).map(k => <span key={k} className="badge badge-primary text-xs">{k}</span>)}</div> },
    {
      key: 'actions', header: 'Actions', render: (r: Role) => (
        <div className="flex items-center gap-2">
          <button onClick={() => { setEditingRole(r); setShowCreateRoleModal(true); }} className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100"><Edit className="w-4 h-4" /></button>
          <button onClick={() => handleDeleteRole(r.id)} disabled={deleteRoleMutation.isPending} className="p-1.5 rounded-lg text-error-500 hover:bg-error-100"><Trash2 className="w-4 h-4" /></button>
        </div>
      ),
    },
  ]

  const providerColumns = [
    { key: 'name', header: 'Name' },
    { key: 'provider_type', header: 'Type', render: (p: LLMProvider) => <span className="badge badge-primary">{p.provider_type}</span> },
    { key: 'api_base_url', header: 'Base URL', render: (p: LLMProvider) => p.api_base_url || 'Default' },
    { key: 'models', header: 'Models', render: (p: LLMProvider) => p.models.map((m: any) => <span key={m.id} className="badge badge-gold text-xs mr-1">{m.id} ({m.purpose})</span>) },
    { key: 'is_primary', header: 'Primary', render: (p: LLMProvider) => <span className={clsx('badge', p.is_primary ? 'badge-success' : 'badge-primary')}>{p.is_primary ? 'Yes' : 'No'}</span> },
    { key: 'is_fallback', header: 'Fallback', render: (p: LLMProvider) => <span className={clsx('badge', p.is_fallback ? 'badge-warning' : 'badge-primary')}>{p.is_fallback ? 'Yes' : 'No'}</span> },
    { key: 'is_active', header: 'Active', render: (p: LLMProvider) => <span className={clsx('badge', p.is_active ? 'badge-success' : 'badge-error')}>{p.is_active ? 'Yes' : 'No'}</span> },
    {
      key: 'actions', header: 'Actions', render: (p: LLMProvider) => (
        <div className="flex items-center gap-2">
          <button onClick={() => { setEditingProvider(p); setShowCreateLLMModal(true); }} className="p-1.5 rounded-lg text-navy-500 hover:bg-navy-100"><Edit className="w-4 h-4" /></button>
          <button onClick={() => testProviderMutation.mutate(p.id)} disabled={testingProvider === p.id || testProviderMutation.isPending} className="p-1.5 rounded-lg text-gold-500 hover:bg-gold-100" title="Test Connection">
            {testingProvider === p.id && testProviderMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <TestTube className="w-4 h-4" />}
          </button>
          <button onClick={() => handleDeleteProvider(p.id)} disabled={deleteProviderMutation.isPending} className="p-1.5 rounded-lg text-error-500 hover:bg-error-100"><Trash2 className="w-4 h-4" /></button>
        </div>
      ),
    },
  ]

  const handleDeleteUser = (id: string) => {
    if (window.confirm('Delete this user? This cannot be undone.')) deleteUserMutation.mutate(id)
  }

  const handleDeleteRole = (id: string) => {
    if (window.confirm('Delete this role? This cannot be undone.')) deleteRoleMutation.mutate(id)
  }

  const handleDeleteProvider = (id: string) => {
    if (window.confirm('Delete this LLM provider? This cannot be undone.')) deleteProviderMutation.mutate(id)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Settings</h1>
        <p className="text-navy-600 mt-1">System configuration and administration</p>
      </div>

      <TabPanel activeTab={activeTab} onChange={setActiveTab} tabs={[
        { id: 'users', label: 'Users', icon: UserCog },
        { id: 'roles', label: 'Roles & Permissions', icon: Shield },
        { id: 'llm', label: 'LLM Providers', icon: Cpu },
        { id: 'system', label: 'System', icon: Database },
      ]} />

      {/* Users Tab */}
      <div className="card" role="tabpanel" id="users-panel" aria-labelledby="users-tab" hidden={activeTab !== 'users'}>
        <div className="card-header flex items-center justify-between">
          <h3 className="text-lg font-semibold text-navy-900">User Management</h3>
          <Button onClick={() => { setEditingUser(null); setShowCreateUserModal(true); }} icon={<Plus className="w-4 h-4" />}>Add User</Button>
        </div>
        <div className="card-body p-0">
          <DataTable columns={userColumns} data={usersData?.users || []} isLoading={usersLoading} emptyMessage="No users found" rowKey="id" />
        </div>
      </div>

      {/* Roles Tab */}
      <div className="card" role="tabpanel" id="roles-panel" aria-labelledby="roles-tab" hidden={activeTab !== 'roles'}>
        <div className="card-header flex items-center justify-between">
          <h3 className="text-lg font-semibold text-navy-900">Roles & Permissions</h3>
          <Button onClick={() => { setEditingRole(null); setShowCreateRoleModal(true); }} icon={<Plus className="w-4 h-4" />}>Add Role</Button>
        </div>
        <div className="card-body p-0">
          <DataTable columns={roleColumns} data={rolesData || []} isLoading={false} emptyMessage="No roles found" rowKey="id" />
        </div>
      </div>

      {/* LLM Providers Tab */}
      <div className="card" role="tabpanel" id="llm-panel" aria-labelledby="llm-tab" hidden={activeTab !== 'llm'}>
        <div className="card-header flex items-center justify-between">
          <h3 className="text-lg font-semibold text-navy-900">LLM Providers</h3>
          <Button onClick={() => { setEditingProvider(null); setShowCreateLLMModal(true); }} icon={<Plus className="w-4 h-4" />}>Add Provider</Button>
        </div>
        <div className="card-body p-0">
          <DataTable columns={providerColumns} data={providersData || []} isLoading={false} emptyMessage="No LLM providers configured" rowKey="id" />
        </div>
      </div>

      {/* System Tab */}
      <div className="card" role="tabpanel" id="system-panel" aria-labelledby="system-tab" hidden={activeTab !== 'system'}>
        <div className="card-header">
          <h3 className="text-lg font-semibold text-navy-900">System Information</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 bg-navy-50 rounded-lg">
              <h4 className="font-semibold text-navy-900 mb-2 flex items-center gap-2"><Database className="w-5 h-5 text-gold-500" /> Database</h4>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-navy-500">Status</dt><dd className="text-navy-900 font-medium text-success-500">Connected</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Type</dt><dd className="text-navy-900">PostgreSQL + pgvector</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Version</dt><dd className="text-navy-900">15+</dd></div>
              </dl>
            </div>
            <div className="p-4 bg-navy-50 rounded-lg">
              <h4 className="font-semibold text-navy-900 mb-2 flex items-center gap-2"><Cpu className="w-5 h-5 text-gold-500" /> AI Services</h4>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-navy-500">Providers Configured</dt><dd className="text-navy-900 font-medium">{providersData?.length || 0}</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Primary Provider</dt><dd className="text-navy-900">{providersData?.find(p => p.is_primary)?.name || 'None'}</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Embedding Model</dt><dd className="text-navy-900">sentence-transformers/all-MiniLM-L6-v2</dd></div>
              </dl>
            </div>
            <div className="p-4 bg-navy-50 rounded-lg">
              <h4 className="font-semibold text-navy-900 mb-2 flex items-center gap-2"><Key className="w-5 h-5 text-gold-500" /> Security</h4>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-navy-500">Auth Method</dt><dd className="text-navy-900">JWT (RS256)</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Access Token TTL</dt><dd className="text-navy-900">15 minutes</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Refresh Token TTL</dt><dd className="text-navy-900">7 days</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Password Policy</dt><dd className="text-navy-900">Min 12 chars, complexity required</dd></div>
              </dl>
            </div>
            <div className="p-4 bg-navy-50 rounded-lg">
              <h4 className="font-semibold text-navy-900 mb-2 flex items-center gap-2"><Shield className="w-5 h-5 text-gold-500" /> Audit</h4>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-navy-500">Audit Logging</dt><dd className="text-navy-900">Enabled</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Retention</dt><dd className="text-navy-900">7 years</dd></div>
                <div className="flex justify-between"><dt className="text-navy-500">Compliance</dt><dd className="text-navy-900">ISSAI, COSO, COBIT</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <UserModal
        isOpen={showCreateUserModal || !!editingUser}
        onClose={() => { setShowCreateUserModal(false); setEditingUser(null); }}
        title={editingUser ? 'Edit User' : 'Create User'}
        user={editingUser}
        roles={rolesData || []}
        onSubmit={editingUser ? (data) => updateUserMutation.mutate({ id: editingUser.id, data }) : createUserMutation.mutate}
        isLoading={createUserMutation.isPending || updateUserMutation.isPending}
      />

      <RoleModal
        isOpen={showCreateRoleModal || !!editingRole}
        onClose={() => { setShowCreateRoleModal(false); setEditingRole(null); }}
        title={editingRole ? 'Edit Role' : 'Create Role'}
        role={editingRole}
        onSubmit={editingRole ? (data) => updateRoleMutation.mutate({ id: editingRole.id, data }) : createRoleMutation.mutate}
        isLoading={createRoleMutation.isPending || updateRoleMutation.isPending}
      />

      <LLMProviderModal
        isOpen={showCreateLLMModal || !!editingProvider}
        onClose={() => { setShowCreateLLMModal(false); setEditingProvider(null); }}
        title={editingProvider ? 'Edit LLM Provider' : 'Add LLM Provider'}
        provider={editingProvider}
        onSubmit={editingProvider ? (data) => updateProviderMutation.mutate({ id: editingProvider.id, data }) : createProviderMutation.mutate}
        isLoading={createProviderMutation.isPending || updateProviderMutation.isPending}
      />
    </div>
  )
}

function UserModal({ isOpen, onClose, title, user, roles, onSubmit, isLoading }: any) {
  const { register, handleSubmit, formState: { errors } } = useForm<UserForm>({
    resolver: zodResolver(userSchema),
    defaultValues: { email: '', full_name: '', role_id: '', department: '', position: '', is_active: true, ...user },
  })

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input label="Email" error={errors.email?.message} {...register('email')} disabled={!!user} />
        <Input label="Full Name" error={errors.full_name?.message} {...register('full_name')} />
        <Select label="Role" error={errors.role_id?.message} options={[{ value: '', label: 'Select role' }, ...roles.map(r => ({ value: r.id, label: r.name }))]} {...register('role_id')} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Department" {...register('department')} />
          <Input label="Position" {...register('position')} />
        </div>
        <div className="flex items-center gap-2">
          <input type="checkbox" {...register('is_active')} id="is_active" className="w-4 h-4 rounded border-navy-600 text-gold-500 focus:ring-gold-500" />
          <label htmlFor="is_active" className="text-sm text-navy-600">Active</label>
        </div>
        <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isLoading}>{user ? 'Update' : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function RoleModal({ isOpen, onClose, title, role, onSubmit, isLoading }: any) {
  const { register, handleSubmit, formState: { errors } } = useForm<RoleForm>({
    resolver: zodResolver(roleSchema),
    defaultValues: { name: '', description: '', permissions: {}, ...role },
  })

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="lg">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input label="Role Name" error={errors.name?.message} {...register('name')} disabled={!!role} />
        <Textarea label="Description" {...register('description')} rows={2} />
        <div>
          <label className="label">Permissions (JSON)</label>
          <textarea {...register('permissions', { setValueAs: (v) => JSON.parse(v || '{}'), getValue: (v) => JSON.stringify(v, null, 2) })} rows={8} className="input font-mono text-sm" placeholder='{"audits": ["create", "read"], "findings": ["create", "read", "update"]}' />
          <p className="text-xs text-navy-500 mt-1">Enter permissions as JSON object</p>
        </div>
        <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isLoading}>{role ? 'Update' : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function LLMProviderModal({ isOpen, onClose, title, provider, onSubmit, isLoading }: any) {
  const { register, handleSubmit, watch, formState: { errors } } = useForm<LLMProviderForm>({
    resolver: zodResolver(llmProviderSchema),
    defaultValues: { name: '', provider_type: 'openai', api_base_url: '', api_key: '', models: [], is_primary: false, is_fallback: false, timeout_seconds: 60, max_retries: 3, ...provider },
  })

  const models = watch('models')

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="xl">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-h-[80vh] overflow-y-auto pr-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Provider Name" error={errors.name?.message} {...register('name')} placeholder="Primary OpenAI" />
          <Select label="Provider Type" error={errors.provider_type?.message} options={[
            { value: 'openai', label: 'OpenAI' },
            { value: 'azure', label: 'Azure OpenAI' },
            { value: 'freellm', label: 'FreeLLM' },
            { value: 'ollama', label: 'Ollama' },
            { value: 'custom', label: 'Custom OpenAI-compatible' },
            { value: 'anthropic', label: 'Anthropic' },
            { value: 'google', label: 'Google Vertex AI' },
          ]} {...register('provider_type')} />
        </div>

        <Input label="API Base URL (Optional)" error={errors.api_base_url?.message} {...register('api_base_url')} placeholder="https://api.openai.com/v1" />
        <Input label="API Key" type="password" {...register('api_key')} placeholder={provider ? 'Leave blank to keep current' : 'Enter API key'} />

        <div className="border-t border-navy-200 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-navy-900">Models</h4>
            <Button variant="ghost" size="sm" type="button" onClick={() => register('models').push({ id: '', purpose: 'primary', max_tokens: 4096 })} icon={<Plus className="w-3 h-3" />}>Add Model</Button>
          </div>
          {models.map((model: any, index: number) => (
            <div key={index} className="flex gap-2 p-3 bg-navy-50 rounded-lg">
              <Input label="Model ID" {...register(`models.${index}.id`)} placeholder="gpt-4o" className="flex-1" />
              <Select label="Purpose" options={[
                { value: 'primary', label: 'Primary' },
                { value: 'fast', label: 'Fast' },
                { value: 'fallback', label: 'Fallback' },
                { value: 'embedding', label: 'Embedding' },
                { value: 'reasoning', label: 'Reasoning' },
                { value: 'code', label: 'Code' },
              ]} {...register(`models.${index}.purpose`)} className="w-36" />
              <Input label="Max Tokens" type="number" {...register(`models.${index}.max_tokens`, { valueAsNumber: true })} className="w-32" placeholder="4096" />
              <Button variant="ghost" size="sm" type="button" onClick={() => register('models').remove(index)} className="mt-6" icon={<Trash2 className="w-4 h-4" />} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-navy-200 pt-4">
          <div className="flex items-center gap-2">
            <input type="checkbox" {...register('is_primary')} id="is_primary" className="w-4 h-4 rounded border-navy-600 text-gold-500 focus:ring-gold-500" />
            <label htmlFor="is_primary" className="text-sm text-navy-600">Primary Provider</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" {...register('is_fallback')} id="is_fallback" className="w-4 h-4 rounded border-navy-600 text-gold-500 focus:ring-gold-500" />
            <label htmlFor="is_fallback" className="text-sm text-navy-600">Fallback Provider</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" {...register('is_active', { valueAsBoolean: true })} id="is_active" className="w-4 h-4 rounded border-navy-600 text-gold-500 focus:ring-gold-500" checked={true} />
            <label htmlFor="is_active" className="text-sm text-navy-600">Active</label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input label="Timeout (seconds)" type="number" {...register('timeout_seconds', { valueAsNumber: true })} />
          <Input label="Max Retries" type="number" {...register('max_retries', { valueAsNumber: true })} />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isLoading}>{provider ? 'Update Provider' : 'Add Provider'}</Button>
        </div>
      </form>
    </Modal>
  )
}