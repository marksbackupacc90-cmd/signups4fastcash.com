import React, { useEffect, useRef, useState } from 'react';
import { SfcCoinLogo } from './SfcCoinLogo';
import { DEFAULT_SITE_SETTINGS, PlatformNotification, SiteSettings } from '../types';
import { Bell, ChevronDown, ListChecks, MessageCircle, Search, Share2 } from 'lucide-react';
import type { AppSection } from './AppSidebar';
import { formatEasternDateTime } from '../utils/time';

interface NavbarProps {
  adminSection: 'live' | 'blasts';
  siteSettings?: SiteSettings;
  activeTab: AppSection;
  setActiveTab: (tab: AppSection) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenMyOffers: () => void;
  onOpenCommunityChat: () => void;
  communityChatOpen: boolean;
  activeOfferCount: number;
  username?: string | null;
  avatarUrl?: string | null;
  onSignIn: () => void;
  onAccount: () => void;
  onSignOut: () => void;
  onAdminSection: (section: 'live' | 'blasts') => void;
  canAccessAdmin?: boolean;
  userId?: string;
  onShare: () => void;
  shareCopied: boolean;
  onOpenFinder: () => void;
  onOpenNewsletter: () => void;
  notifications: PlatformNotification[];
  onToggleNotificationRead: (notification: PlatformNotification) => void;
}

interface BalanceSummary {
  cashBalance: number;
  pointsBalance: number;
  totalBalance: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  siteSettings,
  adminSection,
  activeTab,
  setActiveTab,
  searchQuery,
  onSearchChange,
  onOpenMyOffers,
  onOpenCommunityChat,
  communityChatOpen,
  activeOfferCount,
  username,
  avatarUrl,
  onSignIn,
  onAccount,
  onSignOut,
  onAdminSection,
  canAccessAdmin = false,
  userId,
  onShare,
  shareCopied,
  onOpenFinder,
  onOpenNewsletter,
  notifications,
  onToggleNotificationRead,
}) => {
  const settings = siteSettings || DEFAULT_SITE_SETTINGS;
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationMenuOpen, setNotificationMenuOpen] = useState(false);
  const [balanceSummary, setBalanceSummary] = useState<BalanceSummary | null>(null);
  const [balanceUnavailable, setBalanceUnavailable] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const notificationMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!userId) {
      setBalanceSummary(null);
      setBalanceUnavailable(false);
      return;
    }

    let active = true;
    let timer: number | undefined;
    const loadBalance = async () => {
      try {
        const response = await fetch('/api/v1/rps/balance', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) throw new Error('Balance request failed.');
        const payload: unknown = await response.json();
        if (typeof payload !== 'object' || payload === null
          || !('cashBalance' in payload) || typeof payload.cashBalance !== 'number' || !Number.isFinite(payload.cashBalance)
          || !('pointsBalance' in payload) || typeof payload.pointsBalance !== 'number' || !Number.isSafeInteger(payload.pointsBalance)
          || !('totalBalance' in payload) || typeof payload.totalBalance !== 'number' || !Number.isFinite(payload.totalBalance)) {
          throw new Error('Balance response was invalid.');
        }
        if (active) {
          setBalanceSummary({
            cashBalance: payload.cashBalance,
            pointsBalance: payload.pointsBalance,
            totalBalance: payload.totalBalance,
          });
          setBalanceUnavailable(false);
        }
      } catch {
        if (active) {
          setBalanceSummary(null);
          setBalanceUnavailable(true);
        }
      } finally {
        if (active) timer = window.setTimeout(() => void loadBalance(), 30_000);
      }
    };

    void loadBalance();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [userId]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!notificationMenuOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (notificationMenuRef.current && !notificationMenuRef.current.contains(event.target as Node)) {
        setNotificationMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [notificationMenuOpen]);

  const unreadNotifications = notifications.filter((notification) => !notification.is_read).length;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#090d18]/85 backdrop-blur-xl">
      <div className="relative mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-2 py-2 sm:gap-3 sm:px-6 lg:px-8">
        
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('offers')}
            className="retro-button focus-ring min-w-0 flex items-center gap-2.5 text-left group focus:outline-none"
            id="brand-logo-btn"
            aria-label={settings.brandName || settings.siteName}
          >
            <SfcCoinLogo size="sm" />
            <div className="min-w-0">
              <span className="block max-w-[calc(100vw-125px)] truncate font-mono text-sm font-bold tracking-tight text-white sm:text-lg">
                {settings.brandName || settings.siteName}
              </span>
              <span className="hidden max-w-[calc(100vw-125px)] truncate text-xs font-mono text-cyan-200 sm:block">
                {settings.siteTagline || 'Rewards and cashback with clear terms'}
              </span>
            </div>
          </button>
        </div>

        <label className="relative hidden min-w-32 max-w-56 flex-1 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              onSearchChange(event.target.value);
              if (activeTab !== 'offers') setActiveTab('offers');
            }}
            placeholder="Search offers"
            aria-label="Search offers"
            className="h-9 w-full rounded-lg border border-white/10 bg-[#080c13] !pl-10 !pr-3 text-xs text-white outline-none placeholder:text-zinc-500 focus:border-cyan-200/40"
          />
        </label>

        {/* Center / Navigation Links */}
        <nav className="hidden min-w-0 flex-1 items-center justify-center gap-2 overflow-visible px-1 py-1 md:flex">
          <button
            id="nav-offers-tab"
            onClick={() => setActiveTab('offers')}
            className={`retro-button focus-ring shrink-0 rounded-md border border-white/15 px-4 py-2 text-xs font-medium transition-all ${
              activeTab === 'offers'
                ? 'border-[#2dd4ee]/60 bg-[#2dd4ee] text-[#06131a] font-semibold'
                : 'text-zinc-200 hover:bg-[#141824] hover:text-[#f1e6cf]'
            }`}
          >
            Offers
          </button>
          <button
            id="nav-my-offers"
            type="button"
            onClick={onOpenMyOffers}
            className="retro-button focus-ring hidden shrink-0 items-center gap-1.5 rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-zinc-200 transition-all hover:bg-[#141824] hover:text-white md:inline-flex"
            aria-label={`Open My Offers, ${activeOfferCount} active`}
          >
            <ListChecks className="h-3.5 w-3.5 text-cyan-300" />
            My Offers
            {activeOfferCount > 0 && <span className="rounded-full bg-cyan-300 px-1.5 py-0.5 text-[11px] font-black text-[#071016]">{activeOfferCount}</span>}
          </button>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {userId && (
            <div
              className="hidden rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] px-2.5 py-1 text-right sm:block"
              title={balanceSummary
                ? `${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(balanceSummary.cashBalance)} cash and ${balanceSummary.pointsBalance.toLocaleString()} points`
                : balanceUnavailable ? 'Your balance is temporarily unavailable.' : 'Loading your balance.'}
              aria-live="polite"
            >
              <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-100/70">Total balance</span>
              <span className="text-xs font-extrabold tabular-nums text-emerald-100">
                {balanceSummary
                  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(balanceSummary.totalBalance)
                  : balanceUnavailable ? 'Unavailable' : '…'}
              </span>
            </div>
          )}
          <button
            type="button"
            data-community-chat-trigger
            onClick={onOpenCommunityChat}
            className="retro-button focus-ring inline-flex h-9 items-center gap-1.5 rounded-md border border-violet-300/25 px-2.5 text-xs font-semibold text-violet-100 hover:bg-violet-300/10 sm:px-3 lg:hidden"
            aria-label="Open community chat"
            aria-expanded={communityChatOpen}
            aria-controls="community-chat-panel"
            title="Community chat"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Chat</span>
          </button>
          {userId && (
            <div ref={notificationMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setNotificationMenuOpen((open) => !open)}
                className="retro-button focus-ring relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 text-zinc-200 hover:bg-white/10"
                aria-label={`Notifications, ${unreadNotifications} unread`}
                aria-expanded={notificationMenuOpen}
                title="Notifications"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-300 px-1 text-[10px] font-black text-[#071016]">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
              {notificationMenuOpen && (
                <section
                  aria-label="Recent notifications"
                  className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-white/10 bg-[#0e121a] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                    <h2 className="text-sm font-semibold text-white">Notifications</h2>
                    <span className="text-[11px] text-zinc-400">Past 30 days</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-zinc-400">No notifications in the past 30 days.</p>
                    ) : notifications.map((notification) => (
                      <article
                        key={notification.id}
                        className={`border-b border-white/5 px-4 py-3 last:border-0 ${notification.is_read ? 'opacity-70' : 'bg-cyan-300/[0.04]'}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.is_read ? 'bg-zinc-600' : 'bg-cyan-300'}`} aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white">{notification.title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-300">{notification.message}</p>
                            <p className="mt-1.5 text-[10px] text-zinc-500">{formatEasternDateTime(notification.created_at)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleNotificationRead(notification)}
                            className="shrink-0 rounded px-1.5 py-1 text-[10px] font-medium text-cyan-200 hover:bg-cyan-300/10"
                            aria-label={notification.is_read ? `Mark ${notification.title} unread` : `Mark ${notification.title} read`}
                          >
                            {notification.is_read ? 'Unread' : 'Read'}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
          {username ? (
            <div ref={accountMenuRef} className="relative">
              <button onClick={() => setAccountMenuOpen((open) => !open)} className="retro-button focus-ring inline-flex max-w-[10rem] items-center gap-1.5 truncate px-2 py-1.5 text-xs text-cyan-200 hover:text-white sm:px-3" aria-expanded={accountMenuOpen} aria-label={`Open account menu for ${username}`}>
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-cyan-300/40" />
                ) : (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-300/15 text-xs font-bold text-cyan-200 ring-1 ring-cyan-300/25">
                    {username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                @{username}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {accountMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-white/10 bg-[#0e121a] p-1.5 shadow-2xl">
                  <button onClick={() => { onOpenMyOffers(); setAccountMenuOpen(false); }} className="focus-ring flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10">
                    <ListChecks className="h-3.5 w-3.5 text-cyan-300" /> My Offers
                    {activeOfferCount > 0 && <span className="ml-auto rounded-full bg-cyan-300 px-1.5 py-0.5 text-[11px] font-bold text-[#071016]">{activeOfferCount}</span>}
                  </button>
                  <button onClick={() => { onAccount(); setAccountMenuOpen(false); }} className="focus-ring block w-full rounded-md px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10">My account</button>
                  {canAccessAdmin && (
                    <>
                      <div className="my-1 border-t border-white/10" />
                      <button
                        onClick={() => { onAdminSection('live'); setAccountMenuOpen(false); }}
                        className={`focus-ring block w-full rounded-md px-3 py-2 text-left text-xs hover:bg-amber-300/10 ${adminSection ? 'font-semibold text-amber-100' : 'text-zinc-200'}`}
                      >
                        Admin
                      </button>
                    </>
                  )}
                  <button onClick={() => { onOpenNewsletter(); setAccountMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10"><Bell className="h-3.5 w-3.5" /> Subscribe to alerts</button>
                  <button onClick={() => { onOpenFinder(); setAccountMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10"><Search className="h-3.5 w-3.5" /> Find my best offers</button>
                  <button onClick={() => { onShare(); setAccountMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10"><Share2 className="h-3.5 w-3.5" /> {shareCopied ? 'Message copied' : 'Share site'}</button>
                  <button onClick={() => { onSignOut(); setAccountMenuOpen(false); }} className="block w-full rounded-md px-3 py-2 text-left text-xs text-zinc-300 hover:bg-white/10">Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="retro-button focus-ring inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 sm:px-3"
              aria-label="Sign in with Google (optional)"
            >
              Sign in <span className="hidden text-xs font-normal text-cyan-200 min-[360px]:inline">optional</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
};
