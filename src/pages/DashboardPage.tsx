import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  FolderOpen,
  CheckCircle,
  Clock,
  AlertTriangle,
  TrendingUp,
  Target,
  Brain,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import { api } from '@/stores/authStore'
import { clsx } from 'clsx'
import { DashboardMetrics, Audit, Finding, AIActivity } from '@/types'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts'

const COLORS = ['#0B1D3A', '#1A3C5E', '#D4A843', '#E8C56D', '#2E7D32', '#F57F17', '#C62828', '#1565C0']

interface StatCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  trend?: { value: number; label: string; positive: boolean }
  bgColor: string
}

function StatCard({ title, value, icon, trend, bgColor }: StatCardProps) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-navy-600">{title}</p>
            <p className="text-3xl font-bold text-navy-900 mt-1">{value}</p>
            {trend && (
              <div className="flex items-center gap-1 mt-2">
                {trend.positive ? (
                  <ArrowUpRight className="w-4 h-4 text-success-500" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 text-error-500" />
                )}
                <span className={clsx('text-sm font-medium', trend.positive ? 'text-success-500' : 'text-error-500')}>
                  {trend.value}% {trend.label}
                </span>
              </div>
            )}
          </div>
          <div className={clsx('p-3 rounded-xl', bgColor)}>
            {icon}
          </div>
        </div>
      </div>
    </div>
  )
}

function ChartCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h3 className="text-lg font-semibold text-navy-900">{title}</h3>
        {action}
      </div>
      <div className="card-body h-64">
        {children}
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: async () => {
      const response = await api.get('/dashboard/metrics')
      return response.data as DashboardMetrics
    },
  })

  const { data: recentAudits, isLoading: auditsLoading } = useQuery({
    queryKey: ['recent-audits'],
    queryFn: async () => {
      const response = await api.get('/audits', { params: { page_size: 5, page: 1 } })
      return response.data as { audits: Audit[]; total: number }
    },
  })

  const { data: recentFindings, isLoading: findingsLoading } = useQuery({
    queryKey: ['recent-findings'],
    queryFn: async () => {
      const response = await api.get('/findings', { params: { page_size: 5, page: 1, status: 'open' } })
      return response.data as { findings: Finding[]; total: number }
    },
  })

  const { data: aiActivities, isLoading: activitiesLoading } = useQuery({
    queryKey: ['ai-activities'],
    queryFn: async () => {
      const response = await api.get('/dashboard/ai-activities', { params: { limit: 10 } })
      return response.data as AIActivity[]
    },
  })

  const auditTrendData = [
    { month: 'Jan', planned: 12, inProgress: 8, completed: 5 },
    { month: 'Feb', planned: 15, inProgress: 10, completed: 7 },
    { month: 'Mar', planned: 18, inProgress: 12, completed: 9 },
    { month: 'Apr', planned: 20, inProgress: 14, completed: 12 },
    { month: 'May', planned: 22, inProgress: 16, completed: 14 },
    { month: 'Jun', planned: 25, inProgress: 18, completed: 16 },
  ]

  const findingsByCategory = [
    { name: 'Financial', value: 45, color: COLORS[0] },
    { name: 'Procurement', value: 32, color: COLORS[2] },
    { name: 'Compliance', value: 28, color: COLORS[1] },
    { name: 'Control', value: 22, color: COLORS[4] },
    { name: 'IT', value: 18, color: COLORS[5] },
    { name: 'Other', value: 15, color: COLORS[3] },
  ]

  const aiActivityData = [
    { name: 'Financial', completed: 45, running: 5 },
    { name: 'Procurement', completed: 32, running: 3 },
    { name: 'Risk', completed: 28, running: 2 },
    { name: 'Control', completed: 22, running: 4 },
    { name: 'Evidence', completed: 18, running: 1 },
    { name: 'Report', completed: 15, running: 2 },
  ]

  if (metricsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card"><div className="card-body"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-text mt-4 w-1/2" /></div></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card"><div className="card-body h-64"><div className="skeleton h-full" /></div></div>
          <div className="card"><div className="card-body h-64"><div className="skeleton h-full" /></div></div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Dashboard</h1>
          <p className="text-navy-600 mt-1">Overview of your audit portfolio and AI activities</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="badge badge-gold">Last updated: Just now</span>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Audits"
          value={metrics?.total_audits || 0}
          icon={<FolderOpen className="w-8 h-8 text-navy-900" />}
          trend={{ value: 12, label: 'vs last month', positive: true }}
          bgColor="bg-navy-100"
        />
        <StatCard
          title="Completed Audits"
          value={metrics?.completed_audits || 0}
          icon={<CheckCircle className="w-8 h-8 text-success-500" />}
          trend={{ value: 8, label: 'vs last month', positive: true }}
          bgColor="bg-success-100"
        />
        <StatCard
          title="Ongoing Audits"
          value={metrics?.ongoing_audits || 0}
          icon={<Clock className="w-8 h-8 text-gold-500" />}
          trend={{ value: 3, label: 'vs last month', positive: false }}
          bgColor="bg-gold-100"
        />
        <StatCard
          title="Outstanding Findings"
          value={metrics?.outstanding_findings || 0}
          icon={<AlertTriangle className="w-8 h-8 text-error-500" />}
          trend={{ value: 5, label: 'vs last month', positive: false }}
          bgColor="bg-error-100"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="High Risk Findings"
          value={metrics?.high_risk_findings || 0}
          icon={<Target className="w-8 h-8 text-error-500" />}
          bgColor="bg-error-100"
        />
        <StatCard
          title="Recommendations Implemented"
          value={metrics?.recommendations_implemented || 0}
          icon={<CheckCircle className="w-8 h-8 text-success-500" />}
          bgColor="bg-success-100"
        />
        <StatCard
          title="Recommendations Overdue"
          value={metrics?.recommendations_overdue || 0}
          icon={<Clock className="w-8 h-8 text-warning-500" />}
          bgColor="bg-warning-100"
        />
        <StatCard
          title="Financial Exposure"
          value={`GMD ${(metrics?.financial_exposure_identified || 0).toLocaleString()}`}
          icon={<TrendingUp className="w-8 h-8 text-navy-900" />}
          bgColor="bg-navy-100"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Audit Portfolio Trend">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={auditTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
              <XAxis dataKey="month" stroke="#757575" fontSize={12} />
              <YAxis stroke="#757575" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1A3C5E', border: '1px solid #D4A843', borderRadius: '8px', color: '#FFFFFF' }}
                labelStyle={{ color: '#FFFFFF' }}
              />
              <Line type="monotone" dataKey="planned" stroke="#0B1D3A" strokeWidth={2} dot={{ r: 4 }} name="Planned" />
              <Line type="monotone" dataKey="inProgress" stroke="#D4A843" strokeWidth={2} dot={{ r: 4 }} name="In Progress" />
              <Line type="monotone" dataKey="completed" stroke="#2E7D32" strokeWidth={2} dot={{ r: 4 }} name="Completed" />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Findings by Category">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={findingsByCategory}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {findingsByCategory.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: '#1A3C5E', border: '1px solid #D4A843', borderRadius: '8px', color: '#FFFFFF' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="AI Agent Activity">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={aiActivityData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
              <XAxis type="number" stroke="#757575" fontSize={12} />
              <YAxis type="category" dataKey="name" width={100} stroke="#757575" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1A3C5E', border: '1px solid #D4A843', borderRadius: '8px', color: '#FFFFFF' }}
              />
              <Bar dataKey="completed" fill="#2E7D32" name="Completed" radius={[0, 4, 4, 0]} />
              <Bar dataKey="running" fill="#D4A843" name="Running" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Audit Status Distribution">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={[
                  { name: 'Planning', value: metrics?.by_status?.planning || 0, color: COLORS[0] },
                  { name: 'Fieldwork', value: metrics?.by_status?.fieldwork || 0, color: COLORS[1] },
                  { name: 'Reporting', value: metrics?.by_status?.reporting || 0, color: COLORS[2] },
                  { name: 'Completed', value: metrics?.by_status?.completed || 0, color: COLORS[4] },
                  { name: 'Archived', value: metrics?.by_status?.archived || 0, color: COLORS[5] },
                ].filter(d => d.value > 0)}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                dataKey="value"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {['Planning', 'Fieldwork', 'Reporting', 'Completed', 'Archived'].map((_, index) => (
                  <Cell key={`cell-status-${index}`} fill={COLORS[index]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: '#1A3C5E', border: '1px solid #D4A843', borderRadius: '8px', color: '#FFFFFF' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Recent Activity Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Audits */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h3 className="text-lg font-semibold text-navy-900">Recent Audits</h3>
            <Link to="/audits" className="text-sm text-gold-600 hover:text-gold-700 font-medium">View all</Link>
          </div>
          <div className="card-body p-0">
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Audit Number</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Type</th>
                    <th>Deadline</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAudits?.audits.map((audit) => (
                    <tr key={audit.id}>
                      <td className="font-mono text-navy-900">
                        <Link to={`/audits/${audit.id}`} className="hover:underline text-navy-900">
                          {audit.audit_number}
                        </Link>
                      </td>
                      <td className="max-w-xs truncate">{audit.title}</td>
                      <td>
                        <span className={clsx('badge', `badge-${audit.status === 'completed' ? 'success' : audit.status === 'reporting' ? 'gold' : audit.status === 'fieldwork' ? 'info' : 'primary'}`)}>
                          {audit.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td>{audit.audit_type.replace('_', ' ')}</td>
                      <td>{audit.reporting_deadline ? new Date(audit.reporting_deadline).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))}
                  {(!recentAudits?.audits.length || auditsLoading) && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-navy-500">
                        {auditsLoading ? 'Loading...' : 'No audits found'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Recent Findings */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h3 className="text-lg font-semibold text-navy-900">Open Findings</h3>
            <Link to="/findings" className="text-sm text-gold-600 hover:text-gold-700 font-medium">View all</Link>
          </div>
          <div className="card-body p-0">
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Finding #</th>
                    <th>Title</th>
                    <th>Risk</th>
                    <th>Category</th>
                    <th>Deadline</th>
                  </tr>
                </thead>
                <tbody>
                  {recentFindings?.findings.map((finding) => (
                    <tr key={finding.id}>
                      <td className="font-mono text-navy-900">{finding.finding_number}</td>
                      <td className="max-w-xs truncate">{finding.title}</td>
                      <td>
                        <span className={clsx('badge', finding.risk_level === 'critical' || finding.risk_level === 'high' ? 'badge-error' : finding.risk_level === 'medium' ? 'badge-warning' : 'badge-info')}>
                          {finding.risk_level}
                        </span>
                      </td>
                      <td>{finding.finding_category}</td>
                      <td>
                        {finding.implementation_deadline ? (
                          <span className={new Date(finding.implementation_deadline) < new Date() ? 'text-error-500 font-medium' : ''}>
                            {new Date(finding.implementation_deadline).toLocaleDateString()}
                          </span>
                        ) : '-'}
                      </td>
                    </tr>
                  ))}
                  {(!recentFindings?.findings.length || findingsLoading) && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-navy-500">
                        {findingsLoading ? 'Loading...' : 'No open findings'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* AI Activities */}
      <div className="card">
        <div className="card-header flex items-center justify-between">
          <h3 className="text-lg font-semibold text-navy-900 flex items-center gap-2">
            <Brain className="w-5 h-5 text-gold-500" />
            Recent AI Agent Activities
          </h3>
          <Link to="/agents" className="text-sm text-gold-600 hover:text-gold-700 font-medium">View all</Link>
        </div>
        <div className="card-body p-0">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Task</th>
                  <th>Audit</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Completed</th>
                </tr>
              </thead>
              <tbody>
                {aiActivities?.map((activity) => (
                  <tr key={activity.id}>
                    <td>
                      <span className="badge badge-primary">{activity.agent_type.replace('up', '-up')}</span>
                    </td>
                    <td>{activity.task_type.replace('_', ' ')}</td>
                    <td className="max-w-xs truncate">{activity.audit_title}</td>
                    <td>
                      <span className={clsx('badge', activity.status === 'completed' ? 'badge-success' : activity.status === 'running' ? 'badge-info' : activity.status === 'failed' ? 'badge-error' : 'badge-primary')}>
                        {activity.status}
                      </span>
                    </td>
                    <td>{new Date(activity.created_at).toLocaleString()}</td>
                    <td>{activity.completed_at ? new Date(activity.completed_at).toLocaleString() : '-'}</td>
                  </tr>
                ))}
                {(!aiActivities?.length || activitiesLoading) && (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-navy-500">
                      {activitiesLoading ? 'Loading...' : 'No recent AI activities'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
