import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  CreditCard,
  Gift,
  LayoutDashboard,
  Layers,
  ListOrdered,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Palette,
  PlusCircle,
  Receipt,
  Settings,
  ShieldCheck,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher';
import { CurrencySwitcher } from '../../components/ui/CurrencySwitcher';
import { FloatingWhatsAppButton } from '../../components/ui/WhatsAppButton';
import { NotificationDropdown } from '../../components/dashboard/NotificationDropdown';
import { useAppState } from '../../context/AppStateContext';
import { useTheme } from '../../context/ThemeContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dashboard/new-order', label: 'New Order', icon: PlusCircle },
  { to: '/dashboard/orders', label: 'Orders', icon: ListOrdered },
  { to: '/dashboard/services', label: 'Services', icon: Layers },
  { to: '/dashboard/add-funds', label: 'Add Funds', icon: Wallet },
  { to: '/dashboard/referrals', label: 'Refer & Earn', icon: Gift },
  { to: '/dashboard/transactions', label: 'Transactions', icon: Receipt },
  { to: '/dashboard/tickets', label: 'Tickets', icon: MessageSquare },
  { to: '/dashboard/api', label: 'API', icon: Code2 },
  { to: '/dashboard/settings', label: 'Account Settings', icon: Settings },
];

export function DashboardLayout() {
  const { userName, userEmail, userBalance, isAdmin, siteSettings, cmsConfig, formatPrice, logoutUser } = useAppState();
  const { themeId, themes, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-profile-trigger="true"]')) return;
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [profileOpen]);

  const currentNav =
    NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) ??
    NAV_ITEMS[0];

  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 min-h-0 px-2.5 py-3 space-y-1 overflow-y-auto overscroll-contain" aria-label="User dashboard navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-[calc(var(--radius)-2px)] text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)]'
              } ${isCollapsed ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="h-dvh overflow-hidden flex bg-[var(--bg)] text-[var(--text)] theme-transition">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] theme-transition transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        <div className={`h-16 shrink-0 flex items-center border-b border-[var(--border)] px-4 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          <Link to="/" className="inline-flex items-center gap-2.5 font-bold text-[var(--text)] whitespace-nowrap overflow-hidden">
            {siteSettings.logoUrl ? (
              <img
                src={siteSettings.logoUrl}
                alt={siteSettings.siteName}
                className="w-8 h-8 rounded-[calc(var(--radius)-2px)] object-cover shrink-0 border border-[var(--border)]"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-[calc(var(--radius)-2px)] flex items-center justify-center shrink-0"
                style={{ background: 'var(--gradient)', color: 'var(--gradient-fg)' }}
              >
                <Zap className="w-4 h-4" />
              </span>
            )}
            {!collapsed && <span className="font-display text-base">{siteSettings.siteName}</span>}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="px-2.5 pt-2.5 flex justify-center">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {renderNavLinks(collapsed)}

        {isAdmin && (
          <div className="shrink-0 p-3 border-t border-[var(--border)]">
            <Link
              to="/admin"
              title={collapsed ? 'Admin Panel' : undefined}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-[calc(var(--radius)-2px)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)] transition-colors whitespace-nowrap ${
                collapsed ? 'justify-center px-2' : ''
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
              {!collapsed && <span>Switch to Admin Panel</span>}
            </Link>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/50"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-72 max-w-[82vw] flex flex-col bg-[var(--surface)] border-r border-[var(--border)] h-full overflow-hidden"
            >
              <div className="h-16 shrink-0 px-4 flex items-center justify-between border-b border-[var(--border)]">
                <Link to="/" className="inline-flex items-center gap-2 font-bold text-[var(--text)]">
                  {siteSettings.logoUrl ? (
                    <img
                      src={siteSettings.logoUrl}
                      alt={siteSettings.siteName}
                      className="w-8 h-8 rounded-[calc(var(--radius)-2px)] object-cover border border-[var(--border)]"
                    />
                  ) : (
                    <span
                      className="w-8 h-8 rounded-[calc(var(--radius)-2px)] flex items-center justify-center"
                      style={{ background: 'var(--gradient)', color: 'var(--gradient-fg)' }}
                    >
                      <Zap className="w-4 h-4" />
                    </span>
                  )}
                  <span className="font-display">{siteSettings.siteName}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close sidebar"
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavLinks(false)}
              {isAdmin && (
                <div className="p-3 border-t border-[var(--border)]">
                  <Link
                    to="/admin"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-hover)]"
                  >
                    <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
                    <span>Switch to Admin Panel</span>
                  </Link>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overscroll-contain">
        <header className="sticky top-0 z-30 shrink-0 h-14 sm:h-16 px-2.5 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-4 theme-transition max-w-full">
          {/* Left: Menu button (mobile/tablet) + Page Title (sm+) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0 sm:shrink">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation drawer"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:block min-w-0">
              <div className="text-xs text-[var(--text-muted)]">
                Workspace / {currentNav.label}
              </div>
              <h1 className="text-sm sm:text-lg font-display font-bold text-[var(--text)] truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          {/* Right: Currency + Balance + Notification Icon + Theme (desktop) + Profile Menu (with Theme on mobile & desktop) */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
            <CurrencySwitcher compact />
            <Link
              to="/dashboard/add-funds"
              aria-label="Wallet balance, add funds"
              data-testid="header-wallet-balance"
              className="inline-flex items-center gap-1 sm:gap-2 px-2 sm:px-3 h-9 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] text-xs sm:text-sm font-semibold text-[var(--text)] min-w-0 max-w-[140px] sm:max-w-[200px]"
            >
              <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--primary)] shrink-0" />
              <span className="font-mono tabular-nums truncate">
                {formatPrice(userBalance, 2)}
              </span>
            </Link>

            <NotificationDropdown />

            <div className="hidden sm:flex items-center shrink-0">
              <ThemeSwitcher compact />
            </div>

            <div ref={profileRef} className="relative shrink-0">
              <button
                type="button"
                data-profile-trigger="true"
                onClick={() => setProfileOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="User account menu"
                className="inline-flex items-center justify-center sm:gap-2 w-9 h-9 sm:w-auto sm:h-auto sm:pl-1.5 sm:pr-2.5 sm:py-1.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] cursor-pointer shrink-0"
              >
                <span
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-bold shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--primary)' }}
                >
                  {initials || 'U'}
                </span>
                <span className="hidden md:inline text-sm font-medium text-[var(--text)] max-w-[120px] truncate">
                  {userName}
                </span>
                <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-[var(--text-muted)]" />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="fixed sm:absolute right-3 sm:right-0 top-[56px] sm:top-auto sm:mt-2 w-60 max-w-[calc(100vw-1.5rem)] p-1.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] z-50"
                    style={{ boxShadow: 'var(--shadow-lg)' }}
                  >
                    <div className="px-2.5 py-2 border-b border-[var(--border)] mb-1">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">{userName}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate">{userEmail}</div>
                    </div>
                    <Link
                      to="/dashboard/settings"
                      onClick={() => setProfileOpen(false)}
                      role="menuitem"
                      className="flex items-center gap-2 px-2.5 py-2 text-sm rounded-md text-[var(--text)] hover:bg-[var(--card-hover)]"
                    >
                      <Settings className="w-4 h-4 text-[var(--text-muted)]" />
                      <span>Account Settings</span>
                    </Link>

                    {/* Theme selector integrated cleanly inside Profile menu */}
                    <div className="my-1 px-2.5 py-2 border-y border-[var(--border)]">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] mb-2">
                        <Palette className="w-3.5 h-3.5" />
                        <span>Theme</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {themes.map((t) => {
                          const active = t.id === themeId;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              onClick={() => setTheme(t.id)}
                              className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                                active
                                  ? 'border-[var(--primary)] bg-[var(--accent-soft)] text-[var(--primary)]'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--card-hover)]'
                              }`}
                            >
                              <span className="flex items-center gap-1 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: t.preview[0] }}
                                />
                                <span className="truncate">{t.name.split(' ')[0]}</span>
                              </span>
                              {active && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setProfileOpen(false)}
                        role="menuitem"
                        className="flex items-center gap-2 px-2.5 py-2 text-sm rounded-md text-[var(--text)] hover:bg-[var(--card-hover)]"
                      >
                        <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
                        <span>Admin Panel</span>
                      </Link>
                    )}
                    <Link
                      to="/"
                      onClick={() => setProfileOpen(false)}
                      role="menuitem"
                      className="flex items-center gap-2 px-2.5 py-2 text-sm rounded-md text-[var(--text)] hover:bg-[var(--card-hover)]"
                    >
                      <Zap className="w-4 h-4 text-[var(--text-muted)]" />
                      <span>Public Storefront</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logoutUser();
                        navigate('/login', { replace: true });
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-sm rounded-md text-left hover:bg-[var(--card-hover)] cursor-pointer mt-1 border-t border-[var(--border)] pt-2"
                      style={{ color: 'var(--danger-text)' }}
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {cmsConfig.announcementEnabled && (cmsConfig.announcementText || siteSettings.announcement) && (
          <div
            className="px-4 sm:px-6 py-2 text-xs font-medium flex items-center gap-2 border-b border-[var(--border)]"
            style={{ background: 'var(--accent-soft)', color: 'var(--primary)' }}
          >
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>{cmsConfig.announcementText || siteSettings.announcement}</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <FloatingWhatsAppButton />
    </div>
  );
}
