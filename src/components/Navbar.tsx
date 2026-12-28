import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  HelpCircle,
  Mail,
  ShieldCheck,
  ShieldAlert,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Store,
  Send,
  Menu,
  X,
  Wallet,
  KeyRound,
  Trash2,
  RotateCcw,
  User
} from 'lucide-react';
import { KeyToolModal } from './KeyToolModal';

interface NavbarProps {
  currentSection: string;
  onNavigate: (section: string) => void;
  isAdmin: boolean;
  onAdminLogout: () => void;
  /** Ends the session (user or admin) and returns to the Auth page. */
  onLogout?: () => void;
  telegramUrl?: string;
  telegramSupportUrl?: string;
  /** Admin's own Telegram @username (Admin → Help). */
  telegramAdminId?: string;
  /** Connected bot @username — fallback deep link when no admin handle. */
  telegramBotUsername?: string;
  websiteName?: string;
  websiteLogoUrl?: string;
  navbarStoreText?: string;
  navbarRulesText?: string;
  navbarTrackText?: string;
  navbarFaqText?: string;
  navbarSupportText?: string;
  navbarTelegramText?: string;
  navbarAdminText?: string;
  navbarMenuText?: string;
  navbarCloseText?: string;
  navbarTagline?: string;
  navbarStoreDescription?: string;
  navbarRulesDescription?: string;
  navbarTrackDescription?: string;
  navbarFaqDescription?: string;
  navbarSupportDescription?: string;
  navbarTelegramDescription?: string;
  navbarAdminDescription?: string;
  rulesTitle?: string;
  rulesSubtitle?: string;
  rulesDoneText?: string;
  setupChannelUrl?: string;
  showUserMenu?: boolean;
  showAdminMenu?: boolean;
  showStoreItem?: boolean;
  showRulesItem?: boolean;
  showTrackItem?: boolean;
  showFaqItem?: boolean;
  showSupportItem?: boolean;
  showTelegramItem?: boolean;
  /** Wallet top-up entry (signed-in resellers only). */
  showBalanceItem?: boolean;
  /** Generate Key entry (signed-in resellers only). */
  showGenerateItem?: boolean;
  /** Signed-in wallet balance — shown as a chip in the navbar (null = guest). */
  walletBalance?: number | null;
  /** Signed-in username shown in the sidebar account footer. */
  userName?: string;
  /** Signed-in reseller's account key — enables Menu → Key Tools. */
  userKey?: string;
  /** License keys this account generated — Delete/Reset Key ownership. */
  userOwnedKeys?: string[];
  /** Overrides what the Menu button does — the admin panel uses this so the
      navbar button opens the admin sidebar instead of the user drawer. */
  menuAction?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentSection,
  onNavigate,
  isAdmin,
  onAdminLogout,
  onLogout,
  telegramUrl = '',
  telegramSupportUrl = '',
  telegramAdminId = '',
  telegramBotUsername = '',
  websiteName = 'Game Panel',
  websiteLogoUrl = '/logo.jpg',
  navbarStoreText = 'Store',
  navbarRulesText = 'Follow Rules',
  navbarTrackText = 'Track Order',
  navbarFaqText = 'FAQ',
  navbarSupportText = 'Support',
  navbarTelegramText = 'Telegram Support',
  navbarAdminText = 'Admin',
  navbarMenuText = 'Menu',
  navbarCloseText = 'Close',
  navbarTagline = 'Instant Digital License & Key Portal',
  navbarStoreDescription = 'Products & Licenses',
  navbarRulesDescription = 'Flag Ban Safety',
  navbarTrackDescription = 'Find Key by Order ID',
  navbarFaqDescription = 'Frequently Asked Questions',
  navbarSupportDescription = 'Contact & Ticket',
  navbarTelegramDescription = 'Telegram Support',
  navbarAdminDescription = 'Login to Control Panel',
  rulesTitle = 'Follow Rules',
  rulesSubtitle = 'Flag Ban Safety Notice',
  rulesDoneText = 'Done & Close',
  setupChannelUrl = '',
  showUserMenu = true,
  showAdminMenu = true,
  showStoreItem = true,
  showRulesItem = true,
  showTrackItem = true,
  showFaqItem = true,
  showSupportItem = true,
  showTelegramItem = true,
  showBalanceItem = true,
  showGenerateItem = true,
  walletBalance = null,
  userName = '',
  userKey = '',
  userOwnedKeys = [],
  menuAction
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  // Menu → Delete Key / Reset Key — signed-in resellers only.
  const [keyToolMode, setKeyToolMode] = useState<'delete' | 'reset' | null>(null);
  // Wallet entries only exist for a signed-in reseller account.
  const showWalletItems = showUserMenu && walletBalance !== null && walletBalance !== undefined;
  // Each wallet entry can still be switched off individually by the admin.
  const showBalanceEntry = showWalletItems && showBalanceItem;
  const showGenerateEntry = showWalletItems && showGenerateItem;
  // Key Tools stay reachable even when every wallet entry is switched off.
  const showKeyTools = showWalletItems && Boolean(userKey);
  const hasUserMenuItems = showUserMenu && (
    showStoreItem || showRulesItem || showTrackItem || showFaqItem || showSupportItem || showTelegramItem ||
    showBalanceEntry || showGenerateEntry || showKeyTools
  );
  // Auth / account entries are never listed in the menu; the Store itself
  // opens the login gate whenever a signed-out visitor tries to enter.
  // The Admin entry stays when the store items are hidden, and the Menu
  // button also appears for Logout alone.
  const hasMenuItems = hasUserMenuItems || showAdminMenu || Boolean(onLogout);

  useEffect(() => {
    if (!showRulesModal) return;
    const previousOverflow = document.body.style.overflow;
    const previousTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.touchAction = previousTouchAction;
    };
  }, [showRulesModal]);

  // Sidebar drawer — locks page scroll while open and closes on ESC.
  useEffect(() => {
    if (!isMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.touchAction = previousTouchAction;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  const handleNav = (section: string) => {
    onNavigate(section);
    setIsMenuOpen(false);
  };

  /* -------------------------------------------------------------------------
     Sidebar row — 40px items, icon + label + optional description / count
     badge, and a right-edge accent bar on the active entry (reference spec).
     ------------------------------------------------------------------------- */
  type MenuRow = {
    active?: boolean;
    icon: React.ReactNode;
    label: string;
    description?: string;
    onClick?: () => void;
    href?: string;
    tone?: 'default' | 'accent' | 'danger';
    badge?: string;
  };

  const menuRow = ({
    active = false,
    icon,
    label,
    description,
    onClick,
    href,
    tone = 'default',
    badge
  }: MenuRow) => {
    const toneClass =
      tone === 'danger'
        ? 'text-rose-400 hover:bg-rose-500/10 hover:text-rose-300'
        : tone === 'accent'
          ? 'text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300'
          : active
            ? 'bg-emerald-500/15 text-emerald-400'
            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white';

    const iconClass = active
      ? 'bg-emerald-500/20 text-emerald-400'
      : tone === 'danger'
        ? 'bg-rose-500/10 text-rose-400'
        : tone === 'accent'
          ? 'bg-emerald-500/10 text-emerald-400'
          : 'bg-white/[0.06] text-slate-400 group-hover:text-slate-300';

    const inner = (
      <>
        <span className={`grid place-items-center w-8 h-8 rounded-lg shrink-0 transition-colors ${iconClass}`}>
          {icon}
        </span>
        <span className="flex-1 min-w-0 text-left truncate text-[13px] font-bold">{label}</span>
        {badge ? (
          <span className="shrink-0 min-w-[20px] h-5 px-1.5 grid place-items-center rounded-md bg-white/[0.08] text-[10px] font-black font-mono text-slate-400">
            {badge}
          </span>
        ) : null}
        {description ? (
          <span className="shrink-0 max-w-[44%] truncate text-[10px] font-medium tracking-wide text-slate-600">
            {description}
          </span>
        ) : null}
        {active && (
          <span className="absolute right-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-l-full bg-emerald-500" />
        )}
      </>
    );

    const cls = `group relative flex items-center gap-2.5 w-full h-10 pl-2 pr-3 rounded-xl transition-colors ${toneClass}`;

    return href ? (
      <a key={label} href={href} target="_blank" rel="noreferrer" onClick={onClick} className={cls}>
        {inner}
      </a>
    ) : (
      <button key={label} type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  };

  const sectionLabel = (text: string) => (
    <div className="px-3 pb-1.5 pt-1 text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
      {text}
    </div>
  );

  // Account footer (avatar + name + logout) for signed-in resellers / admins.
  const showAccountFooter = (showWalletItems || isAdmin) && Boolean(onLogout);
  const accountName = userName.trim() || (isAdmin ? 'Administrator' : 'Guest');

  /* -------------------------------------------------------------------------
     Telegram deep link — the NEED HELP card must open Telegram itself (app or
     web), never a plain website. Order: admin @username → connected bot →
     an already-Telegram configured URL → t.me.
     ------------------------------------------------------------------------- */
  const stripAt = (v?: string) => String(v || '').trim().replace(/^@+/, '');
  const telegramDeepLink = (() => {
    const admin = stripAt(telegramAdminId);
    // A bare numeric Telegram user id has no t.me chat link — only handles do.
    if (admin && !/^\d+$/.test(admin)) return `https://t.me/${admin}`;
    const bot = stripAt(telegramBotUsername);
    if (bot) return `https://t.me/${bot}`;
    const configured = String(telegramSupportUrl || telegramUrl || '').trim();
    if (/^(https?:\/\/)?(t\.me|tg:)/i.test(configured)) {
      return /^https?:/i.test(configured) ? configured : `https://${configured.replace(/^\/+/, '')}`;
    }
    return 'https://t.me';
  })();

  return (
    <header className="sticky top-0 z-50 glass-navbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          
          {/* Brand Logo */}
          <div 
            onClick={() => handleNav(showUserMenu ? 'home' : 'admin-login')}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer group select-none"
          >
            <div className="relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl overflow-hidden bg-white/5 border border-white/10 group-hover:scale-105 transition-all duration-300 shrink-0 glass-light">
              <img 
                src={websiteLogoUrl || '/logo.jpg'} 
                alt="Game Panel Logo" 
                className="w-full h-full object-cover rounded-xl sm:rounded-2xl"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base sm:text-xl tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                  {websiteName}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">{navbarTagline}</p>
            </div>
          </div>

          {/* Right Action Items */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Menu Button — always labelled "Menu". In the admin panel it
                opens the admin sidebar (menuAction); elsewhere it opens the
                user drawer, which carries its own close (X). */}
            {hasMenuItems && <button
              onClick={() => (menuAction ? menuAction() : setIsMenuOpen(true))}
              aria-label={navbarMenuText}
              aria-expanded={menuAction ? undefined : isMenuOpen}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl btn-glass text-white font-bold text-xs sm:text-sm active:scale-95"
            >
              <Menu className="w-4 h-4 text-emerald-400" />
              <span>{navbarMenuText}</span>
            </button>}
          </div>
        </div>

        {/* Sidebar Drawer — full-height slide-in menu (reference design) */}
        {isMenuOpen && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[9998] flex" role="dialog" aria-modal="true" aria-label={navbarMenuText}>
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/60 animate-fadeIn"
              onClick={() => setIsMenuOpen(false)}
              aria-hidden="true"
            />

            {/* Panel */}
            <aside className="relative flex h-full w-[300px] max-w-[88vw] flex-col bg-[#0b101c] border-r border-white/[0.08] shadow-[8px_0_40px_rgba(0,0,0,0.55)] animate-slideInLeft">
              {/* Brand header + close button */}
              <div className="flex items-center justify-between gap-2 h-16 shrink-0 px-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl overflow-hidden bg-white/5 border border-white/10 shrink-0">
                    <img
                      src={websiteLogoUrl || '/logo.jpg'}
                      alt={`${websiteName} logo`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-white truncate">{websiteName}</div>
                    <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 truncate">{navbarTagline}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(false)}
                  aria-label={navbarCloseText}
                  className="shrink-0 p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Sections */}
              <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 py-4 space-y-4">
                {/* Main */}
                <div>
                  {sectionLabel('Main')}
                  <div className="space-y-1">
                    {showUserMenu && showStoreItem && menuRow({
                      active: currentSection === 'home',
                      icon: <Store className="w-4 h-4" />,
                      label: navbarStoreText,
                      description: navbarStoreDescription,
                      onClick: () => handleNav('home')
                    })}
                    {showBalanceEntry && menuRow({
                      active: currentSection === 'balance',
                      icon: <Wallet className="w-4 h-4" />,
                      label: 'Balance',
                      description: 'Top-up & History',
                      onClick: () => handleNav('balance')
                    })}
                    {showGenerateEntry && menuRow({
                      active: currentSection === 'generate',
                      icon: <KeyRound className="w-4 h-4" />,
                      label: 'Generate Key',
                      description: 'Keys from Balance',
                      onClick: () => handleNav('generate')
                    })}
                  </div>
                </div>

                {/* Explore */}
                {showUserMenu && (showRulesItem || showTrackItem || showFaqItem) && (
                  <div>
                    {sectionLabel('Explore')}
                    <div className="space-y-1">
                      {showRulesItem && menuRow({
                        icon: <ShieldAlert className="w-4 h-4" />,
                        label: navbarRulesText,
                        description: navbarRulesDescription,
                        onClick: () => { setIsMenuOpen(false); setShowRulesModal(true); }
                      })}
                      {showTrackItem && menuRow({
                        active: currentSection === 'lookup',
                        icon: <Search className="w-4 h-4" />,
                        label: navbarTrackText,
                        description: navbarTrackDescription,
                        onClick: () => handleNav('lookup')
                      })}
                      {showFaqItem && menuRow({
                        active: currentSection === 'faq',
                        icon: <HelpCircle className="w-4 h-4" />,
                        label: navbarFaqText,
                        description: navbarFaqDescription,
                        onClick: () => handleNav('faq')
                      })}
                    </div>
                  </div>
                )}

                {/* Support */}
                {showUserMenu && (showSupportItem || showTelegramItem) && (
                  <div>
                    {sectionLabel('Support')}
                    <div className="space-y-1">
                      {showSupportItem && menuRow({
                        active: currentSection === 'contact',
                        icon: <Mail className="w-4 h-4" />,
                        label: navbarSupportText,
                        description: navbarSupportDescription,
                        onClick: () => handleNav('contact')
                      })}
                      {showTelegramItem && menuRow({
                        icon: <Send className="w-4 h-4" />,
                        label: navbarTelegramText,
                        description: navbarTelegramDescription,
                        href: telegramDeepLink,
                        onClick: () => setIsMenuOpen(false)
                      })}
                    </div>
                  </div>
                )}

                {/* Key Tools — Delete Key / Reset Key for this account */}
                {showKeyTools && (
                  <div>
                    {sectionLabel('Key Tools')}
                    <div className="space-y-1">
                      {menuRow({
                        icon: <Trash2 className="w-4 h-4" />,
                        label: 'Delete Key',
                        description: 'Remove from stock',
                        tone: 'danger',
                        onClick: () => { setIsMenuOpen(false); setKeyToolMode('delete'); }
                      })}
                      {menuRow({
                        icon: <RotateCcw className="w-4 h-4" />,
                        label: 'Reset Key',
                        description: 'Back to unused',
                        tone: 'accent',
                        onClick: () => { setIsMenuOpen(false); setKeyToolMode('reset'); }
                      })}
                    </div>
                  </div>
                )}

                {/* Admin + Logout — divider rows */}
                {(showAdminMenu || (Boolean(onLogout) && !showAccountFooter)) && (
                  <div className="pt-3 border-t border-white/[0.06] space-y-1">
                    {showAdminMenu && menuRow({
                      active: isAdmin && currentSection === 'admin',
                      icon: <LayoutDashboard className="w-4 h-4" />,
                      label: navbarAdminText,
                      description: navbarAdminDescription,
                      tone: 'accent',
                      badge: isAdmin ? 'Open' : undefined,
                      onClick: () => handleNav(isAdmin ? 'admin' : 'admin-login')
                    })}
                    {onLogout && !showAccountFooter && menuRow({
                      icon: <LogOut className="w-4 h-4" />,
                      label: 'Logout',
                      description: 'End your session',
                      tone: 'danger',
                      onClick: () => { setIsMenuOpen(false); onLogout(); }
                    })}
                  </div>
                )}

                {/* CTA card */}
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3.5 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">Need help?</div>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Setup, payment or key issues? Our team replies fast on Telegram.
                  </p>
                  <div className="flex gap-2">
                    {setupChannelUrl.trim() && (
                      <a
                        href={setupChannelUrl.trim()}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setIsMenuOpen(false)}
                        className="flex-1 h-8 grid place-items-center rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-black transition-colors"
                      >
                        Setup Guide
                      </a>
                    )}
                    <a
                      href={telegramDeepLink}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setIsMenuOpen(false)}
                      className="flex-1 h-8 grid place-items-center rounded-lg bg-white/[0.06] text-slate-300 hover:text-white text-[11px] font-black transition-colors"
                    >
                      Telegram
                    </a>
                  </div>
                </div>
              </div>

              {/* Account footer — avatar + name + logout */}
              <div className="shrink-0 border-t border-white/[0.08] p-3">
                {showAccountFooter ? (
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full grid place-items-center bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs font-black uppercase shrink-0">
                      {accountName.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-white truncate">{accountName}</div>
                      <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                        {isAdmin ? 'Admin session' : 'Reseller account'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setIsMenuOpen(false); onLogout?.(); }}
                      aria-label="Logout"
                      className="p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 px-1">
                    <div className="w-9 h-9 rounded-full grid place-items-center bg-white/[0.06] border border-white/[0.08] text-slate-400 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-slate-300 truncate">Guest session</div>
                      <div className="text-[10px] uppercase tracking-[0.16em] text-slate-600">Login to buy &amp; track</div>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>, document.body)}
      </div>

      {/* Menu → Delete Key / Reset Key */}
      <KeyToolModal
        mode={keyToolMode}
        onClose={() => setKeyToolMode(null)}
        userKey={userKey}
        userName={userName}
        ownedKeys={userOwnedKeys}
      />

      {showRulesModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-2xl overscroll-none" role="dialog" aria-modal="true" aria-label="Follow Rules" onWheel={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()}>
          <div className="relative flex w-full max-w-lg h-[min(760px,calc(100dvh-24px))] sm:h-[min(760px,calc(100dvh-40px))] flex-col overflow-hidden rounded-3xl glass-deep border border-white/10 shadow-2xl shadow-black/80">
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-7 py-5 border-b border-white/10"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center"><ShieldAlert className="w-5 h-5" /></div><div><h3 className="text-base font-extrabold text-white">{rulesTitle}</h3><p className="text-[11px] text-slate-400">{rulesSubtitle}</p></div></div><button onClick={()=>setShowRulesModal(false)} className="p-2 rounded-xl bg-black/80 backdrop-blur-md text-slate-400 hover:text-white hover:bg-black/90 border border-white/10 transition-all" aria-label="Close rules"><X className="w-4 h-4" /></button></div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7 py-5 text-sm leading-7 text-slate-300"><div className="rounded-2xl glass-orange border border-white/10 p-5 space-y-3"><p className="text-center text-lg font-extrabold text-emerald-400">📣 Flag Ban Safety 📣</p><p className="font-extrabold text-white">❗️ IMPORTANT NOTICE – Follow These Rules ❗️</p><p>Guys, please follow these rules strictly 🔺</p><p>🔥 <strong className="text-white">Aimbot is very powerful</strong><br />So don’t misuse it and don’t play like a hacker.</p><p>💀 Don’t play aggressive<br />💀 Don’t kill Rank Pushers<br />💀 Don’t show off</p><p>🎯 <strong className="text-white">Kill Limit: 7–8 only</strong><br />🇺🇸 Play safe<br />📍 Maintain distance<br />📉 Avoid reports at any cost</p><div className="pt-2 border-t border-white/10"><p className="font-extrabold text-white">Remember:</p><p>Play smart = <span className="text-emerald-400 font-bold">Safe ID</span></p><p>Show off = <span className="text-rose-400 font-bold">Flag Ban ❌</span></p></div><p className="text-center font-extrabold text-white pt-2">Stay low. Stay safe</p></div></div>
            <div className="shrink-0 border-t border-white/10 px-5 sm:px-7 py-3 space-y-2">
              {setupChannelUrl.trim() && (
                <a href={setupChannelUrl.trim()} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs border border-emerald-400 transition-all shadow-lg shadow-emerald-500/20">Setup Guide</a>
              )}
              <button onClick={()=>setShowRulesModal(false)} className="w-full py-3 rounded-xl bg-black/80 backdrop-blur-md text-slate-300 font-extrabold text-xs transition-all">{rulesDoneText}</button>
            </div>
          </div>
        </div>, document.body)}
    </header>
  );
};
