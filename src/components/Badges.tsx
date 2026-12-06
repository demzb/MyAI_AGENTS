import { clsx } from 'clsx'
import { AuditStatus, FindingStatus, RiskLevel, RiskRating, FindingCategory, DocumentStatus, TaskStatus } from '@/types'

const STATUS_BADGE_MAP: Record<string, string> = {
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

export function AuditStatusBadge({ status }: { status: AuditStatus }) {
  return <span className={clsx('badge', STATUS_BADGE_MAP[status] || 'badge-primary')}>
    {status.replace('_', ' ')}
  </span>
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  return <span className={clsx('badge', STATUS_BADGE_MAP[status] || 'badge-primary')}>
    {status.replace('_', ' ')}
  </span>
}

export function RiskLevelBadge({ level }: { level: RiskLevel }) {
  return <span className={clsx('badge', STATUS_BADGE_MAP[level] || 'badge-primary')}>
    {level.charAt(0).toUpperCase() + level.slice(1)}
  </span>
}

export function RiskRatingBadge({ rating }: { rating: RiskRating | null }) {
  if (!rating) return <span className="badge badge-primary">Not rated</span>
  return <span className={clsx('badge', STATUS_BADGE_MAP[rating] || 'badge-primary')}>
    {rating.charAt(0).toUpperCase() + rating.slice(1)}
  </span>
}

export function AuditTypeBadge({ type }: { type: string }) {
  const labels: Record<string, string> = {
    financial: 'Financial',
    performance: 'Performance',
    compliance: 'Compliance',
    it: 'IT',
    procurement: 'Procurement',
    follow_up: 'Follow-up',
    special: 'Special',
    pre_implementation: 'Pre-Impl.',
    post_implementation: 'Post-Impl.',
  }
  return <span className="badge badge-primary">{labels[type] || type}</span>
}

export function FindingCategoryBadge({ category }: { category: FindingCategory }) {
  const labels: Record<FindingCategory, string> = {
    financial: 'Financial',
    procurement: 'Procurement',
    compliance: 'Compliance',
    control: 'Control',
    it: 'IT',
    operational: 'Operational',
    governance: 'Governance',
    fraud: 'Fraud',
    other: 'Other',
  }
  return <span className="badge badge-primary">{labels[category] || category}</span>
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <span className={clsx('badge', STATUS_BADGE_MAP[status] || 'badge-primary')}>
    {status.replace('_', ' ')}
  </span>
}

export function DocumentTypeBadge({ type }: { type: string }) {
  const labels: Record<string, string> = {
    pdf: 'PDF',
    word: 'Word',
    excel: 'Excel',
    csv: 'CSV',
    image: 'Image',
    scanned: 'Scanned',
    other: 'Other',
  }
  return <span className="badge badge-primary">{labels[type] || type}</span>
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={clsx('badge', STATUS_BADGE_MAP[status] || 'badge-primary')}>
    {status.replace('_', ' ')}
  </span>
}

export function AgentTypeBadge({ type }: { type: string }) {
  const labels: Record<string, string> = {
    planning: 'Planning',
    financial: 'Financial',
    procurement: 'Procurement',
    risk: 'Risk',
    control: 'Control',
    evidence: 'Evidence',
    report: 'Report',
    followup: 'Follow-up',
    cisa: 'CISA',
  }
  return <span className="badge badge-gold">{labels[type] || type}</span>
}
