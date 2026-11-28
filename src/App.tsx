import { OfferLandingPage } from './components/OfferLandingPage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Offer, NewsletterSubscriber, EmailBlastLog, PlatformNotification, SiteSettings, DEFAULT_SITE_SETTINGS } from './types';
import { PUBLIC_OFFERS, INITIAL_PENDING_OFFERS } from './data/initialOffers';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { CompanyLogo } from './components/CompanyLogo';
import { OfferCard } from './components/OfferCard';
import { OfferDetailsModal } from './components/OfferDetailsModal';
import { AdminDashboard } from './components/AdminDashboard';
import { NewsletterModal } from './components/NewsletterModal';
import { Footer } from './components/Footer';
import { TrustAndFaq } from './components/TrustAndFaq';
import { LegalModal, LegalSection } from './components/LegalModal';
import { SfcCoinLogo } from './components/SfcCoinLogo';
import { ArrowLeft, ArrowRight, CheckCircle2, GitCompareArrows, X } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { AccountPanel } from './components/AccountPanel';
import { OfferFinder } from './components/OfferFinder';
import { MyOffers, MyOfferStatus, readMyOfferEntries } from './components/MyOffers';
import { OfferComparison } from './components/OfferComparison';
import { TrackingCheck } from './components/TrackingCheck';
import { GamesPanel } from './components/GamesPanel';
import { LivePayoutTicker } from './components/LivePayoutTicker';
import { SupportDesk } from './components/SupportDesk';
import { CommunityChat } from './components/CommunityChat';
import { AppSidebar, type AppSection } from './components/AppSidebar';
import { DailySpinPage } from './components/DailySpinPage';
import { WalletDashboard } from './components/WalletDashboard';
import { ReferralDashboard } from './components/ReferralDashboard';

interface AuthUser {
  id: string;
  email: string;
  username: string | null;
  avatarUrl?: string | null;
  paypalEmail?: string | null;
  dateOfBirth?: string | null;
  sex?: string | null;
  state?: string | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isAvailableOffer(offer: Offer) {
  return String(offer.category) !== 'surveys';
}

function shuffleOfferIds(offers: Offer[]) {
  return [...offers]
    .sort(() => Math.random() - 0.5)
    .map((offer) => offer.id);
}

export default function App() {
  const recordingMode = new URLSearchParams(window.location.search).get('recording') === '1';
  const authModeParam = new URLSearchParams(window.location.search).get('auth');
  const pvpInviteId = new URLSearchParams(window.location.search).get('pvp');
  const isRegistrationRoute = window.location.pathname.replace(/\/+$/, '') === '/register';
  const isSupportRoute = window.location.pathname.replace(/\/+$/, '') === '/support';
  const isOfferRoute = /^\/offers\/[^/]+\/?$/.test(window.location.pathname);
  const [activeTab, setActiveTab] = useState<AppSection>(pvpInviteId ? 'games' : 'offers');
  const [liveOffers, setLiveOffers] = useState<Offer[]>(() => {
    const saved = localStorage.getItem('signups4fastcash_offers');
    if (saved) {
      try {
        const parsed: Offer[] = JSON.parse(saved);
        const availableOffers = parsed.filter(isAvailableOffer).map((offer) => {
          if (offer.company.toLowerCase().includes('sofi') && (
            offer.referralCode === 'SOFI-CASH2026' ||
            offer.referralCode === '72836365' ||
            offer.referralUrl?.includes('gcp=72836365')
          )) {
            return {
              ...offer,
              referralCode: undefined,
              referralUrl: 'https://www.sofi.com/invite/money?gcp=a8ea63bc-051c-47d9-ad8b-7ca79033c0cf&isAliasGcp=false&siid=7e2e4d1d-73bd-4626-aab3-483b313a07e9',
            };
          }
          if (offer.company.toLowerCase().includes('chime') && offer.referralCode === 'CHIME100FREE') {
            return {
              ...offer,
              referralCode: 'markwinters39',
              referralUrl: 'https://www.chime.com/r/markwinters39/',
            };
          }
          return offer;
        });

        const catalogMap = new Map(PUBLIC_OFFERS.map((offer) => [offer.id, offer]));
        const merged = PUBLIC_OFFERS.map((offer) => {
          const savedOffer = availableOffers.find((item) => item.id === offer.id);
          return {
            ...offer,
            ...(savedOffer || {}),
            clicksCount: Number.isFinite(Number(savedOffer?.clicksCount)) ? Number(savedOffer.clicksCount) : (offer.clicksCount ?? 0),
            conversionsCount: Number.isFinite(Number(savedOffer?.conversionsCount)) ? Number(savedOffer.conversionsCount) : (offer.conversionsCount ?? 0),
          };
        });

        return [...merged, ...availableOffers.filter((offer) => !catalogMap.has(offer.id))];
      } catch (error) {
        console.error('Failed to parse saved offers', error);
      }
    }
    return PUBLIC_OFFERS;
  });

  const [pendingOffers, setPendingOffers] = useState<Offer[]>(() => {
    const saved = localStorage.getItem('signups4fastcash_pending');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (error) {
        console.error('Failed to parse saved pending', error);
      }
    }
    return INITIAL_PENDING_OFFERS;
  });

  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [subscriberLoadError, setSubscriberLoadError] = useState<string | null>(null);
  const [subscribersLoading, setSubscribersLoading] = useState(false);
  const [subscriberRefreshKey, setSubscriberRefreshKey] = useState(0);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [blastLogs, setBlastLogs] = useState<EmailBlastLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [randomOfferOrder, setRandomOfferOrder] = useState<string[]>(() => shuffleOfferIds(liveOffers));
  const offersCarouselRef = useRef<HTMLDivElement | null>(null);
  const pageViewRecordedRef = useRef(false);
  const carouselDragRef = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const carouselHoverDirectionRef = useRef<-1 | 0 | 1>(0);
  const carouselHoverFrameRef = useRef<number | null>(null);
  const suppressCarouselClickRef = useRef(false);
  const [canScrollOffersLeft, setCanScrollOffersLeft] = useState(false);
  const [canScrollOffersRight, setCanScrollOffersRight] = useState(false);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(false);
  const [adminPanelVisible, setAdminPanelVisible] = useState(false);
  const [adminSection, setAdminSection] = useState<'live' | 'blasts'>('live');
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [adminUsernames, setAdminUsernames] = useState<string[]>([]);
  const [isNewsletterOpen, setIsNewsletterOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [legalSection, setLegalSection] = useState<LegalSection | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [isInstalled, setIsInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean('standalone' in navigator && navigator.standalone)
  );
  const [myOffersOpen, setMyOffersOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [canAccessAdmin, setCanAccessAdmin] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>(isRegistrationRoute ? 'signup' : 'signin');
  const [authOpenRequest, setAuthOpenRequest] = useState(isRegistrationRoute || authModeParam === 'signin' ? 1 : 0);
  const [shareCopied, setShareCopied] = useState(false);
  const [offerFinderOpen, setOfferFinderOpen] = useState(false);
  const [trackingCheckOpen, setTrackingCheckOpen] = useState(false);
  const [communityChatOpen, setCommunityChatOpen] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);
  const [comparisonOfferIds, setComparisonOfferIds] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const publicOffers = useMemo(() => liveOffers.filter((offer) => offer.status === 'live'), [liveOffers]);
  const comparisonOffers = comparisonOfferIds
    .map((id) => publicOffers.find((offer) => offer.id === id))
    .filter((offer): offer is Offer => Boolean(offer));
  const [myOfferIds, setMyOfferIds] = useState<string[]>(() => readMyOfferEntries().map((entry) => entry.offerId));
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const liveOfferIds = liveOffers.map((offer) => offer.id).join('|');
  const handleAuthUserChange = useCallback((user: AuthUser | null) => {
    setAuthUser(user);
    if (user) {
      if (window.location.pathname.replace(/\/+$/, '') === '/register') {
        window.history.replaceState(null, '', '/');
      }
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem('signups4fastcash_analytics_consent');
      localStorage.removeItem('signups4fastcash_visitor_id');
    } catch (error) {
      console.warn('Could not clear legacy visitor analytics storage:', error);
    }
  }, []);

  useEffect(() => {
    setRandomOfferOrder((current) => {
      const currentIds = new Set(current);
      const unchanged = liveOffers.length === current.length && liveOffers.every((offer) => currentIds.has(offer.id));
      return unchanged ? current : shuffleOfferIds(liveOffers);
    });
  }, [liveOfferIds]);

  useEffect(() => {
    fetch('/api/site-settings')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Failed to load site settings'))))
      .then((data: { settings?: SiteSettings }) => {
        if (data.settings) setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      })
      .catch(() => {
        setSiteSettings(DEFAULT_SITE_SETTINGS);
      });
  }, []);

  useEffect(() => {
    if (isOfferRoute) return;
    const rootTitle = siteSettings.metaTitle || DEFAULT_SITE_SETTINGS.metaTitle;
    document.title = rootTitle;
    let meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content = siteSettings.metaDescription || DEFAULT_SITE_SETTINGS.metaDescription;
  }, [siteSettings, isOfferRoute]);

  useEffect(() => {
    try {
      localStorage.removeItem('signups4fastcash_admin_unlocked');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const reportError = (event: ErrorEvent) => {
      void fetch('/api/telemetry/error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: event.message || 'Unknown frontend error', path: window.location.pathname }),
      }).catch(() => {});
    };
    window.addEventListener('error', reportError);
    return () => window.removeEventListener('error', reportError);
  }, []);

  useEffect(() => {
    if (activeTab === 'admin' && !isAdminUnlocked) {
      setActiveTab('offers');
    }
  }, [activeTab, isAdminUnlocked]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  useEffect(() => {
    if (!authUser) {
      setCanAccessAdmin(false);
      return;
    }

    fetch('/api/admin/can-access')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Could not check admin access'))))
      .then((data: { canAccess?: boolean }) => {
        setCanAccessAdmin(Boolean(data.canAccess));
      })
      .catch(() => setCanAccessAdmin(false));
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    fetch('/api/account/offer-entries')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Could not load saved offers')))
      .then(async (data: { entries?: { offerId: string; status: MyOfferStatus; updatedAt: string }[] }) => {
        const accountEntries = Array.isArray(data.entries) ? data.entries : [];
        const browserEntries = readMyOfferEntries();
        const merged = [...accountEntries];
        for (const entry of browserEntries) {
          if (!merged.some((candidate) => candidate.offerId === entry.offerId)) {
            merged.push(entry);
            await fetch(`/api/account/offer-entries/${entry.offerId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: entry.status }),
            });
          }
        }
        localStorage.setItem('signups4fastcash_my_offers', JSON.stringify(merged));
        setMyOfferIds(merged.map((entry) => entry.offerId));
      })
      .catch(() => {});
  }, [authUser]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 4000);
  };

  const handleToggleNotificationRead = async (notification: PlatformNotification) => {
    const response = await fetch(`/api/v1/notifications/${encodeURIComponent(notification.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_read: !notification.is_read }),
    }).catch(() => null);
    const data = await response?.json().catch(() => null) as { notification?: PlatformNotification; error?: string } | null;
    if (!response?.ok || !data?.notification) {
      showToast(data?.error || 'Could not update this notification.');
      return;
    }
    setNotifications((current) => current.map((item) => item.id === data.notification?.id ? data.notification : item));
  };

  useEffect(() => {
    if (!authUser) {
      setNotifications([]);
      return;
    }
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    fetch('/api/v1/notifications', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => null) as { notifications?: PlatformNotification[]; error?: string } | null;
        if (!response.ok || !data) throw new Error(data?.error || 'Could not load notifications.');
        return data;
      })
      .then((data) => {
        if (active) setNotifications(data.notifications || []);
      })
      .catch((error: unknown) => {
        if (active) console.error('Could not load notifications:', error);
      });

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${window.location.host}/ws/notifications`);
      socket.addEventListener('message', (message) => {
        try {
          const payload = JSON.parse(message.data) as { event?: string; data?: PlatformNotification };
          const notification = payload.data;
          if (
            payload.event !== 'notification.created' ||
            !notification ||
            typeof notification.id !== 'string' ||
            typeof notification.title !== 'string' ||
            typeof notification.message !== 'string'
          ) return;
          setNotifications((current) => [notification, ...current.filter((item) => item.id !== notification.id)].slice(0, 100));
          showToast(`${notification.title}: ${notification.message}`);
        } catch (error) {
          console.error('Could not process notification WebSocket message:', error);
        }
      });
      socket.addEventListener('close', () => {
        if (active) reconnectTimer = window.setTimeout(connect, 3000);
      });
      socket.addEventListener('error', () => socket?.close());
    };
    connect();

    return () => {
      active = false;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [authUser]);

  const getAdminHeaders = () => {
    const token = localStorage.getItem('signups4fastcash_admin_token');
    return token ? { 'x-admin-token': token } : {};
  };

  const loadAdminUsernames = async (token?: string) => {
    const response = await fetch('/api/admin/access', {
      headers: { 'x-admin-token': token || localStorage.getItem('signups4fastcash_admin_token') || '' },
    });
    if (!response.ok) return;
    const data = await response.json() as { usernames?: string[] };
    setAdminUsernames(data.usernames || []);
  };

  const handleDelegatedAdminAccess = async (openPanel = true): Promise<boolean> => {
    if (!authUser) {
      showToast('Sign in first to use delegated admin access.');
      setAuthModalMode('signin');
      setAuthOpenRequest((request) => request + 1);
      return false;
    }
    const response = await fetch('/api/admin/unlock-user', { method: 'POST' }).catch(() => null);
    if (!response?.ok) {
      const data = await response?.json().catch(() => null) as { error?: string } | null;
      showToast(data?.error || 'This account does not have admin access.');
      return false;
    }
    const data = await response.json() as { token: string; role?: 'owner' | 'delegated' };
    localStorage.setItem('signups4fastcash_admin_token', data.token);
    setIsAdminUnlocked(true);
    if (openPanel) {
      setAdminPanelVisible(true);
      setActiveTab('admin');
    }
    setIsOwnerAdmin(data.role === 'owner');
    if (data.role === 'owner') void loadAdminUsernames(data.token);
    showToast(data.role === 'owner' ? 'Owner admin access enabled.' : 'Delegated admin access enabled.');
    return true;
  };

  const handleUpdateAdminUsernames = async (usernames: string[]) => {
    const response = await fetch('/api/admin/access', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
      body: JSON.stringify({ usernames }),
    });
    const data = await response.json().catch(() => null) as { usernames?: string[]; error?: string } | null;
    if (!response.ok) {
      showToast(data?.error || 'Could not update admin access.');
      return;
    }
    setAdminUsernames(data?.usernames || []);
    showToast('Delegated admin access updated.');
  };

  const handleLockAdmin = () => {
    setIsAdminUnlocked(false);
    setAdminPanelVisible(false);
    setIsOwnerAdmin(false);
    try {
      localStorage.removeItem('signups4fastcash_admin_token');
    } catch {
      // ignore
    }
    setActiveTab('offers');
    showToast('Admin Panel locked and hidden.');
  };

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallHelpOpen(false);
      showToast('Signups4FastCash was added to your device.');
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) {
      setInstallHelpOpen(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') showToast('App installation started.');
      setInstallPrompt(null);
    } catch (error) {
      console.error('Could not start app installation:', error);
      showToast('Could not start installation. Use your browser menu to add this site to your device.');
    }
  };

  useEffect(() => {
    localStorage.setItem('signups4fastcash_offers', JSON.stringify(liveOffers));
  }, [liveOffers]);

  useEffect(() => {
    fetch('/api/offers')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Failed to load offers'))))
      .then((data: { offers: Offer[] }) => {
        setLiveOffers(data.offers.filter(isAvailableOffer));
      })
      .catch(() => {
        // Keep the local catalog available when the API is offline.
      });
  }, []);

  useEffect(() => {
    if (pageViewRecordedRef.current) return;
    pageViewRecordedRef.current = true;
    fetch('/api/analytics/pageview', { method: 'POST', keepalive: true })
      .then((response) => {
        if (!response.ok) throw new Error(`Page-view counter returned HTTP ${response.status}.`);
      })
      .catch((error) => console.error('Could not record aggregate page view:', error));
  }, []);

  useEffect(() => {
    let active = true;
    const refreshOffers = async () => {
      try {
        const response = await fetch('/api/offers');
        if (!response.ok) throw new Error(`Offer refresh returned HTTP ${response.status}.`);
        const data = await response.json() as { offers: Offer[] };
        if (active) {
          const refreshedCounts = new Map(data.offers.map((offer) => [offer.id, offer.clicksCount]));
          setLiveOffers((current) => current.map((offer) => {
            const clicksCount = refreshedCounts.get(offer.id);
            return clicksCount === undefined ? offer : { ...offer, clicksCount };
          }));
        }
      } catch (error) {
        console.error('Could not refresh public offer counts:', error);
      }
    };
    const onFocus = () => {
      if (document.visibilityState === 'visible') void refreshOffers();
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshOffers();
    }, 60_000);
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    fetch('/api/newsletter/subscribers')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Failed to load subscriber count'))))
      .then((data: { count?: number }) => setSubscriberCount(Number(data.count || 0)))
      .catch(() => {
        // Keep the count at zero if the public count endpoint is temporarily unavailable.
      });
  }, []);

  useEffect(() => {
    if (!isAdminUnlocked || !isOwnerAdmin) {
      setSubscribers([]);
      setSubscriberLoadError(null);
      setSubscribersLoading(false);
      return;
    }
    const controller = new AbortController();
    const token = localStorage.getItem('signups4fastcash_admin_token');
    setSubscribersLoading(true);
    setSubscriberLoadError(null);
    fetch('/api/admin/newsletter/subscribers', {
      headers: token ? { 'x-admin-token': token } : {},
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null) as { subscribers?: NewsletterSubscriber[]; error?: string } | null;
        if (!response.ok || !data) throw new Error(data?.error || 'Could not load subscribers.');
        return data;
      })
      .then((data: { subscribers?: NewsletterSubscriber[] }) => setSubscribers(data.subscribers || []))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('Could not load the owner newsletter subscriber list:', error);
        setSubscriberLoadError(error instanceof Error ? error.message : 'Could not load subscribers.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setSubscribersLoading(false);
      });
    return () => controller.abort();
  }, [isAdminUnlocked, isOwnerAdmin, subscriberRefreshKey]);

  useEffect(() => {
    if (activeTab !== 'admin') return;

    const refreshOffers = () => {
      const token = localStorage.getItem('signups4fastcash_admin_token');
      fetch('/api/admin/offers', { headers: token ? { 'x-admin-token': token } : {} })
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Failed to refresh offers'))))
        .then((data: { offers: Offer[] }) => setLiveOffers(data.offers.filter(isAvailableOffer)))
        .catch(() => {
          // Keep the current admin counts available when the API is temporarily offline.
        });
    };

    refreshOffers();
    const intervalId = window.setInterval(refreshOffers, 10000);
    window.addEventListener('focus', refreshOffers);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshOffers);
    };
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem('signups4fastcash_pending', JSON.stringify(pendingOffers));
  }, [pendingOffers]);

  const safeShowNotification = (title: string, options?: NotificationOptions) => {
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, options);
          return true;
        } catch {
          if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready
              .then((registration) => {
                registration.showNotification(title, options).catch(() => {});
              })
              .catch(() => {});
          }
        }
      }
    } catch {
      // gracefully fall back to toast alerts
    }
    return false;
  };

  const handleTogglePush = async () => {
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          setPushEnabled(true);
          showToast('Push notifications are active.');
        } else if (Notification.permission !== 'denied' && typeof Notification.requestPermission === 'function') {
          try {
            const permission = await Notification.requestPermission();
            if (permission === 'granted') {
              setPushEnabled(true);
              showToast('Push notifications enabled.');
              safeShowNotification('Signups4FastCash.com alerts active', {
                body: 'New high-value offer alerts will appear here.',
                icon: '/favicon.ico',
              });
            } else {
              setPushEnabled(true);
              showToast('In-app notifications enabled for this session.');
            }
          } catch {
            setPushEnabled(true);
            showToast('In-app notifications enabled for this session.');
          }
        } else {
          setPushEnabled(true);
          showToast('In-app notifications enabled for this session.');
        }
      } else {
        setPushEnabled(true);
        showToast('Browser alerts enabled for this session.');
      }
    } catch {
      setPushEnabled(true);
      showToast('In-app notifications enabled for this session.');
    }
  };

  const handleClaimClick = async (offerId: string) => {
    const adminToken = localStorage.getItem('signups4fastcash_admin_token');
    if (!adminToken) {
      const savedEntries = readMyOfferEntries();
      const existing = savedEntries.find((entry) => entry.offerId === offerId);
      if (!existing) {
        const nextEntries = [...savedEntries, { offerId, status: 'active' as const, updatedAt: new Date().toISOString() }];
        localStorage.setItem('signups4fastcash_my_offers', JSON.stringify(nextEntries));
        setMyOfferIds(nextEntries.map((entry) => entry.offerId));
        if (authUser) {
          try {
            const response = await fetch(`/api/account/offer-entries/${encodeURIComponent(offerId)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'active' }),
            });
            if (!response.ok) throw new Error('The account could not save this offer.');
          } catch (error) {
            console.error('Could not sync the saved offer to the account:', error);
            showToast('Saved on this device, but referral progress could not sync to your account. Check your connection and sign in again.');
            return;
          }
        }
        showToast(authUser
          ? 'Saved to your account and My Offers.'
          : 'Saved to My Offers on this device. Sign in to sync referral progress.');
      }
    }
  };

  const handleApproveOffer = async (
    offerId: string,
    referralCode: string,
    referralUrl: string,
    blastEmail: boolean
  ) => {
    const offerToApprove = pendingOffers.find((o) => o.id === offerId);
    if (!offerToApprove) return;

    const approvedOffer: Offer = {
      ...offerToApprove,
      referralCode,
      referralUrl,
      status: 'live',
      updatedAt: new Date().toISOString(),
    };

    setPendingOffers((prev) => prev.filter((o) => o.id !== offerId));
    setLiveOffers((prev) => [approvedOffer, ...prev]);

    if (blastEmail) {
      const newBlast: EmailBlastLog = {
        id: `blast-${Date.now()}`,
        offerId: approvedOffer.id,
        offerTitle: `${approvedOffer.company} - ${approvedOffer.title}`,
        sentAt: new Date().toISOString(),
        recipientCount: subscribers.length,
        subject: `New offer listed: ${approvedOffer.incentiveAmount} on ${approvedOffer.company}`,
        pushSent: pushEnabled,
      };
      setBlastLogs((prev) => [newBlast, ...prev]);

      if (pushEnabled) {
        safeShowNotification(`New offer approved: ${approvedOffer.company}`, {
          body: `${approvedOffer.incentiveAmount} • ${approvedOffer.title}`,
          icon: '/favicon.ico',
        });
      }
      const response = await fetch('/api/admin/newsletter/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
        body: JSON.stringify({ offerId: approvedOffer.id }),
      }).catch(() => null);
      const result = await response?.json().catch(() => null) as { delivered?: number; error?: string } | null;
      if (response?.ok) {
        showToast(`Offer published. Newsletter delivered to ${result?.delivered || 0} verified subscribers.`);
      } else {
        showToast(result?.error || 'Offer published, but newsletter delivery failed.');
      }
    } else {
      showToast(`Approved & published ${approvedOffer.company} with your referral link.`);
    }

    setActiveTab('offers');
  };

  const handleRejectOffer = (offerId: string) => {
    setPendingOffers((prev) => prev.filter((o) => o.id !== offerId));
    showToast('Removed offer from the pending queue.');
  };

  const handleUpdateLiveOffer = async (offerId: string, updates: Partial<Offer>) => {
    const previousOffers = liveOffers;
    setLiveOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, ...updates, updatedAt: new Date().toISOString() } : o))
    );

    const response = await fetch(`/api/offers/${offerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
      body: JSON.stringify(updates),
    }).catch(() => null);

    if (!response?.ok) {
      setLiveOffers(previousOffers);
      const message = response ? await response.json().catch(() => null) : null;
      showToast(message?.error || 'Could not save the offer. Check the referral URL and try again.');
      return;
    }

    showToast('Updated live referral parameters.');
  };

  const handleDeleteLiveOffer = async (offerId: string) => {
    setLiveOffers((prev) => prev.filter((o) => o.id !== offerId));
    await fetch(`/api/offers/${offerId}`, {
      method: 'DELETE',
      headers: getAdminHeaders(),
    }).catch(() => {});
    showToast('Offer removed from live site.');
  };

  const handleCreateCustomOffer = async (
    newOfferData: Omit<Offer, 'id' | 'clicksCount' | 'conversionsCount' | 'createdAt' | 'updatedAt'>
  ) => {
    const fullOffer: Offer = {
      ...newOfferData,
      id: `custom-${Date.now()}`,
      clicksCount: 0,
      conversionsCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setLiveOffers((prev) => [fullOffer, ...prev]);
    const response = await fetch('/api/offers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
      body: JSON.stringify(fullOffer),
    }).catch(() => null);

    if (!response?.ok) {
      setLiveOffers((prev) => prev.filter((offer) => offer.id !== fullOffer.id));
      const message = response ? await response.json().catch(() => null) : null;
      showToast(message?.error || 'Could not publish the offer. Check the merchant and referral URLs.');
      return;
    }

    showToast(`Published ${fullOffer.company} to Signups4FastCash.com!`);
  };

  const handleSubscribeNewsletter = async (email: string, frequency: 'instant' | 'daily' | 'weekly') => {
    try {
      const response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, frequency }),
      });
      const data = await response.json().catch(() => null) as { error?: string; pendingConfirmation?: boolean; subscriberCount?: number } | null;
      if (!response.ok) {
        showToast(data?.error || 'Could not start your subscription.');
        return;
      }
      const newSub: NewsletterSubscriber = {
        id: `sub-${Date.now()}`,
        email,
        subscribedAt: new Date().toISOString(),
        verified: false,
        frequency,
      };
      setSubscribers((prev) => [newSub, ...prev.filter((subscriber) => subscriber.email !== email)]);
      if (typeof data?.subscriberCount === 'number') setSubscriberCount(data.subscriberCount);
      showToast(data?.pendingConfirmation ? 'Check your email to confirm the alerts.' : `Subscribed ${email} to ${frequency} earning alerts.`);
    } catch {
      showToast('Could not reach the newsletter service. Please try again.');
    }
  };

  const orderedLiveOffers = [...publicOffers].sort(
    (a, b) => randomOfferOrder.indexOf(a.id) - randomOfferOrder.indexOf(b.id),
  );
  const filteredOffers = orderedLiveOffers.filter((offer) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      offer.company.toLowerCase().includes(query) ||
      offer.title.toLowerCase().includes(query) ||
      offer.incentiveAmount.toLowerCase().includes(query) ||
      offer.depositRequired.toLowerCase().includes(query)
    );
  });
  const filteredOfferIds = filteredOffers.map((offer) => offer.id).join(',');

  const shareUrl = 'https://signups4fastcash.com/?utm_source=visitor_share&utm_medium=referral&utm_campaign=share_cta';
  const shareMessage = `I found a comparison site for signup bonuses, cashback, and no-deposit offers. It shows the requirements and fine print before you click: ${shareUrl}`;
  const handleShare = async () => {
    if (navigator.share) {
      await navigator.share({ title: 'Signup bonuses and no-deposit offers', text: shareMessage, url: shareUrl });
      return;
    }
    await navigator.clipboard.writeText(shareMessage);
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2500);
  };
  const handleFinderOffer = (offer: Offer) => {
    setOfferFinderOpen(false);
    setSearchQuery(offer.company);
    window.setTimeout(() => document.getElementById(`offer-card-${offer.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  };

  const handleToggleCompare = (offerId: string) => {
    setComparisonOfferIds((current) => {
      if (current.includes(offerId)) return current.filter((id) => id !== offerId);
      if (current.length >= 3) {
        showToast('Compare up to 3 offers at a time. Remove one to add another.');
        return current;
      }
      return [...current, offerId];
    });
  };

  const handleResumeOffer = (offer: Offer) => {
    void handleClaimClick(offer.id);
    window.open(`/go/${encodeURIComponent(offer.id)}`, '_blank', 'noopener,noreferrer');
  };

  const handleMyOfferStatusChange = async (offerId: string, status: MyOfferStatus) => {
    setMyOfferIds(readMyOfferEntries().map((entry) => entry.offerId));
    let syncError: string | null = null;
    if (authUser) {
      try {
        const response = await fetch(`/api/account/offer-entries/${encodeURIComponent(offerId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(data?.error || 'The account could not save this offer update.');
        }
      } catch (error) {
        console.error('Could not sync offer activity to the account:', error);
        syncError = error instanceof Error ? error.message : 'Offer activity could not sync to the account.';
      }
    }
    if (status !== 'completed') {
      if (syncError) showToast(`${syncError} Referral progress may not show this update.`);
      return;
    }
    const response = await fetch(`/api/offers/${offerId}/completion-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmed: true }),
    }).catch(() => null);
    if (syncError) {
      showToast(`${syncError} Your completion is only saved on this device, so it will not appear in referral progress.`);
      return;
    }
    showToast(response?.ok
      ? 'Thanks — your member-reported completion was saved. Provider payment is not verified.'
      : 'Saved on this device, but we could not send the completion report.');
  };

  const handleMyOfferRemove = async (offerId: string) => {
    if (authUser) {
      const response = await fetch(`/api/account/offer-entries/${offerId}`, { method: 'DELETE' }).catch(() => null);
      if (!response?.ok) {
        showToast('Could not remove this offer from your account. Please try again.');
        return false;
      }
    }
    const remaining = readMyOfferEntries().filter((entry) => entry.offerId !== offerId);
    localStorage.setItem('signups4fastcash_my_offers', JSON.stringify(remaining));
    setMyOfferIds(remaining.map((entry) => entry.offerId));
    showToast('Completed offer removed from My Offers.');
    return true;
  };

  const handleUpdateSiteSettings = async (updates: Partial<SiteSettings>) => {
    const next = { ...siteSettings, ...updates };
    setSiteSettings(next);
    const response = await fetch('/api/site-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
      body: JSON.stringify(updates),
    });
    if (!response.ok) {
      setSiteSettings(siteSettings);
      showToast('Could not save changes. Please try again.');
      return;
    }
    const data = await response.json() as { settings?: SiteSettings };
    if (data.settings) setSiteSettings(data.settings);
    showToast('Changes saved successfully.');
  };

  useEffect(() => {
    const carousel = offersCarouselRef.current;
    if (!carousel) return;
    carousel.scrollLeft = 0;
    const updateScrollControls = () => {
      setCanScrollOffersLeft(carousel.scrollLeft > 1);
      setCanScrollOffersRight(carousel.scrollLeft + carousel.clientWidth < carousel.scrollWidth - 1);
    };
    updateScrollControls();
    carousel.addEventListener('scroll', updateScrollControls, { passive: true });
    window.addEventListener('resize', updateScrollControls);
    return () => {
      carousel.removeEventListener('scroll', updateScrollControls);
      window.removeEventListener('resize', updateScrollControls);
    };
  }, [filteredOfferIds]);

  const scrollOffersCarousel = (direction: -1 | 1) => {
    const carousel = offersCarouselRef.current;
    if (!carousel) return;
    const firstCard = carousel.querySelector<HTMLElement>('[data-offer-carousel-item]');
    const step = firstCard ? firstCard.getBoundingClientRect().width + 16 : carousel.clientWidth * 0.8;
    carousel.scrollTo({ left: carousel.scrollLeft + direction * step, behavior: 'instant' });
  };

  const stopCarouselHoverScroll = () => {
    carouselHoverDirectionRef.current = 0;
    if (carouselHoverFrameRef.current !== null) {
      window.cancelAnimationFrame(carouselHoverFrameRef.current);
      carouselHoverFrameRef.current = null;
    }
  };

  const handleCarouselMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const edgeZone = Math.min(96, bounds.width * 0.12);
    carouselHoverDirectionRef.current = event.clientX < bounds.left + edgeZone
      ? -1
      : event.clientX > bounds.right - edgeZone ? 1 : 0;
    if (carouselHoverDirectionRef.current === 0 || carouselHoverFrameRef.current !== null) return;

    const moveTowardPointer = () => {
      const carousel = offersCarouselRef.current;
      const direction = carouselHoverDirectionRef.current;
      if (!carousel || direction === 0) {
        carouselHoverFrameRef.current = null;
        return;
      }
      const maxScroll = carousel.scrollWidth - carousel.clientWidth;
      if ((direction < 0 && carousel.scrollLeft <= 0) || (direction > 0 && carousel.scrollLeft >= maxScroll)) {
        stopCarouselHoverScroll();
        return;
      }
      carousel.scrollLeft += direction * 8;
      carouselHoverFrameRef.current = window.requestAnimationFrame(moveTowardPointer);
    };
    carouselHoverFrameRef.current = window.requestAnimationFrame(moveTowardPointer);
  };

  const handleCarouselPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const carousel = offersCarouselRef.current;
    if (!carousel || (event.target instanceof Element && event.target.closest('button, a, input, select, textarea'))) return;
    carouselDragRef.current = {
      active: true,
      startX: event.clientX,
      startScrollLeft: carousel.scrollLeft,
      moved: false,
    };
  };

  const handleCarouselPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = carouselDragRef.current;
    const carousel = offersCarouselRef.current;
    if (!drag.active || !carousel) return;
    const distance = event.clientX - drag.startX;
    if (Math.abs(distance) > 6 && !drag.moved) {
      drag.moved = true;
      carousel.style.scrollSnapType = 'none';
      carousel.setPointerCapture(event.pointerId);
    }
    if (drag.moved) carousel.scrollTo({ left: drag.startScrollLeft - distance, behavior: 'instant' });
  };

  const handleCarouselPointerUp = (event: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (carouselDragRef.current.moved && !cancelled) suppressCarouselClickRef.current = true;
    carouselDragRef.current.active = false;
    event.currentTarget.style.scrollSnapType = '';
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  if (isOfferRoute) {
    return <OfferLandingPage />;
  }
  if (isSupportRoute) {
    return (
      <div data-site-theme="custom" className="min-h-screen bg-brand-bg font-sans antialiased">
        <SupportDesk
          signedIn={authUser ? true : undefined}
          onSignIn={() => {
            setAuthModalMode('signin');
            setAuthOpenRequest((request) => request + 1);
          }}
        />
        <AuthModal
          user={authUser}
          onUserChange={handleAuthUserChange}
          openRequest={authOpenRequest}
          mode={authModalMode}
          disabled={recordingMode}
        />
      </div>
    );
  }

  return (
    <div
      data-site-theme="custom"
      style={{
        '--site-background': siteSettings.themeBackgroundColor,
        '--site-accent': siteSettings.themeAccentColor,
        '--site-panel': siteSettings.themePanelColor,
      } as React.CSSProperties}
      className="retro-desktop min-h-screen flex flex-col font-sans antialiased selection:bg-blue-200 selection:text-black lg:pr-[340px]"
    >
      <Navbar
        siteSettings={siteSettings}
        adminSection={adminSection}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenMyOffers={() => setMyOffersOpen(true)}
        onOpenCommunityChat={() => setCommunityChatOpen(true)}
        communityChatOpen={communityChatOpen}
        activeOfferCount={readMyOfferEntries().filter((entry) => entry.status === 'active').length}
        username={authUser?.username}
        avatarUrl={authUser?.avatarUrl}
        userId={authUser?.id}
        onSignIn={() => {
          setAuthModalMode('signin');
          setAuthOpenRequest((request) => request + 1);
        }}
        onShare={() => void handleShare()}
        shareCopied={shareCopied}
        onOpenFinder={() => setOfferFinderOpen(true)}
        onOpenNewsletter={() => setIsNewsletterOpen(true)}
        notifications={notifications}
        onToggleNotificationRead={(notification) => void handleToggleNotificationRead(notification)}
        onAccount={() => setAccountOpen(true)}
        onSignOut={async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          setAuthUser(null);
          setAccountOpen(false);
          handleLockAdmin();
        }}
        onAdminSection={(section) => {
          setAdminSection(section);
          if (isAdminUnlocked) {
            setAdminPanelVisible(true);
            setActiveTab('admin');
            return;
          }
          void handleDelegatedAdminAccess(false).then((unlocked) => {
            if (unlocked) {
              setAdminPanelVisible(true);
              setActiveTab('admin');
            }
          });
        }}
        canAccessAdmin={isAdminUnlocked || canAccessAdmin}
      />

      <AppSidebar
        activeTab={activeTab}
        onOpenTrackingCheck={() => setTrackingCheckOpen(true)}
        showAdmin={isAdminUnlocked || canAccessAdmin}
        onSelect={(section) => {
          if (section !== 'admin') {
            setActiveTab(section);
            return;
          }
          setAdminSection('live');
          if (isAdminUnlocked) {
            setAdminPanelVisible(true);
            setActiveTab('admin');
            return;
          }
          void handleDelegatedAdminAccess(false).then((unlocked) => {
            if (unlocked) {
              setAdminPanelVisible(true);
              setActiveTab('admin');
            }
          });
        }}
      />

      <div className="md:ml-60"><LivePayoutTicker /></div>

      {activeTab === 'offers' && orderedLiveOffers.length > 0 && (
        <div
          role="region"
          aria-label="Featured offer logos"
          className="w-full overflow-hidden bg-[#04080d] md:ml-60 md:w-[calc(100%-15rem)]"
        >
          <div className="logo-marquee-track flex w-max items-center">
            {[0, 1].map((copy) => (
              <div
                key={`offer-logo-row-${copy}`}
                aria-hidden={copy === 1}
                className="flex w-max min-w-[100vw] shrink-0 items-center justify-around gap-3 px-3 py-2 sm:gap-4 sm:px-6"
              >
                {orderedLiveOffers.map((offer) => (
                  <CompanyLogo
                    key={`${copy}-${offer.id}`}
                    companyName={offer.company}
                    slug={offer.companySlug}
                    logoUrl={offer.logoUrl}
                    size="sm"
                    loading="eager"
                    bare
                    className="!h-12 !w-12 shrink-0 overflow-hidden rounded-2xl sm:!h-14 sm:!w-14"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {installHelpOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setInstallHelpOpen(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
            className="w-full max-w-md rounded-2xl border border-cyan-300/25 bg-[#101722] p-5 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="install-help-title" className="text-lg font-bold text-white">Add Signups4FastCash to your home screen</h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  {/iPhone|iPad|iPod/i.test(navigator.userAgent)
                    ? 'In Safari, tap Share, then choose “Add to Home Screen.”'
                    : /Android/i.test(navigator.userAgent)
                      ? 'Open your browser menu and choose “Install app” or “Add to Home screen.”'
                      : 'Use the install icon in your browser’s address bar, or choose “Install” from its menu.'}
                </p>
              </div>
              <button type="button" onClick={() => setInstallHelpOpen(false)} aria-label="Close installation help" className="rounded-lg p-2 text-zinc-400 hover:bg-white/10 hover:text-white">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-4 text-xs text-zinc-400">This adds the website to your device; it does not install a separate Play Store or App Store app.</p>
          </section>
        </div>
      )}

      <main className="flex-1 pb-16 md:ml-60 md:pb-0">
        {activeTab === 'games' && (
          <GamesPanel
            signedIn={Boolean(authUser)}
            inviteLobbyId={pvpInviteId}
            onSignIn={() => {
              setAuthModalMode('signin');
              setAuthOpenRequest((request) => request + 1);
            }}
          />
        )}
        {activeTab === 'daily' && (
          <DailySpinPage
            signedIn={Boolean(authUser)}
            onSignIn={() => {
              setAuthModalMode('signin');
              setAuthOpenRequest((request) => request + 1);
            }}
          />
        )}
        {activeTab === 'wallet' && (
          <WalletDashboard
            signedIn={Boolean(authUser)}
            paypalEmail={authUser?.paypalEmail}
            onSignIn={() => {
              setAuthModalMode('signin');
              setAuthOpenRequest((request) => request + 1);
            }}
          />
        )}
        {activeTab === 'referrals' && (
          <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
            <ReferralDashboard
              signedIn={Boolean(authUser)}
              onSignIn={() => {
                setAuthModalMode('signin');
                setAuthOpenRequest((request) => request + 1);
              }}
            />
          </div>
        )}
        {activeTab === 'offers' && <MyOffers
          offers={liveOffers}
          trackedOfferIds={myOfferIds}
          open={myOffersOpen}
          onClose={() => setMyOffersOpen(false)}
          onSignIn={() => {
            setMyOffersOpen(false);
            setAuthModalMode('signin');
            setAuthOpenRequest((request) => request + 1);
          }}
          isSignedIn={Boolean(authUser)}
          onResume={handleResumeOffer}
          onStatusChange={handleMyOfferStatusChange}
          onRemove={handleMyOfferRemove}
        />}
        {activeTab === 'offers' && (
          <div>
            <Hero
              siteSettings={siteSettings}
              onOpenFinder={() => setOfferFinderOpen(true)}
              onInstallApp={isInstalled ? undefined : () => void handleInstallApp()}
              totalOffersCount={publicOffers.length}
              onOpenNewsletter={() => setIsNewsletterOpen(true)}
              onStartEarning={() => {
                if (authUser) {
                  document.getElementById('offers')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  return;
                }
                setAuthModalMode('signup');
                setAuthOpenRequest((request) => request + 1);
              }}
            />

            <div className="mx-auto max-w-7xl space-y-4 px-4 pb-7 sm:px-6 lg:px-8" id="offers">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-bold uppercase tracking-wider text-[#f1e6cf]" aria-live="polite">
                    Available Offers ({filteredOffers.length})
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                </div>
                <span className="text-xs font-mono text-zinc-500 hidden sm:inline">
                  Requirements and availability can change on the merchant site
                </span>
              </div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0e121a] px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-white">Compare offers side by side</p>
                  <p className="mt-0.5 text-xs text-zinc-400">Choose up to 3 to compare rewards, deposits, ID checks, and timing.</p>
                </div>
                <div className="flex items-center gap-2">
                  {comparisonOfferIds.length > 0 && (
                    <button type="button" onClick={() => setComparisonOfferIds([])} className="min-h-10 rounded-lg px-3 text-xs font-semibold text-zinc-400 hover:bg-white/5 hover:text-white">
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setComparisonOpen(true)}
                    disabled={comparisonOffers.length < 2}
                    className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-[#06131a] hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                    Compare ({comparisonOffers.length})
                  </button>
                </div>
              </div>

              {filteredOffers.length === 0 ? (
                <div className="p-12 text-center rounded-xl bg-[#0e121a] border border-white/[0.08]">
                  <div className="w-10 h-10 rounded-lg bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-3">
                    $
                  </div>
                  <h3 className="text-base font-bold text-white">No Matching Offers Found</h3>
                  <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                    No available offers match the selected company.
                  </p>
                  <button
                    onClick={() => setSearchQuery('')}
                    className="mt-4 px-3 py-1.5 rounded bg-white/10 text-xs font-mono text-white hover:bg-white/20"
                  >
                    Show all offers
                  </button>
                </div>
              ) : (
                <div className="relative mx-auto max-w-7xl">
                  <button
                    type="button"
                    onClick={() => scrollOffersCarousel(-1)}
                    disabled={!canScrollOffersLeft}
                    aria-label="Show previous offers"
                    className="focus-ring absolute left-0 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#10141d]/95 text-zinc-200 shadow-lg transition-colors hover:border-cyan-300/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 lg:flex"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollOffersCarousel(1)}
                    disabled={!canScrollOffersRight}
                    aria-label="Show next offers"
                    className="focus-ring absolute right-0 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#10141d]/95 text-zinc-200 shadow-lg transition-colors hover:border-cyan-300/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 lg:flex"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                  <div
                      ref={offersCarouselRef}
                      id="offers-carousel"
                      className="flex cursor-grab select-none justify-start touch-pan-x items-start snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-smooth pl-0 pr-1 pb-4 active:cursor-grabbing [scrollbar-color:rgba(148,163,184,.35)_transparent] [scrollbar-width:thin] lg:mx-14"
                      onPointerDown={handleCarouselPointerDown}
                      onPointerMove={handleCarouselPointerMove}
                      onPointerUp={handleCarouselPointerUp}
                      onPointerCancel={(event) => handleCarouselPointerUp(event, true)}
                      onMouseMove={handleCarouselMouseMove}
                      onMouseLeave={stopCarouselHoverScroll}
                      onClickCapture={(event) => {
                        if (!suppressCarouselClickRef.current) return;
                        suppressCarouselClickRef.current = false;
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                          event.preventDefault();
                          scrollOffersCarousel(event.key === 'ArrowLeft' ? -1 : 1);
                        } else if (event.key === 'Home' || event.key === 'End') {
                          event.preventDefault();
                          offersCarouselRef.current?.scrollTo({
                            left: event.key === 'Home' ? 0 : event.currentTarget.scrollWidth,
                            behavior: 'instant',
                          });
                        }
                      }}
                      tabIndex={0}
                      role="region"
                      aria-roledescription="offer carousel"
                      aria-label="Available offers carousel"
                    >
                      {filteredOffers.map((offer) => (
                        <div key={offer.id} data-offer-carousel-item className="min-w-0 shrink-0 basis-[43vw] snap-start self-start sm:basis-[25%] lg:basis-[18%] xl:basis-[14%]">
                          <OfferCard
                            offer={offer}
                            onMoreInfo={setSelectedOffer}
                          />
                        </div>
                      ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 lg:hidden">
                    <button
                      type="button"
                      onClick={() => scrollOffersCarousel(-1)}
                      disabled={!canScrollOffersLeft}
                      aria-label="Show previous offers"
                      className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-[#10141d] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-300/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span className="hidden sm:inline">Previous</span>
                    </button>
                    <p className="text-center text-[10px] font-mono text-zinc-500">
                      Swipe, drag, or use the arrows to browse
                    </p>
                    <button
                      type="button"
                      onClick={() => scrollOffersCarousel(1)}
                      disabled={!canScrollOffersRight}
                      aria-label="Show next offers"
                      className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-[#10141d] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-300/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <TrustAndFaq siteSettings={siteSettings} />
          </div>
        )}
        {activeTab === 'admin' && isAdminUnlocked && adminPanelVisible && (
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <AdminDashboard
                initialView={adminSection === 'blasts' ? 'email' : 'offers'}
                pendingOffers={pendingOffers}
                liveOffers={liveOffers}
                subscribers={subscribers}
                subscriberCount={subscriberCount}
                subscriberLoadError={subscriberLoadError}
                subscribersLoading={subscribersLoading}
                onRefreshSubscribers={() => setSubscriberRefreshKey((key) => key + 1)}
                onApproveOffer={handleApproveOffer}
                onRejectOffer={handleRejectOffer}
                onUpdateLiveOffer={handleUpdateLiveOffer}
                onDeleteLiveOffer={handleDeleteLiveOffer}
                onCreateCustomOffer={handleCreateCustomOffer}
                blastLogs={blastLogs}
                siteSettings={siteSettings}
                onUpdateSiteSettings={handleUpdateSiteSettings}
                isOwnerAdmin={isOwnerAdmin}
                adminUsernames={adminUsernames}
                onUpdateAdminUsernames={handleUpdateAdminUsernames}
              />
          </div>
        )}

      </main>

      <NewsletterModal
        isOpen={isNewsletterOpen}
        onClose={() => setIsNewsletterOpen(false)}
        onSubscribe={handleSubscribeNewsletter}
        subscriberCount={subscriberCount}
      />

      <AuthModal
        user={authUser}
        onUserChange={handleAuthUserChange}
        openRequest={authOpenRequest}
        mode={authModalMode}
        disabled={recordingMode}
      />
      {accountOpen && authUser && (
        <AccountPanel user={authUser} onUserChange={setAuthUser} onClose={() => setAccountOpen(false)} />
      )}

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 p-4 rounded-xl bg-[#10141d] border border-[#00f2fe]/40 text-white text-xs font-mono shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-3 duration-200">
          <div className="w-6 h-6 rounded-full bg-[#00f2fe]/10 text-[#00f2fe] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="max-w-xs">{toastMessage}</span>
        </div>
      )}
      <div className="md:ml-60">
        <Footer
          siteSettings={siteSettings}
          onOpenNewsletter={() => setIsNewsletterOpen(true)}
          onTogglePush={handleTogglePush}
          pushEnabled={pushEnabled}
          onOpenLegal={setLegalSection}
          onSelectOffers={() => {
            setActiveTab('offers');
          }}
          onSelectAdmin={() => {
            if (!authUser) {
              setAuthModalMode('signin');
              setAuthOpenRequest((request) => request + 1);
              return;
            }
            if (isAdminUnlocked) {
              setAdminPanelVisible(true);
              setActiveTab('admin');
              return;
            }
            setAdminSection('live');
            void handleDelegatedAdminAccess(true);
          }}
          isAdminUnlocked={isAdminUnlocked}
        />
      </div>

      <LegalModal section={legalSection} onClose={() => setLegalSection(null)} />
      {offerFinderOpen && <OfferFinder offers={publicOffers} onViewOffer={handleFinderOffer} onClose={() => setOfferFinderOpen(false)} />}
      {selectedOffer && (
        <OfferDetailsModal
          offer={selectedOffer}
          onClose={() => setSelectedOffer(null)}
          onClaimClick={handleClaimClick}
          isCompared={comparisonOfferIds.includes(selectedOffer.id)}
          onToggleCompare={handleToggleCompare}
        />
      )}
      {comparisonOpen && comparisonOffers.length >= 2 && (
        <OfferComparison
          offers={comparisonOffers}
          onClose={() => setComparisonOpen(false)}
          onRemove={(offerId) => {
            setComparisonOfferIds((current) => current.filter((id) => id !== offerId));
            if (comparisonOffers.length <= 2) setComparisonOpen(false);
          }}
          onViewOffer={(offerId) => {
            const offer = comparisonOffers.find((candidate) => candidate.id === offerId);
            setComparisonOpen(false);
            if (offer) setSelectedOffer(offer);
          }}
        />
      )}
      {trackingCheckOpen && <TrackingCheck onClose={() => setTrackingCheckOpen(false)} />}
      <CommunityChat
        persistent
        isOpen={communityChatOpen}
        onOpenChange={setCommunityChatOpen}
        username={authUser?.username}
        userId={authUser?.id}
        avatarUrl={authUser?.avatarUrl}
      />
    </div>
  );
}
