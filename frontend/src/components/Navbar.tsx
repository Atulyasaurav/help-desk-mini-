'use client'

import Link from 'next/link'
import { useAuth } from '@/components/providers/AuthProvider'
import { usePathname } from 'next/navigation'

function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname()
  const isActive = pathname === href
  return (
    <Link
      href={href}
      className={`px-3 py-2 rounded-md text-sm font-medium ${
        isActive ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'
      }`}
    >
      {label}
    </Link>
  )
}

export default function Navbar() {
  const { user, logout } = useAuth()

  return (
    <header className="bg-white border-b">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-lg font-bold text-gray-900">HelpDesk Mini</span>
          </Link>
          {user && (
            <nav className="hidden md:flex items-center gap-2">
              <NavLink href="/tickets" label="Tickets" />
              <NavLink href="/sla" label="SLA" />
              {user.role === 'admin' && <NavLink href="/admin/users" label="Users" />}
            </nav>
          )}
        </div>
        <div className="flex items-center gap-3">
          {!user ? (
            <div className="flex items-center gap-2">
              <Link href="/auth/login" className="text-gray-700 px-3 py-2 text-sm">Sign In</Link>
              <Link href="/auth/register" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm">Get Started</Link>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-700">{user.name}</span>
              <button
                onClick={logout}
                className="text-sm text-gray-700 hover:text-gray-900"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}


