import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/stores/authStore'
import { AgentConversation, AgentMessage, AgentTask, AgentType, Audit } from '@/types'
import {
  Bot,
  MessageSquare,
  Plus,
  Search,
  Send,
  Loader2,
  RefreshCw,
  Settings,
  Play,
  Square,
  FileText,
  Eye,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { AgentTypeBadge, TaskStatusBadge } from '@/components/Badges'
import { Modal } from '@/components/Modal'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'
import { Select } from '@/components/Select'
import { AGENT_TYPE_LABELS, AGENT_TYPE_DESCRIPTIONS } from '@/types'

const AGENT_TYPES: { value: AgentType; label: string; description: string }[] = [
  { value: 'planning', label: 'Audit Planning', description: 'Develop risk-based audit plans, engagement letters, and planning memoranda' },
  { value: 'financial', label: 'Financial Analysis', description: 'Analyze financial data, detect anomalies, reconcile records, and identify unusual transactions' },
  { value: 'procurement', label: 'Procurement Audit', description: 'Examine procurement compliance, identify irregularities, review contracts and payments' },
  { value: 'risk', label: 'Risk Assessment', description: 'Identify, assess, and prioritize audit risks with risk heat maps and registers' },
  { value: 'control', label: 'Control Evaluation', description: 'Evaluate design and operating effectiveness of internal controls (COSO framework)' },
  { value: 'evidence', label: 'Evidence Review', description: 'Review, classify, and validate audit evidence with sufficiency assessment' },
  { value: 'report', label: 'Report Writing', description: 'Generate professional audit reports following government standards' },
  { value: 'followup', label: 'Follow-up', description: 'Track implementation of recommendations and verify corrective actions' },
  { value: 'cisa', label: 'CISA Advisory', description: 'Provide IS audit expertise, CISA guidance, and IT governance advice' },
]

export function AgentsPage() {
  const [activeTab, setActiveTab] = useState<'workspace' | 'tasks' | 'history'>('workspace')
  const [selectedAudit, setSelectedAudit] = useState<string>('')
  const [selectedAgent, setSelectedAgent] = useState<AgentType>('financial')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [newChatTitle, setNewChatTitle] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [showNewChat, setShowNewChat] = useState(false)
  const [selectedTaskOutput, setSelectedTaskOutput] = useState<AgentTask | null>(null)
  const queryClient = useQueryClient()

  const { data: auditsData } = useQuery({
    queryKey: ['audits-for-agent'],
    queryFn: async () => {
      const response = await api.get('/audits', { params: { page_size: 100 } })
      return response.data.audits as Audit[]
    },
  })

  useEffect(() => {
    if (!selectedAudit && auditsData?.length) {
      setSelectedAudit(auditsData[0].id)
    }
  }, [auditsData, selectedAudit])

  const { data: conversationsData, isLoading: conversationsLoading } = useQuery({
    queryKey: ['agent-conversations', selectedAudit],
    queryFn: async () => {
      if (!selectedAudit) return []
      const response = await api.get('/agents/conversations', { params: { audit_id: selectedAudit } })
      return response.data as AgentConversation[]
    },
    enabled: !!selectedAudit && activeTab === 'history',
  })

  const { data: tasksData, isLoading: tasksLoading } = useQuery({
    queryKey: ['agent-tasks', selectedAudit],
    queryFn: async () => {
      if (!selectedAudit) return []
      const response = await api.get('/agents/tasks', { params: { audit_id: selectedAudit } })
      return response.data as AgentTask[]
    },
    enabled: !!selectedAudit && activeTab === 'tasks',
    refetchInterval: 5000,
  })

  const { data: messagesData } = useQuery({
    queryKey: ['agent-messages', conversationId],
    queryFn: async () => {
      if (!conversationId) return []
      const response = await api.get(`/agents/conversations/${conversationId}/messages`)
      return response.data as AgentMessage[]
    },
    enabled: !!conversationId && activeTab === 'workspace',
    refetchInterval: 2000,
  })

  useEffect(() => {
    if (messagesData) {
      setMessages(messagesData)
    }
  }, [messagesData])

  const createConversationMutation = useMutation({
    mutationFn: async (data: { audit_id: string; agent_type: AgentType; title?: string }) => {
      const response = await api.post('/agents/conversations', data)
      return response.data as AgentConversation
    },
    onSuccess: (data) => {
      setConversationId(data.id)
      setMessages([])
      setNewChatTitle('')
      setShowNewChat(false)
      toast.success('Conversation started')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to start conversation')
    },
  })

  const sendMessageMutation = useMutation({
    mutationFn: async (data: { conversation_id: string; content: string }) => {
      setIsStreaming(true)
      const response = await api.post(`/agents/conversations/${data.conversation_id}/messages`, { content: data.content })
      return response.data
    },
    onSuccess: () => {
      setNewMessage('')
      setIsStreaming(false)
      queryClient.invalidateQueries({ queryKey: ['agent-messages', conversationId] })
    },
    onError: (error: any) => {
      setIsStreaming(false)
      toast.error(error.response?.data?.message || 'Failed to send message')
    },
  })

  const runTaskMutation = useMutation({
    mutationFn: async (data: { audit_id: string; agent_type: AgentType; task_type: string; input_data: Record<string, any> }) => {
      const response = await api.post('/agents/tasks', data)
      return response.data
    },
    onSuccess: () => {
      toast.success('Task completed')
      queryClient.invalidateQueries({ queryKey: ['agent-tasks', selectedAudit] })
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to start task')
    },
  })

  const cancelTaskMutation = useMutation({
    mutationFn: async (taskId: string) => {
      await api.post(`/agents/tasks/${taskId}/cancel`)
    },
    onSuccess: () => {
      toast.success('Task cancelled')
      queryClient.invalidateQueries({ queryKey: ['agent-tasks', selectedAudit] })
    },
  })

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessage.trim() || !conversationId || isStreaming) return
    sendMessageMutation.mutate({ conversation_id: conversationId, content: newMessage })
  }

  const handleNewConversation = () => {
    if (!selectedAudit) {
      toast.error('Please select an audit first')
      return
    }
    createConversationMutation.mutate({
      audit_id: selectedAudit,
      agent_type: selectedAgent,
      title: newChatTitle.trim() || `${AGENT_TYPE_LABELS[selectedAgent]} - ${new Date().toLocaleDateString()}`,
    })
  }

  const handleRunTask = (taskType: string, inputData: Record<string, any>) => {
    if (!selectedAudit) {
      toast.error('Please select an audit first')
      return
    }
    runTaskMutation.mutate({
      audit_id: selectedAudit,
      agent_type: selectedAgent,
      task_type: taskType,
      input_data: inputData,
    })
  }

  const formatContent = (content: string) => {
    return content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code class="bg-navy-100 px-1 rounded">$1</code>')
      .replace(/\n/g, '<br />')
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 flex items-center gap-2">
            <Bot className="w-7 h-7 text-gold-500" />
            AI Agents Workspace
          </h1>
          <p className="text-navy-600 mt-1">Collaborate with specialized audit agents</p>
        </div>
      </div>

      {/* Audit & Agent Selection */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col sm:flex-row gap-4 items-end">
            <Select
              label="Select Audit"
              value={selectedAudit}
              onChange={(e) => { setSelectedAudit(e.target.value); setConversationId(null); setMessages([]); }}
              options={[{ value: '', label: 'Select an audit...' }, ...(auditsData?.map(a => ({ value: a.id, label: `${a.audit_number}: ${a.title}` })) || [])]}
              className="w-full sm:w-64"
            />
            <Select
              label="Select Agent"
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value as AgentType)}
              options={AGENT_TYPES.map(a => ({ value: a.value, label: a.label }))}
              className="w-full sm:w-56"
            />
            {activeTab === 'workspace' && (
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => setShowNewChat(true)} icon={<Plus className="w-4 h-4" />}>
                  New Conversation
                </Button>
              </div>
            )}
          </div>

          <div className="mt-4 p-4 bg-navy-50 rounded-lg">
            <p className="text-sm text-navy-700">{AGENT_TYPE_DESCRIPTIONS[selectedAgent]}</p>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="card">
        <div className="border-b border-navy-200">
          <nav className="flex gap-1 px-6" role="tablist">
            {[
              { id: 'workspace', label: 'Chat Workspace', icon: MessageSquare },
              { id: 'tasks', label: 'Agent Tasks', icon: Settings },
              { id: 'history', label: 'Conversation History', icon: MessageSquare },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={clsx('tab flex items-center gap-2', activeTab === tab.id && 'tab-active')}
              >
                <tab.icon className="w-4 h-4" /> {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {activeTab === 'workspace' && (
          <div className="card-body p-0 h-[600px] flex flex-col">
            {!conversationId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
                <Bot className="w-16 h-16 text-navy-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-navy-900 mb-2">Start a Conversation</h3>
                <p className="text-navy-600 mb-6">Select an audit and agent, then click "Start New Conversation" to begin</p>
                <Button onClick={handleNewConversation} disabled={!selectedAudit || createConversationMutation.isPending} isLoading={createConversationMutation.isPending} size="lg" icon={<MessageSquare className="w-5 h-5" />}>
                  Start New Conversation
                </Button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-6 space-y-6" role="log" aria-live="polite">
                  {messages.map((message) => (
                    <div key={message.id} className={clsx('flex gap-3', message.role === 'user' && 'flex-row-reverse')}>
                      <div className={clsx('flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center', message.role === 'user' ? 'bg-gold-100 text-gold-700' : 'bg-navy-100 text-navy-700')}>
                        {message.role === 'user' ? 'U' : <Bot className="w-5 h-5" />}
                      </div>
                      <div className={clsx('max-w-3xl', message.role === 'user' ? 'text-right' : '')}>
                        <div className={clsx('inline-block px-4 py-2 rounded-2xl text-left', message.role === 'user' ? 'bg-gold-500 text-navy-900' : 'bg-white border border-navy-200 text-navy-900')}>
                          <div dangerouslySetInnerHTML={{ __html: formatContent(message.content) }} />
                        </div>
                        {message.tool_calls?.length > 0 && (
                          <div className="mt-2 text-xs text-navy-500">
                            Tools: {message.tool_calls.map(t => t.name).join(', ')}
                          </div>
                        )}
                        <div className="mt-1 text-xs text-navy-400">{new Date(message.created_at).toLocaleTimeString()}</div>
                      </div>
                    </div>
                  ))}
                  {isStreaming && (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-navy-100 flex items-center justify-center">
                        <Bot className="w-5 h-5 text-navy-700" />
                      </div>
                      <div className="bg-white border border-navy-200 rounded-2xl px-4 py-2">
                        <div className="flex items-center gap-2 text-navy-500">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Agent is thinking...</span>
                        </div>
                      </div>
                    </div>
                  )}
                  {messages.length === 0 && !isStreaming && (
                    <div className="text-center text-navy-500 py-12">
                      <MessageSquare className="w-12 h-12 mx-auto mb-4 text-navy-300" />
                      <p>No messages yet. Ask the {AGENT_TYPE_LABELS[selectedAgent]} agent a question below!</p>
                    </div>
                  )}
                </div>

                <div className="border-t border-navy-200 p-4">
                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <textarea
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSendMessage(e)
                        }
                      }}
                      placeholder="Ask the agent a question or give it a task..."
                      rows={1}
                      className="flex-1 input resize-none"
                      disabled={isStreaming}
                    />
                    <Button type="submit" isLoading={isStreaming} disabled={!newMessage.trim() || isStreaming} icon={<Send className="w-4 h-4" />}>
                      Send
                    </Button>
                  </form>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="card-body">
            {!selectedAudit ? (
              <div className="text-center py-12 text-navy-500">
                <Settings className="w-12 h-12 mx-auto mb-4 text-navy-300" />
                <p>Select an audit to view and run agent tasks</p>
              </div>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => handleRunTask('comprehensive_analysis', {})} icon={<Play className="w-4 h-4" />}>
                    Run Comprehensive Analysis
                  </Button>
                  <Button variant="gold" onClick={() => handleRunTask('anomaly_detection', {})} icon={<Search className="w-4 h-4" />}>
                    Run Anomaly Detection
                  </Button>
                  <Button variant="secondary" onClick={() => handleRunTask('report_generation', {})} icon={<FileText className="w-4 h-4" />}>
                    Generate Report Section
                  </Button>
                </div>
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Agent</th>
                        <th>Task Type</th>
                        <th>Status</th>
                        <th>Progress</th>
                        <th>Started</th>
                        <th>Completed</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tasksData?.map((task) => (
                        <tr key={task.id}>
                          <td><AgentTypeBadge type={task.agent_type} /></td>
                          <td>{task.task_type.replace('_', ' ')}</td>
                          <td><TaskStatusBadge status={task.status} /></td>
                          <td>
                            <div className="w-24">
                              <div className="h-2 bg-navy-200 rounded-full overflow-hidden">
                                <div className="h-full bg-gold-500 rounded-full transition-all" style={{ width: `${task.progress}%` }} />
                              </div>
                              <span className="text-xs text-navy-500">{task.progress}%</span>
                            </div>
                          </td>
                          <td>{task.started_at ? new Date(task.started_at).toLocaleString() : '-'}</td>
                          <td>{task.completed_at ? new Date(task.completed_at).toLocaleString() : '-'}</td>
                          <td>
                            <div className="flex items-center gap-1">
                              {task.status === 'running' && (
                                <Button variant="ghost" size="sm" onClick={() => cancelTaskMutation.mutate(task.id)} icon={<Square className="w-3 h-3" />}>Cancel</Button>
                              )}
                              {task.status === 'failed' && (
                                <Button variant="ghost" size="sm" onClick={() => handleRunTask(task.task_type, task.input_data)} icon={<RefreshCw className="w-3 h-3" />}>Retry</Button>
                              )}
                              {task.output_data && (
                                <Button variant="ghost" size="sm" onClick={() => setSelectedTaskOutput(task)} icon={<Eye className="w-3 h-3" />}>View</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {(!tasksData?.length || tasksLoading) && (
                        <tr>
                          <td colSpan={7} className="text-center py-8 text-navy-500">
                            {tasksLoading ? 'Loading...' : 'No tasks found'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="card-body">
            {!selectedAudit ? (
              <div className="text-center py-12 text-navy-500">
                <MessageSquare className="w-12 h-12 mx-auto mb-4 text-navy-300" />
                <p>Select an audit to view conversation history</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Agent</th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Messages</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conversationsData?.map((conv) => (
                      <tr key={conv.id}>
                        <td><AgentTypeBadge type={conv.agent_type} /></td>
                        <td>{conv.title || 'Untitled'}</td>
                        <td><span className={clsx('badge', conv.status === 'active' ? 'badge-info' : 'badge-primary')}>{conv.status}</span></td>
                        <td>{conv.messages?.length || 0}</td>
                        <td>{new Date(conv.created_at).toLocaleDateString()}</td>
                        <td>
                          <Button variant="ghost" size="sm" onClick={() => { setConversationId(conv.id); setActiveTab('workspace'); }} icon={<MessageSquare className="w-3 h-3" />}>Open</Button>
                        </td>
                      </tr>
                    ))}
                    {(!conversationsData?.length || conversationsLoading) && (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-navy-500">
                          {conversationsLoading ? 'Loading...' : 'No conversations yet'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      <Modal isOpen={showNewChat} onClose={() => setShowNewChat(false)} title="Start New Conversation" size="md">
        <div className="space-y-4">
          <p className="text-navy-600">This will create a new conversation with the <strong>{AGENT_TYPE_LABELS[selectedAgent]}</strong> agent for the selected audit.</p>
          <Input
            label="Conversation Title (Optional)"
            value={newChatTitle}
            onChange={(e) => setNewChatTitle(e.target.value)}
            placeholder="e.g., Q3 Financial Analysis Review"
          />
          <div className="flex justify-end gap-3 pt-4 border-t border-navy-200">
            <Button variant="secondary" onClick={() => setShowNewChat(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleNewConversation} disabled={createConversationMutation.isPending} isLoading={createConversationMutation.isPending}>
              Start Conversation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Task Output Modal */}
      <Modal
        isOpen={!!selectedTaskOutput}
        onClose={() => setSelectedTaskOutput(null)}
        title={`Task Output: ${selectedTaskOutput?.task_type.replace('_', ' ') || ''}`}
        size="lg"
      >
        {selectedTaskOutput && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <AgentTypeBadge type={selectedTaskOutput.agent_type} />
              <TaskStatusBadge status={selectedTaskOutput.status} />
            </div>
            <pre className="bg-navy-50 p-4 rounded-lg text-sm text-navy-800 overflow-auto max-h-96 whitespace-pre-wrap">
              {JSON.stringify(selectedTaskOutput.output_data, null, 2)}
            </pre>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedTaskOutput(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
