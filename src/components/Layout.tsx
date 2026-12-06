import { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import {
  LayoutDashboard,
  FolderOpen,
  FileText,
  BookOpen,
  Bot,
  Settings,
  User,
  LogOut,
  Menu,
  ChevronDown,
  Shield,
} from 'lucide-react'
import { clsx } from 'clsx'

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Audits', href: '/audits', icon: FolderOpen },
  { name: 'Findings', href: '/findings', icon: FileText },
  { name: 'Documents', href: '/documents', icon: BookOpen },
  { name: 'Knowledge Base', href: '/knowledge', icon: Shield },
  { name: 'AI Agents', href: '/agents', icon: Bot },
  { name: 'Settings', href: '/settings', icon: Settings },
]

const userNavigation = [
  { name: 'Profile', href: '/profile', icon: User },
  { name: 'Logout', href: '#', icon: LogOut, onClick: true },
]

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
    setUserMenuOpen(false)
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-navy-900 transform transition-transform duration-300 ease-in-out',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        aria-label="Main navigation"
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center gap-3 px-6 py-5 border-b border-navy-700">
            <div className="w-10 h-10 rounded-lg bg-gold-500 flex items-center justify-center">
              <Shield className="w-6 h-6 text-navy-900" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Audit Intelligence</h1>
              <p className="text-xs text-gold-300">Government Audit Platform</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto" role="navigation" aria-label="Main">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive }) =>
                  clsx(
                    'sidebar-link text-navy-200 hover:bg-navy-800 hover:text-white',
                    isActive && 'sidebar-link-active bg-navy-800 text-gold-400'
                  )
                }
                onClick={() => setSidebarOpen(false)}
              >
                <item.icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>

          {/* User section */}
          <div className="p-4 border-t border-navy-700 relative">
            <div className="flex items-center gap-3">
              <div className="avatar-md">
                {user?.full_name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{user?.full_name}</p>
                <p className="text-xs text-gold-300 truncate">{user?.role_name}</p>
              </div>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="p-1.5 rounded-lg text-navy-300 hover:text-white hover:bg-navy-800 transition-colors"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                aria-label="User menu"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>

            {/* User dropdown */}
            {userMenuOpen && (
              <div className="dropdown bottom-full mb-2 left-4 right-4 w-auto" role="menu">
                <div className="px-3 py-2 border-b border-navy-200">
                  <p className="text-sm font-medium text-navy-900">{user?.full_name}</p>
                  <p className="text-xs text-navy-500">{user?.email}</p>
                </div>
                {userNavigation.map((item) => (
                  <button
                    key={item.name}
                    onClick={item.onClick ? handleLogout : () => { navigate(item.href); setUserMenuOpen(false); }}
                    className="dropdown-item w-full text-left"
                    role="menuitem"
                  >
                    <item.icon className="w-4 h-4" aria-hidden="true" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 lg:ml-0">
        {/* Top header */}
        <header className="sticky top-0 z-30 bg-white border-b border-navy-200 shadow-sm">
          <div className="flex items-center justify-between h-16 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg text-navy-600 hover:bg-navy-100"
                aria-label="Open navigation menu"
              >
                <Menu className="w-6 h-6" />
              </button>

              <h2 className="text-lg font-semibold text-navy-900 hidden sm:block">
                Government Audit Intelligence Platform
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center gap-2">
                <span className="badge badge-primary">v1.0.0</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
