'use strict';
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface SafeCompany {
  id: string;
  company_name: string;
  username: string;
  status: string;
  role?: 'OWNER' | 'CLIENT' | 'EMPLOYEE';
  item_count: number;
  last_sync_at: string | null;
  sync_status: string;
  created_at: string;
  updated_at: string;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [company, setCompany] = useState<SafeCompany | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPortalBlocked, setIsPortalBlocked] = useState(false);

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (isLoginPage) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!isMounted) return;

        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data?.company) {
            const role = json.data.user?.role;
            if (role === 'EMPLOYEE') {
              setIsPortalBlocked(true);
              setIsLoading(false);
              return;
            }
            setCompany({ ...json.data.company, role });
            setIsLoading(false);
            return;
          }
        }

        // Unauthorized or disabled: redirect to login
        router.push('/admin/login');
      } catch {
        if (isMounted) {
          router.push('/admin/login');
        }
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, [pathname, isLoginPage, router]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    router.push('/admin/login');
    router.refresh();
  };

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0D0D1A] flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#FF8C00] to-[#E53935] flex items-center justify-center animate-pulse shadow-lg shadow-orange-500/20">
          <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
          </svg>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-[#FF8C00] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium text-white/60">Verifying company session...</span>
        </div>
      </div>
    );
  }

  if (isPortalBlocked) {
    return <div className="min-h-screen bg-[#0D0D1A] flex items-center justify-center p-6 text-white"><div className="max-w-md rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-7 text-center"><h1 className="text-xl font-bold">Phone app account</h1><p className="mt-3 text-sm text-white/60">This account can look up items in the mobile app. It does not have access to the admin portal.</p><button onClick={handleLogout} className="mt-6 rounded-lg bg-orange-500 px-5 py-2 font-semibold">Sign out</button></div></div>;
  }

  const navItems = [
    { label: 'Dashboard', href: '/admin', icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 0 012-2h2a2 0 012 2v2a2 0 01-2 2h-2V6z' },
    { label: 'Upload workbook', href: '/admin/upload', icon: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3' },
    ...(company?.role === 'OWNER' ? [{ label: 'Accounts', href: '/admin/users', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15' }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#0D0D1A] text-white flex flex-col">
      {/* Top Header */}
      <header className="bg-[#14142B] border-b border-[#2A2A4A] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#FF8C00] to-[#E53935] flex items-center justify-center shadow-md shadow-orange-500/20">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
              </svg>
            </div>
            <div>
              <span className="text-base font-extrabold tracking-wider text-white">ITEM MASTER</span>
              <span className="hidden sm:inline-block ml-2 text-xs font-semibold px-2 py-0.5 rounded bg-orange-500/10 text-[#FF8C00] border border-orange-500/20">
                Company Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-bold text-white flex items-center gap-2 justify-end">
                <span>{company?.company_name}</span>
                <span className={`inline-block w-2 h-2 rounded-full ${company?.status === 'ACTIVE' ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-red-400'}`} />
              </div>
              <div className="text-xs text-white/50">@{company?.username} · {company?.role}</div>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-xs font-semibold text-red-400 hover:bg-red-500/10 transition cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main App Body with Sidebar Nav */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row gap-8">
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-64 shrink-0">
          <div className="bg-[#14142B] rounded-2xl border border-[#2A2A4A] p-3 space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-[#FF8C00]/20 to-[#E53935]/20 text-[#FF8C00] border border-[#FF8C00]/30'
                      : 'text-white/70 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                  </svg>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-4 p-4 rounded-2xl bg-[#14142B]/60 border border-[#2A2A4A]/60 text-xs text-white/40 space-y-1">
            <div className="font-semibold text-white/60">Session Isolation</div>
            <div>Scanned company: <span className="text-white/80">{company?.company_name}</span></div>
            <div>Internal ID: <span className="font-mono text-[10px] text-white/50">{company?.id?.substring(0, 13)}...</span></div>
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
