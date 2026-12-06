import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuthStore } from '@/stores/authStore'
import { api } from '@/stores/authStore'
import { User } from '@/types'
import {
  User,
  Mail,
  Lock,
  Shield,
  Save,
  Loader2,
  CheckCircle,
} from 'lucide-react'
import { clsx } from 'clsx'
import toast from 'react-hot-toast'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'

const profileSchema = z.object({
  full_name: z.string().min(1, 'Name is required'),
  department: z.string().optional(),
  position: z.string().optional(),
})

const passwordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required'),
  new_password: z.string().min(12, 'Password must be at least 12 characters'),
  confirm_password: z.string().min(1, 'Please confirm your password'),
}).refine((data) => data.new_password === data.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
})

type ProfileForm = z.infer<typeof profileSchema>
type PasswordForm = z.infer<typeof passwordSchema>

export function UserProfilePage() {
  const { user, fetchUserProfile } = useAuthStore()
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'preferences'>('profile')
  const [isSaving, setIsSaving] = useState(false)

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user?.full_name || '',
      department: user?.department || '',
      position: user?.position || '',
    },
  })

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  const handleProfileSubmit = async (data: ProfileForm) => {
    setIsSaving(true)
    try {
      await api.patch('/auth/me', data)
      await fetchUserProfile()
      toast.success('Profile updated successfully')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to update profile')
    } finally {
      setIsSaving(false)
    }
  }

  const handlePasswordSubmit = async (data: PasswordForm) => {
    setIsSaving(true)
    try {
      await api.post('/auth/change-password', {
        current_password: data.current_password,
        new_password: data.new_password,
      })
      toast.success('Password changed successfully')
      passwordForm.reset()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to change password')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Profile Settings</h1>
        <p className="text-navy-600 mt-1">Manage your account settings and preferences</p>
      </div>

      {/* Tab Navigation */}
      <div className="card">
        <div className="border-b border-navy-200">
          <nav className="flex gap-1 px-6" role="tablist">
            {[
              { id: 'profile', label: 'Profile', icon: User },
              { id: 'security', label: 'Security', icon: Shield },
              { id: 'preferences', label: 'Preferences', icon: Shield },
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

        <div className="card-body">
          {activeTab === 'profile' && (
            <form onSubmit={profileForm.handleSubmit(handleProfileSubmit)} className="space-y-6">
              <div className="flex items-center gap-6">
                <div className="avatar-lg bg-gold-100 text-gold-700">
                  {user?.full_name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-navy-900">{user?.full_name}</h3>
                  <p className="text-navy-600">{user?.email}</p>
                  <p className="text-sm text-navy-500">{user?.role_name} • {user?.department || 'No department'}</p>
                </div>
              </div>

              <div className="border-t border-navy-200 pt-6 space-y-4">
                <Input label="Full Name" error={profileForm.formState.errors.full_name?.message} {...profileForm.register('full_name')} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input label="Department" {...profileForm.register('department')} />
                  <Input label="Position" {...profileForm.register('position')} />
                </div>
                <div className="flex justify-end pt-4 border-t border-navy-200">
                  <Button type="submit" isLoading={isSaving} icon={<Save className="w-4 h-4" />}>
                    Save Changes
                  </Button>
                </div>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <form onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-6 max-w-md">
              <div className="p-4 bg-navy-50 rounded-lg">
                <h4 className="font-semibold text-navy-900 mb-2">Change Password</h4>
                <p className="text-sm text-navy-600">Your password must be at least 12 characters with uppercase, lowercase, number, and special character.</p>
              </div>

              <div className="space-y-4">
                <Input
                  label="Current Password"
                  type="password"
                  error={passwordForm.formState.errors.current_password?.message}
                  {...passwordForm.register('current_password')}
                  autoComplete="current-password"
                />
                <Input
                  label="New Password"
                  type="password"
                  error={passwordForm.formState.errors.new_password?.message}
                  {...passwordForm.register('new_password')}
                  autoComplete="new-password"
                  hint="Min 12 chars, upper, lower, number, special"
                />
                <Input
                  label="Confirm New Password"
                  type="password"
                  error={passwordForm.formState.errors.confirm_password?.message}
                  {...passwordForm.register('confirm_password')}
                  autoComplete="new-password"
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-navy-200">
                <Button type="submit" isLoading={isSaving} icon={<Lock className="w-4 h-4" />}>
                  Change Password
                </Button>
              </div>
            </form>
          )}

          {activeTab === 'preferences' && (
            <div className="space-y-6">
              <div className="p-4 bg-navy-50 rounded-lg">
                <h4 className="font-semibold text-navy-900 mb-2">Notification Preferences</h4>
                <p className="text-sm text-navy-600">Configure how you receive notifications (coming soon)</p>
              </div>

              <div className="p-4 bg-navy-50 rounded-lg">
                <h4 className="font-semibold text-navy-900 mb-2">Display Preferences</h4>
                <p className="text-sm text-navy-600">Theme, density, and language settings (coming soon)</p>
              </div>

              <div className="p-4 bg-navy-50 rounded-lg">
                <h4 className="font-semibold text-navy-900 mb-2">Account Information</h4>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-navy-500">User ID</dt><dd className="text-navy-900 font-mono">{user?.id}</dd></div>
                  <div className="flex justify-between"><dt className="text-navy-500">Member Since</dt><dd className="text-navy-900">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'Unknown'}</dd></div>
                  <div className="flex justify-between"><dt className="text-navy-500">Last Login</dt><dd className="text-navy-900">{user?.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}</dd></div>
                  <div className="flex justify-between"><dt className="text-navy-500">Role</dt><dd className="text-navy-900">{user?.role_name}</dd></div>
                </dl>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}