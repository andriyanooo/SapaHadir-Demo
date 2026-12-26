import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Download,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppNotification } from '../types';
import {
  GROUP_ORDER,
  getNavItemsForRole,
  getPageTitle,
  type NavItem,
  type PageId,
} from '../config/navigation';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { ROLE_LABEL, formatDateLong, formatTime } from '../lib/format';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Logo } from './Logo';
import { Avatar, Button, ConfirmDialog, Modal } from './Primitives';

interface AppLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

const SIDEBAR_KEY = 'sapahadir_sidebar_collapsed';

export const AppLayout: React.FC<AppLayoutProps> = ({
  activePage,
  onNavigate,
  children,
}) => {
  const { user, navCounts, logout, isOnline } = useAuth();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const navItems = useMemo(() => (user ? getNavItemsForRole(user.role) : []), [user]);

  const groupedNav = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: navItems.filter((item) => item.group === group),
    })).filter((g) => g.items.length > 0);
  }, [navItems]);

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    );
  }, [navItems, searchQuery]);

  const totalBadgeCount =
    navCounts.pendingLeaves + navCounts.pendingCorrections + navCounts.pendingOffsites;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  // Ctrl+K / Cmd+K shortcut for quick menu search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        setSearchQuery('');
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

  // Close notification popover on outside click
  useEffect(() => {
    if (!notifOpen) return;
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [notifOpen]);

  const openNotifications = async () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) {
        setNotifLoading(true);
        apiFetch<{ notifications: AppNotification[] }>('/api/notifications')
          .then((res) => setNotifications(res.notifications))
          .catch(() => setNotifications([]))
          .finally(() => setNotifLoading(false));
      }
      return next;
    });
  };

  if (!user) return null;

  const pageTitle = getPageTitle(activePage, user.role);
  const isEmployee = user.role === 'EMPLOYEE';

  const getBadge = (item: NavItem): number => {
    if (!item.badgeKey) return 0;
    return navCounts[item.badgeKey] || 0;
  };

  const renderSidebarContent = (isCompact: boolean, onItemSelect?: () => void) => (
    <div className="flex flex-col h-full bg-laut-dalam text-white select-none">
      {/* Brand header */}
      <div
        className={`flex items-center h-[72px] shrink-0 border-b border-white/10 ${
          isCompact ? 'justify-center px-2' : 'justify-between px-5'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onNavigate(isEmployee ? 'emp-home' : user.role === 'MANAGER' ? 'team-home' : 'dashboard');
            onItemSelect?.();
          }}
          className="cursor-pointer rounded-[10px] focus-visible:outline-mentari"
          title="SapaHadir"
        >
          <Logo variant="light" compact={isCompact} size="md" />
        </button>
        {!isCompact && !onItemSelect && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Ciutkan sidebar"
            title="Ciutkan menu"
            className="p-2 rounded-[10px] text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable menu */}
      <nav
        aria-label="Navigasi utama"
        className={`flex-1 overflow-y-auto py-4 space-y-5 ${isCompact ? 'px-2' : 'pl-3 pr-0'}`}
      >
        {isCompact && !onItemSelect && (
          <div className="flex justify-center mb-1">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Perluas sidebar"
              title="Perluas menu"
              className="p-2 rounded-[10px] text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {groupedNav.map(({ group, items }) => (
          <div key={group} className="space-y-1">
            {!isCompact && (
              <p className="px-3 pb-1 text-[12px] font-medium text-white/50 tracking-wide">
                {group}
              </p>
            )}
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              const badge = getBadge(item);

              return (
                <button
                  key={`${item.group}-${item.id}`}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onItemSelect?.();
                  }}
                  title={isCompact ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative w-full flex items-center gap-3 min-h-[44px] transition-all duration-150 cursor-pointer ${
                    isCompact
                      ? 'justify-center px-2 rounded-[12px]'
                      : isActive
                      ? 'pl-2.5 pr-4 rounded-l-[14px] text-tinta font-semibold bg-kanvas'
                      : 'pl-2.5 pr-4 rounded-l-[14px] text-white/80 hover:text-white hover:bg-white/8'
                  } ${isCompact && isActive ? 'bg-kanvas text-tinta' : ''}`}
                >
                  <span
                    className={`w-8 h-8 rounded-[9px] inline-flex items-center justify-center shrink-0 transition-colors duration-150 ${
                      isActive
                        ? 'bg-sapa text-tinta'
                        : 'bg-white/8 text-white/80 group-hover:bg-white/14 group-hover:text-white'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  {!isCompact && (
                    <>
                      <span className="text-[14px] truncate text-left flex-1">
                        {item.label}
                      </span>
                      {badge > 0 && (
                        <span
                          className={`tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-[7px] ${
                            isActive
                              ? 'bg-laut text-white'
                              : 'bg-sapa text-tinta'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                  {isCompact && badge > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sapa text-tinta text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom user profile card */}
      <div className="border-t border-white/10 p-3 shrink-0">
        {isCompact ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onNavigate('profile');
                onItemSelect?.();
              }}
              title={`${user.name} (${ROLE_LABEL[user.role]})`}
              className="rounded-full cursor-pointer"
            >
              <Avatar name={user.name} size="sm" tone="sapa" />
            </button>
            <button
              type="button"
              onClick={() => setLogoutConfirm(true)}
              aria-label="Keluar"
              title="Keluar"
              className="p-2 rounded-[10px] text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onNavigate('profile');
                onItemSelect?.();
              }}
              className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/8 transition-colors text-left cursor-pointer"
            >
              <Avatar name={user.name} size="md" tone="sapa" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold text-white truncate">{user.name}</p>
                <p className="text-[12px] text-white/60 truncate">{ROLE_LABEL[user.role]}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setLogoutConfirm(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium text-white/75 hover:text-white hover:bg-white/10 transition-colors min-h-[40px] cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              Keluar dari akun
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // Mobile bottom navigation tabs
  const employeeBottomNav: Array<{ id: PageId; label: string; icon: NavItem['icon']; center?: boolean }> = [
    { id: 'emp-home', label: 'Beranda', icon: getNavItemsForRole('EMPLOYEE').find((i) => i.id === 'emp-home')!.icon },
    { id: 'my-history', label: 'Riwayat', icon: getNavItemsForRole('EMPLOYEE').find((i) => i.id === 'my-history')!.icon },
    { id: 'attendance', label: 'Absen', icon: Clock, center: true },
    { id: 'my-leaves', label: 'Cuti', icon: getNavItemsForRole('EMPLOYEE').find((i) => i.id === 'my-leaves')!.icon },
  ];

  // Admin/manager bottom navigation is only relevant for non-employee roles.
  // Only build it when it will actually be rendered (and the needed ids exist)
  // to avoid throwing on employees, who have none of these menu ids.
  const roleNavItems = getNavItemsForRole(user.role);
  const adminBottomNav: Array<{ id: PageId; label: string; icon: NavItem['icon'] }> = [
    {
      id: user.role === 'MANAGER' ? 'team-home' : 'dashboard',
      label: 'Ringkasan',
      icon: roleNavItems.find((i) => i.id === 'dashboard' || i.id === 'team-home')?.icon ?? LayoutDashboard,
    },
    {
      id: 'monitoring',
      label: 'Pantauan',
      icon: roleNavItems.find((i) => i.id === 'monitoring')?.icon ?? Radar,
    },
    {
      id: 'employees',
      label: 'Karyawan',
      icon: roleNavItems.find((i) => i.id === 'employees')?.icon ?? Users,
    },
    {
      id: 'reports',
      label: 'Laporan',
      icon: roleNavItems.find((i) => i.id === 'reports')?.icon ?? FileBarChart2,
    },
  ];

  return (
    <div className="min-h-screen flex bg-kanvas text-tinta">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[80px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[65] lg:hidden flex bg-tinta/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-[272px] max-w-[85vw] h-full animate-drawer-left shadow-[var(--shadow-popover)] relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute top-4 right-3 z-10 p-2 rounded-[10px] text-white/80 hover:text-white hover:bg-white/10 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent(false, () => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[64px] bg-permukaan border-b border-garis px-4 lg:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-[10px] text-tinta hover:bg-kanvas min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[16px] font-bold text-tinta truncate leading-tight">
                {pageTitle}
              </p>
              <p className="hidden sm:block text-[12px] text-tinta-lembut truncate">
                {formatDateLong(new Date())}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Offline indicator */}
            {!isOnline && (
              <div
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-peringatan-lembut text-peringatan text-[12px] font-semibold"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sedang luring</span>
              </div>
            )}

            {/* PWA Install Button */}
            {!isInstalled && isInstallable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={install}
                icon={<Download className="w-4 h-4" />}
                className="hidden md:inline-flex"
              >
                Pasang aplikasi
              </Button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowIOSGuide(true)}
                icon={<Download className="w-4 h-4" />}
                className="hidden md:inline-flex"
              >
                Pasang di iOS
              </Button>
            )}

            {/* Quick menu search (Ctrl+K) */}
            <button
              type="button"
              onClick={() => {
                setSearchOpen(true);
                setSearchQuery('');
              }}
              aria-label="Cari menu"
              className="flex items-center gap-2 px-3 min-h-[40px] rounded-[10px] border border-garis bg-kanvas/70 hover:bg-kanvas text-tinta-lembut hover:text-tinta transition-colors text-[13px] cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Cari menu...</span>
              <kbd className="hidden lg:inline-block ml-1 px-1.5 py-0.5 text-[11px] font-medium bg-permukaan border border-garis rounded-[5px] text-tinta-lembut">
                Ctrl+K
              </kbd>
            </button>

            {/* Notification panel */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={openNotifications}
                aria-label="Notifikasi"
                className="relative p-2 rounded-[10px] border border-garis bg-permukaan hover:bg-kanvas text-tinta transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" />
                {totalBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-sapa text-tinta text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {totalBadgeCount > 9 ? '9+' : totalBadgeCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[min(340px,calc(100vw-2rem))] bg-permukaan border border-garis rounded-[16px] shadow-[var(--shadow-popover)] z-50 overflow-hidden animate-surface-in">
                  <div className="px-4 py-3 border-b border-garis flex items-center justify-between">
                    <span className="text-[14px] font-bold text-tinta">Notifikasi</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[12px] text-tinta-lembut hover:text-tinta cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="max-h-[320px] overflow-y-auto divide-y divide-garis">
                    {notifLoading ? (
                      <div className="p-4 text-[13px] text-tinta-lembut">Memuat pemberitahuan...</div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-center text-[13px] text-tinta-lembut">
                        Belum ada pemberitahuan baru.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onNavigate(n.targetPage as PageId);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-kanvas transition-colors cursor-pointer"
                        >
                          <p className="text-[13px] font-semibold text-tinta">{n.title}</p>
                          <p className="text-[12px] text-tinta-lembut mt-0.5">{n.message}</p>
                          <p className="text-[11px] text-tinta-lembut/80 mt-1 tabular-nums">
                            {formatTime(n.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Offline warning banner */}
        {!isOnline && (
          <div
            role="alert"
            className="bg-peringatan-lembut border-b border-peringatan/25 px-4 py-2.5 text-[13px] text-peringatan font-medium flex items-center justify-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            Koneksi internet terputus. Pengiriman absensi dan perubahan data dinonaktifkan sampai kembali daring.
          </div>
        )}

        {/* Main content viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-permukaan border-t border-garis px-2 h-[64px] grid grid-cols-5 items-center"
      >
        {isEmployee ? (
          <>
            {employeeBottomNav.slice(0, 2).map((tab) => {
              const Icon = tab.icon;
              const active = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold cursor-pointer ${
                    active ? 'text-laut' : 'text-tinta-lembut'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
            {/* Large centered Absen button */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                aria-label="Absensi"
                className="-mt-6 w-14 h-14 rounded-full bg-sapa text-tinta shadow-[var(--shadow-popover)] border-4 border-permukaan flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform"
              >
                <Clock className="w-5 h-5" />
                <span className="text-[10px] font-bold leading-none mt-0.5">Absen</span>
              </button>
            </div>
            {employeeBottomNav.slice(3, 4).map((tab) => {
              const Icon = tab.icon;
              const active = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold cursor-pointer ${
                    active ? 'text-laut' : 'text-tinta-lembut'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold text-tinta-lembut cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
              <span>Lainnya</span>
            </button>
          </>
        ) : (
          <>
            {adminBottomNav.map((tab) => {
              const Icon = tab.icon;
              const active = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold cursor-pointer ${
                    active ? 'text-laut' : 'text-tinta-lembut'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold text-tinta-lembut cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
              <span>Lainnya</span>
            </button>
          </>
        )}
      </nav>

      {/* Menu Search Modal (Ctrl+K) */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Cari menu"
        size="sm"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-tinta-lembut absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ketik nama halaman..."
              className="w-full pl-10 pr-4 py-2.5 rounded-[10px] border border-garis bg-kanvas/60 text-[15px] text-tinta focus:bg-permukaan focus:border-laut"
            />
          </div>
          <div className="max-h-[300px] overflow-y-auto divide-y divide-garis">
            {filteredSearchItems.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-tinta-lembut">
                Tidak ada menu yang sesuai dengan pencarian Anda.
              </p>
            ) : (
              filteredSearchItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={`${item.group}-${item.id}-search`}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setSearchOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-2 py-2.5 hover:bg-kanvas rounded-[10px] text-left cursor-pointer min-h-[44px]"
                  >
                    <Icon className="w-4 h-4 text-laut shrink-0" />
                    <span className="text-[14px] font-medium text-tinta flex-1">
                      {item.label}
                    </span>
                    <span className="text-[12px] text-tinta-lembut">{item.group}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* iOS Install Guide */}
      <Modal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title="Pasang SapaHadir di iPhone / iPad"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setShowIOSGuide(false)}>
            Mengerti
          </Button>
        }
      >
        <ol className="list-decimal list-inside space-y-2 text-[15px] text-tinta-lembut leading-relaxed">
          <li>Ketuk tombol <strong className="text-tinta">Bagikan (Share)</strong> di bilah Safari.</li>
          <li>Gulir ke bawah lalu pilih <strong className="text-tinta">Tambahkan ke Layar Utama</strong>.</li>
          <li>Ketuk <strong className="text-tinta">Tambah</strong> untuk membuka SapaHadir seperti aplikasi.</li>
        </ol>
      </Modal>

      {/* Logout confirmation */}
      <ConfirmDialog
        open={logoutConfirm}
        onClose={() => setLogoutConfirm(false)}
        onConfirm={() => {
          setLogoutConfirm(false);
          logout();
        }}
        title="Keluar dari SapaHadir?"
        description="Anda harus masuk kembali menggunakan email dan kata sandi untuk melanjutkan absensi."
        confirmLabel="Keluar"
        variant="danger"
      />
    </div>
  );
};
