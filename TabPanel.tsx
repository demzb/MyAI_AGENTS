import { clsx } from 'clsx'

interface TabPanelProps {
  activeTab: string
  onChange: (tab: string) => void
  tabs: { id: string; label: string; icon?: React.ReactNode }[]
}

export function TabPanel({ activeTab, onChange, tabs }: TabPanelProps) {
  return (
    <div className="border-b border-navy-200 mb-6">
      <nav className="flex gap-1 px-1" role="tablist" aria-label="Settings tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            id={`${tab.id}-tab`}
            aria-selected={activeTab === tab.id}
            aria-controls={`${tab.id}-panel`}
            onClick={() => onChange(tab.id)}
            className={clsx(
              'tab flex items-center gap-2 px-4 py-2.5 text-sm font-medium',
              activeTab === tab.id ? 'tab-active' : 'text-navy-600 hover:text-navy-900'
            )}
          >
            {tab.icon && <tab.icon className="w-4 h-4" />}
            {tab.label}
          </button>
        ))}
      </nav>
    </div>
  )
}