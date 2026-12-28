import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard, 
  Package, 
  Clock, 
  DollarSign, 
  Key, 
  Tag, 
  ShoppingBag, 
  Settings as SettingsIcon, 
  Plus, 
  Trash2, 
  Edit, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  Upload, 
  ShieldCheck, 
  ExternalLink,
  LogOut,
  RefreshCw,
  Gift,
  Zap,
  CalendarDays,
  Timer,
  BarChart3,
  Globe2,
  Download,
  Users,
  Ban,
  LogIn,
  HelpCircle,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2 as CheckCircle2Icon,
  Ticket,
  UserPlus
} from 'lucide-react';
import { Product, Duration, Price, LicenseKey, TrialKey, Coupon, Order, Settings, PreBooking, ApkDownloadLink, BalancePackage, BalanceOrder, StockTicket } from '../types';
import { AdminAnalytics } from './AdminAnalytics';
import { AppUser, fetchUsers, usersFromData, setUserBlocked, deleteUserAccount, setUserBalance, createUserByAdmin } from '../lib/auth';
import { THEMES, applyTheme, normalizeTheme, type ThemeId } from '../lib/themes';
import { subscribeToPath } from '../lib/firebase';
import { 
  pushData, 
  updateData, 
  deleteData, 
  setData,
  getData,
  deleteTrialKeyFromDb,
  clearTrialKeysFromDb,
  uploadProductLogo,
  uploadWebsiteLogo
} from '../lib/firebase';
import { Wallet } from 'lucide-react';

interface AdminPortalProps {
  products: Product[];
  durations: Duration[];
  prices: Price[];
  licenseKeys: LicenseKey[];
  trialKeys?: TrialKey[];
  coupons: Coupon[];
  preBookings: PreBooking[];
  orders: Order[];
  settings: Settings;
  /** True once the first settings/website snapshot has arrived from Firebase. */
  settingsReady?: boolean;
  isAdminLoggedIn: boolean;
  onAdminLoginSuccess: () => void;
  onAdminLogout: () => void;
  /** Controlled state for the mobile/admin nav drawer — set by App so the
      navbar Menu button can open it. Omit to keep it internal. */
  navOpen?: boolean;
  onNavOpenChange?: (open: boolean) => void;
}

/* ---------------------------------------------------------------------------
   Sidebar navigation model — grouped sections with live count badges,
   following the reference sidebar spec (label groups, 40px items, accent bar).
   --------------------------------------------------------------------------- */
type AdminTabId =
  | 'dashboard' | 'analytics' | 'products' | 'durations' | 'prices' | 'balance'
  | 'keys' | 'trials' | 'coupons' | 'prebookings' | 'orders'
  | 'settings' | 'help' | 'tickets' | 'admin-console' | 'website' | 'apk-links' | 'users';

type AdminNavCountKey = 'products' | 'keys' | 'trials' | 'coupons' | 'orders' | 'prebookings' | 'users' | 'tickets';

type AdminNavItem = {
  id: AdminTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  countKey?: AdminNavCountKey;
};

const ADMIN_NAV: { section: string; items: AdminNavItem[] }[] = [
  {
    section: 'Main',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 }
    ]
  },
  {
    section: 'Catalog',
    items: [
      { id: 'products', label: 'Products', icon: Package, countKey: 'products' },
      { id: 'durations', label: 'Durations', icon: Clock },
      { id: 'prices', label: 'Prices', icon: DollarSign },
      { id: 'balance', label: 'Balance', icon: Wallet }
    ]
  },
  {
    section: 'Sales',
    items: [
      { id: 'keys', label: 'License Keys', icon: Key, countKey: 'keys' },
      { id: 'trials', label: 'Trial Keys', icon: Zap, countKey: 'trials' },
      { id: 'coupons', label: 'Coupons', icon: Tag, countKey: 'coupons' },
      { id: 'prebookings', label: 'Pre-Bookings', icon: CalendarDays, countKey: 'prebookings' },
      { id: 'orders', label: 'Orders', icon: ShoppingBag, countKey: 'orders' }
    ]
  },
  {
    section: 'System',
    items: [
      { id: 'users', label: 'Users', icon: Users, countKey: 'users' },
      { id: 'tickets', label: 'Tickets', icon: Ticket, countKey: 'tickets' },
      { id: 'settings', label: 'Settings', icon: SettingsIcon },
      { id: 'help', label: 'Help', icon: HelpCircle },
      { id: 'admin-console', label: 'Admin Console', icon: ShieldCheck },
      { id: 'website', label: 'Website', icon: Globe2 },
      { id: 'apk-links', label: 'APK Downloads', icon: Download }
    ]
  }
];


interface PreBookingManagementProps {
  preBookings: PreBooking[];
  products: Product[];
  durations: Duration[];
  orders: Order[];
  onAdd: () => void;
  onEdit: (item: PreBooking) => void;
  onDelete: (id: string) => void;
  onRelease: (order: Order) => void;
  onDeleteRelease: (order: Order) => void;
  onPermanentDelete: (order: Order) => void;
  onCancel: (order: Order) => void;
}

const PreBookingManagement: React.FC<PreBookingManagementProps> = ({
  preBookings, products, durations, orders, onAdd, onEdit, onDelete, onRelease, onDeleteRelease, onPermanentDelete, onCancel
}) => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [productFilter, setProductFilter] = useState('all');

  const productName = (id: string) => products.find(p => p.id === id)?.name || 'Unknown Product';
  const filteredBookings = preBookings.filter(item => {
    const name = productName(item.productId).toLowerCase();
    const q = search.trim().toLowerCase();
    return (!q || name.includes(q) || item.id.toLowerCase().includes(q)) &&
      (productFilter === 'all' || item.productId === productFilter);
  });
  const bookingOrders = orders.filter(o => !!o.bookingId);
  const counts = {
    total: bookingOrders.length,
    confirmed: bookingOrders.filter(o => (o.bookingStatus || 'confirmed') === 'confirmed').length,
    pending: bookingOrders.filter(o => o.bookingStatus === 'pending').length,
    released: bookingOrders.filter(o => o.bookingStatus === 'released').length,
    cancelled: bookingOrders.filter(o => o.bookingStatus === 'cancelled').length,
    revenue: bookingOrders.reduce((n,o) => n + Number(o.amount || 0), 0)
  };
  const visibleOrders = bookingOrders.filter(o => {
    const st = o.bookingStatus || 'confirmed';
    const q = search.trim().toLowerCase();
    const name = productName(o.productId).toLowerCase();
    return (!q || name.includes(q) || String(o.bookingId || o.orderId || '').toLowerCase().includes(q) || String(o.email || o.username || '').toLowerCase().includes(q)) &&
      (status === 'all' || st === status) && (productFilter === 'all' || o.productId === productFilter);
  });
  const badge = (st: string) => {
    const cls = st === 'released' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20' : st === 'cancelled' ? 'bg-red-500/15 text-red-300 border-red-500/20' : st === 'pending' ? 'bg-amber-500/15 text-amber-300 border-amber-500/20' : 'bg-blue-500/15 text-blue-300 border-blue-500/20';
    return <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase whitespace-nowrap ${cls}`}>{st}</span>;
  };
  return <div className="space-y-6">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div><h2 className="text-xl font-bold text-white">Pre-Booking Management</h2><p className="text-xs text-slate-400 mt-1">Manage pre-booking configurations, reservations and releases.</p></div>
      <button onClick={onAdd} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300"><Plus className="w-4 h-4"/>Add Pre-Booking</button>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
      {[['Total Bookings',counts.total],['Confirmed',counts.confirmed],['Pending',counts.pending],['Released',counts.released],['Cancelled',counts.cancelled],['Revenue',`₹${counts.revenue.toFixed(2)}`]].map(([label,value])=><div key={String(label)} className="rounded-2xl border border-white/10 bg-white/5 p-4 min-w-0"><div className="text-[10px] uppercase tracking-wider font-bold text-slate-500">{label}</div><div className="text-lg font-bold text-white mt-1 truncate">{value}</div></div>)}
    </div>
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_180px_180px_auto] gap-3">
        <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search booking ID, user or product" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl pl-9 pr-3 py-3 outline-none"/></div>
        <select value={productFilter} onChange={e=>setProductFilter(e.target.value)} className="bg-white/5 border border-white/10 text-white text-xs rounded-xl px-3 py-3"><option value="all">All Products</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select value={status} onChange={e=>setStatus(e.target.value)} className="bg-white/5 border border-white/10 text-white text-xs rounded-xl px-3 py-3"><option value="all">All Status</option><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="released">Released</option><option value="cancelled">Cancelled</option></select>
        <button onClick={()=>{setSearch('');setStatus('all');setProductFilter('all')}} className="px-4 py-3 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20">Reset</button>
      </div>
    </div>
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
      <div className="p-4 border-b border-slate-800"><h3 className="text-sm font-bold text-white">Pre-Booking Configurations</h3></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-xs"><thead className="bg-white/10"><tr className="text-left text-slate-500 uppercase tracking-wider"><th className="px-4 py-3">Product</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Slots</th><th className="px-4 py-3">Release</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-white/10">{filteredBookings.map(b=><tr key={b.id} className="text-slate-300 align-middle"><td className="px-4 py-3 font-semibold text-white">{productName(b.productId)}</td><td className="px-4 py-3">{durations.find(d=>d.id===b.durationId)?.name || '—'}</td><td className="px-4 py-3">₹{Number(b.priceOverride || 0).toFixed(2)}</td><td className="px-4 py-3">{Number(b.slots||0)>0 ? b.slots : 'Unlimited'}</td><td className="px-4 py-3">{b.releaseDate || '—'}</td><td className="px-4 py-3">{b.enabled ? <span className="text-emerald-300 font-bold">Enabled</span> : <span className="text-slate-500">Disabled</span>}</td><td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={()=>onEdit(b)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-slate-200 font-bold"><Edit className="w-3.5 h-3.5"/>Edit</button><button onClick={()=>onDelete(b.id)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 text-red-300 font-bold"><Trash2 className="w-3.5 h-3.5"/>Delete</button></div></td></tr>)}{filteredBookings.length===0&&<tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No pre-booking configurations found.</td></tr>}</tbody></table></div>
    </div>
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
      <div className="p-4 border-b border-slate-800"><h3 className="text-sm font-bold text-white">Pre-Booking Orders</h3></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-xs"><thead className="bg-white/10"><tr className="text-left text-slate-500 uppercase tracking-wider"><th className="px-4 py-3">Booking ID</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-white/10">{visibleOrders.map(o=>{const st=o.bookingStatus||'confirmed'; return <tr key={o.id} className="text-slate-300 align-middle"><td className="px-4 py-3 font-bold text-white">{o.bookingId||o.orderId}</td><td className="px-4 py-3">{o.username||o.email||'—'}</td><td className="px-4 py-3">{productName(o.productId)}</td><td className="px-4 py-3">₹{Number(o.amount||0).toFixed(2)}</td><td className="px-4 py-3">{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}</td><td className="px-4 py-3">{badge(st)}</td><td className="px-4 py-3"><div className="flex justify-end gap-2">{st!=='released'&&st!=='cancelled'&&<button onClick={()=>onRelease(o)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold">Release</button>}{st==='released'&&<button onClick={()=>onDeleteRelease(o)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 text-red-300 font-bold"><Trash2 className="w-3.5 h-3.5"/>Delete Release</button>}{st!=='cancelled'&&st!=='released'&&<button onClick={()=>onCancel(o)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 text-red-300 font-bold">Cancel</button>}<button onClick={()=>onPermanentDelete(o)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600/15 text-rose-300 font-bold border border-rose-500/20" title="Permanently delete this order and its key assignment"><Trash2 className="w-3.5 h-3.5"/>Delete Order</button></div></td></tr>})}{visibleOrders.length===0&&<tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No pre-booking orders found.</td></tr>}</tbody></table></div>
    </div>
  </div>;
};

export const AdminPortal: React.FC<AdminPortalProps> = ({
  products,
  durations,
  prices,
  licenseKeys,
  trialKeys = [],
  coupons,
  preBookings,
  orders,
  settings,
  settingsReady = false,
  isAdminLoggedIn,
  onAdminLoginSuccess,
  onAdminLogout,
  navOpen,
  onNavOpenChange
}) => {
  // Login Form States
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  // Admin Console credential-change state
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [updatingAdminAccount, setUpdatingAdminAccount] = useState(false);

  // Admin Active Tab
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');

  // Sidebar rail (collapsed icon-only mode) — persisted across reloads.
  const [navRail, setNavRail] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gpAdminNavRail') === '1';
    } catch {
      return false;
    }
  });

  // Mobile sidebar drawer. Controlled by App when `navOpen` is passed so the
  // navbar Menu button opens the same drawer; falls back to local state.
  const [internalNavOpen, setInternalNavOpen] = useState(false);
  const mobileNavOpen = typeof navOpen === 'boolean' ? navOpen : internalNavOpen;
  const setMobileNavOpen = (open: boolean) => {
    setInternalNavOpen(open);
    onNavOpenChange?.(open);
  };

  const toggleRail = () => {
    setNavRail((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('gpAdminNavRail', next ? '1' : '0');
      } catch {
        /* storage unavailable — rail simply resets next visit */
      }
      return next;
    });
  };

  // Drawer open → lock page scroll and close on ESC (before any early return
  // so hook order stays stable).
  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.touchAction = previousTouchAction;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  // Registered store accounts (Auth page). Subscribed live while the tab is
  // open, so delete / re-create / block / unblock are reflected instantly.
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersSearch, setUsersSearch] = useState('');
  const [usersError, setUsersError] = useState('');

  // ---- Users tab: manual "Add User" form (username / password / balance) ----
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [addUsername, setAddUsername] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addBalance, setAddBalance] = useState('');
  const [addUserBusy, setAddUserBusy] = useState(false);
  const [addUserError, setAddUserError] = useState('');
  const [addUserDone, setAddUserDone] = useState('');

  const submitAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addUserBusy) return;
    setAddUserError('');
    setAddUserDone('');
    const rawBalance = addBalance.trim();
    const balance = rawBalance === '' ? 0 : Number(rawBalance);
    if (!Number.isFinite(balance) || balance < 0) {
      setAddUserError('Balance must be 0 or more.');
      return;
    }
    setAddUserBusy(true);
    try {
      const result = await createUserByAdmin(addUsername, addPassword, balance);
      if ('error' in result) {
        setAddUserError(result.error);
        return;
      }
      setAddUserDone(`${result.user.username} added — ₹${result.user.balance} wallet balance.`);
      setAddUsername('');
      setAddPassword('');
      setAddBalance('');
      // The live `users` subscription refreshes the table on its own.
    } catch {
      setAddUserError('Could not add the user. Check your connection and try again.');
    } finally {
      setAddUserBusy(false);
    }
  };

  const loadAppUsers = async () => {
    setUsersLoading(true);
    setUsersError('');
    try {
      setAppUsers(await fetchUsers());
    } catch {
      setUsersError('Could not load users. Check your connection and try again.');
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab !== 'users' || !isAdminLoggedIn) return;
    let alive = true;
    setUsersLoading(true);
    const unsubscribe = subscribeToPath<Record<string, Record<string, any>>>('users', (data) => {
      if (!alive) return;
      setAppUsers(usersFromData(data));
      setUsersLoading(false);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [activeTab, isAdminLoggedIn]);

  // ---- Balance tab: packages (₹ → balance) + Scan & Pay top-up orders ----
  const [balancePackages, setBalancePackages] = useState<BalancePackage[]>([]);
  const [balanceOrders, setBalanceOrders] = useState<BalanceOrder[]>([]);
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [pkgEditId, setPkgEditId] = useState<string | null>(null);
  const [pkgInrInput, setPkgInrInput] = useState('');
  const [pkgBalanceInput, setPkgBalanceInput] = useState('');
  const [pkgEnabledInput, setPkgEnabledInput] = useState(true);
  const [pkgError, setPkgError] = useState('');
  const [balanceError, setBalanceError] = useState('');

  // ---- Users tab: wallet edit modal ----
  const [balanceEditUser, setBalanceEditUser] = useState<AppUser | null>(null);
  const [balanceEditInput, setBalanceEditInput] = useState('');
  const [balanceEditError, setBalanceEditError] = useState('');
  // 'set' overwrites the wallet; 'add' credits the amount on top of it.
  const [balanceEditMode, setBalanceEditMode] = useState<'set' | 'add'>('set');

  useEffect(() => {
    if (activeTab !== 'balance' || !isAdminLoggedIn) return;
    let alive = true;
    const unsubPackages = subscribeToPath<Record<string, Omit<BalancePackage, 'id'>>>('balancePackages', (data) => {
      if (!alive) return;
      const list = data
        ? Object.entries(data).map(([id, value]) => ({ ...value, id } as BalancePackage))
        : [];
      list.sort((a, b) => Number(a.inr || 0) - Number(b.inr || 0));
      setBalancePackages(list);
    });
    const unsubOrders = subscribeToPath<Record<string, BalanceOrder>>('balanceOrders', (data) => {
      if (!alive) return;
      const list = data
        ? Object.entries(data).map(([id, value]) => ({ ...value, id } as BalanceOrder))
        : [];
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setBalanceOrders(list);
    });
    return () => {
      alive = false;
      unsubPackages();
      unsubOrders();
    };
  }, [activeTab, isAdminLoggedIn]);

  const handleOpenPkgModal = (pkg?: BalancePackage) => {
    setPkgError('');
    setPkgEditId(pkg?.id || null);
    setPkgInrInput(pkg ? String(pkg.inr) : '');
    setPkgBalanceInput(pkg ? String(pkg.balance) : '');
    setPkgEnabledInput(pkg ? pkg.enabled !== false : true);
    setPkgModalOpen(true);
  };

  // Price (₹) and balance amount are both editable — this is the package
  // editor the store owner asked for. INR only, no USD variant.
  const handleSavePackage = async () => {
    const inr = Math.round(Number(pkgInrInput));
    const balance = Math.round(Number(pkgBalanceInput));
    if (!inr || inr <= 0 || !balance || balance <= 0) {
      setPkgError('Enter a valid ₹ price and balance amount (both above 0).');
      return;
    }
    try {
      if (pkgEditId) {
        await updateData(`balancePackages/${pkgEditId}`, { inr, balance, enabled: pkgEnabledInput });
      } else {
        await pushData('balancePackages', { inr, balance, enabled: pkgEnabledInput, createdAt: Date.now() });
      }
      setPkgModalOpen(false);
    } catch {
      setPkgError('Could not save the package. Check your connection and try again.');
    }
  };

  const handleDeletePackage = async (id: string) => {
    if (!confirm('Delete this balance package? Users will no longer see it.')) return;
    try {
      await deleteData(`balancePackages/${id}`);
    } catch {
      setBalanceError('Could not delete the package.');
    }
  };

  // Manual credit for a top-up that needs review (gateway unreachable, etc.)
  const handleManualCredit = async (order: BalanceOrder) => {
    if (!confirm(`Manually credit ${order.balance} balance to ${order.username}? Only do this after confirming the payment.`)) return;
    try {
      const user = await getData<Record<string, any>>(`users/${order.userKey}`);
      if (!user) {
        setBalanceError('The account for this top-up no longer exists.');
        return;
      }
      const nextBalance = Math.round((Number(user.balance) || 0) + Number(order.balance || 0));
      await updateData(`users/${order.userKey}`, { balance: nextBalance });
      await updateData(`balanceOrders/${order.id}`, {
        status: 'credited',
        paymentId: order.paymentId || 'MANUAL-ADMIN',
        creditedAt: Date.now(),
        newBalance: nextBalance,
      });
      setBalanceError('');
    } catch {
      setBalanceError('Could not credit the balance. Please try again.');
    }
  };

  const handleSaveUserBalance = async () => {
    if (!balanceEditUser) return;
    const value = Number(balanceEditInput);
    if (!Number.isFinite(value) || (balanceEditMode === 'set' ? value < 0 : value <= 0)) {
      setBalanceEditError(
        balanceEditMode === 'set'
          ? 'Enter a balance of 0 or more.'
          : 'Enter an amount greater than 0 to add.'
      );
      return;
    }
    // 'add' credits on top of the CURRENT database balance (not the value
    // shown when the modal opened), so a concurrent top-up is never lost.
    try {
      const current = balanceEditMode === 'add'
        ? Math.max(0, Math.round(Number((await getData<Record<string, any>>(`users/${balanceEditUser.key}`))?.balance) || 0))
        : 0;
      const nextBalance = balanceEditMode === 'add'
        ? current + Math.round(value)
        : Math.round(value);
      await setUserBalance(balanceEditUser.key, nextBalance);
      setAppUsers((prev) => prev.map((u) => u.key === balanceEditUser.key ? { ...u, balance: nextBalance } : u));
      setBalanceEditUser(null);
      setBalanceEditError('');
      setBalanceEditMode('set');
    } catch {
      setBalanceEditError('Could not update the balance. Please try again.');
    }
  };

  // Modals / Form States
  // 1. Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productEditId, setProductEditId] = useState<string | null>(null);
  const [productNameInput, setProductNameInput] = useState('');
  const [productCategoryInput, setProductCategoryInput] = useState('');
  const [productDescInput, setProductDescInput] = useState('');
  const [productEnabledInput, setProductEnabledInput] = useState(true);

  // 2. Duration Modal State
  const [durationModalOpen, setDurationModalOpen] = useState(false);
  const [durationEditId, setDurationEditId] = useState<string | null>(null);
  const [durationProductId, setDurationProductId] = useState('');
  const [durationNameInput, setDurationNameInput] = useState('');
  const [durationUnitInput, setDurationUnitInput] = useState<'hours' | 'days' | 'weeks' | 'months' | 'years'>('days');

  // 3. Price Modal State
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [priceEditId, setPriceEditId] = useState<string | null>(null);
  const [priceProductId, setPriceProductId] = useState('');
  const [priceDurationId, setPriceDurationId] = useState('');
  const [priceValueInput, setPriceValueInput] = useState<number>(0);

  // 4. Keys State
  const [keyProductId, setKeyProductId] = useState('');
  const [keyDurationId, setKeyDurationId] = useState('');
  const [singleKeyInput, setSingleKeyInput] = useState('');
  const [bulkKeysInput, setBulkKeysInput] = useState('');
  const [keyFilterTab, setKeyFilterTab] = useState<'active' | 'used'>('active');

  // 4b. Trial Keys State
  const [trialProductId, setTrialProductId] = useState('');
  const [trialDurationNameInput, setTrialDurationNameInput] = useState('2 Hours Free Trial');
  const [trialGenCountInput, setTrialGenCountInput] = useState<number>(5);
  const [trialSingleKeyInput, setTrialSingleKeyInput] = useState('');
  const [trialCodeInput, setTrialCodeInput] = useState('');
  const [trialFilterTab, setTrialFilterTab] = useState<'active' | 'used'>('active');

  // 5. Coupon Modal State
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponEditId, setCouponEditId] = useState<string | null>(null);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponTypeInput, setCouponTypeInput] = useState<'percentage' | 'fixed'>('percentage');
  const [couponValueInput, setCouponValueInput] = useState<number>(10);
  const [couponMinOrderInput, setCouponMinOrderInput] = useState<number>(0);
  const [couponExpiryInput, setCouponExpiryInput] = useState('');
  const [couponUsageLimitInput, setCouponUsageLimitInput] = useState(0);
  const [couponPerUserLimitInput, setCouponPerUserLimitInput] = useState(0);
  const [couponPrebookingOnlyInput, setCouponPrebookingOnlyInput] = useState(false);
  const [couponActiveInput, setCouponActiveInput] = useState(true);
  // Optional scope: the coupon only works on this product / duration / price.
  const [couponProductIdInput, setCouponProductIdInput] = useState('');
  const [couponDurationIdInput, setCouponDurationIdInput] = useState('');
  const [couponPriceIdInput, setCouponPriceIdInput] = useState('');

  // 5b. Pre-Booking State
  const [preBookingModalOpen, setPreBookingModalOpen] = useState(false);
  const [preBookingEditId, setPreBookingEditId] = useState<string | null>(null);
  const [preBookingProductId, setPreBookingProductId] = useState('');
  const [preBookingDurationId, setPreBookingDurationId] = useState('');
  const [preBookingEnabled, setPreBookingEnabled] = useState(true);
  const [preBookingTitle, setPreBookingTitle] = useState('Early Pre-Booking');
  const [preBookingDescription, setPreBookingDescription] = useState('Pay the full amount now and reserve your release.');
  const [preBookingBadge, setPreBookingBadge] = useState('PRE-BOOKING');
  const [preBookingRelease, setPreBookingRelease] = useState('');
  const [preBookingStart, setPreBookingStart] = useState('');
  const [preBookingEnd, setPreBookingEnd] = useState('');
  const [preBookingSlots, setPreBookingSlots] = useState(0);
  const [preBookingPrice, setPreBookingPrice] = useState(0);
  const [preBookingRules, setPreBookingRules] = useState('Full payment is required. Pre-bookings are confirmed after successful payment.');

  // 6. Settings State
  const [famApiKeyInput, setFamApiKeyInput] = useState(settings.famGatewayApiKey ?? '');
  const [telegramBotTokenInput, setTelegramBotTokenInput] = useState(settings.telegramBotToken ?? '');
  // Welcome message sent by the bot when a user presses Start (/start).
  const [telegramWelcomeInput, setTelegramWelcomeInput] = useState(settings.telegramWelcomeMessage ?? '');
  // Result of the last webhook registration attempt (see handleSaveSettings).
  const [telegramConnectMsg, setTelegramConnectMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adminUserSetting, setAdminUserSetting] = useState(settings.adminUsername ?? '');
  const [adminPassSetting, setAdminPassSetting] = useState(settings.adminPassword ?? '');
  // Internal APK URL kept for compatibility; manual URL editing is intentionally removed from the UI.
  const [apkUrlSetting, setApkUrlSetting] = useState(settings.apkUrl ?? '');
  const [apkNameSetting, setApkNameSetting] = useState(settings.apkAppName ?? '');
  const [apkVersionSetting, setApkVersionSetting] = useState(settings.apkVersion ?? '');
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  // Help tab — the Telegram contact that the user menu's NEED HELP card opens.
  const [telegramAdminIdInput, setTelegramAdminIdInput] = useState(settings.telegramAdminId ?? '');
  const [helpSavedMsg, setHelpSavedMsg] = useState(false);
  const [savingHelp, setSavingHelp] = useState(false);
  // Help tab — dedicated Ticket Bot for stock requests. Fully separate from
  // the welcome/QR bot; no user-facing screen ever names it.
  const [ticketBotTokenInput, setTicketBotTokenInput] = useState('');
  const [ticketBotChatInput, setTicketBotChatInput] = useState('');
  const [ticketBotCfg, setTicketBotCfg] = useState<{ botToken?: string; adminChatId?: number | string; botUsername?: string }>({});
  const [detectingChat, setDetectingChat] = useState(false);
  const [ticketBotMsg, setTicketBotMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // First-snapshot guard: the inputs are seeded exactly once so a live
  // update can never clobber a token the admin is busy typing in.
  const ticketBotLoadedRef = React.useRef(false);
  // Tickets tab — every stock request users have sent (live from Firebase).
  const [stockTickets, setStockTickets] = useState<StockTicket[]>([]);
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [websiteLogoUrl, setWebsiteLogoUrl] = useState(settings.websiteLogoUrl ?? '/logo.jpg');
  const [websiteName, setWebsiteName] = useState(settings.websiteName ?? 'Game Panel');
  // Website color theme — applied live to <html> and written as its own
  // settings/website key so the debounced full save can never wipe it.
  const [websiteTheme, setWebsiteTheme] = useState<ThemeId>(normalizeTheme(settings.websiteTheme));
  const [freeTrialEnabled, setFreeTrialEnabled] = useState(settings.freeTrialEnabled !== false);
  const [redeemTrialCodeEnabled, setRedeemTrialCodeEnabled] = useState(settings.redeemTrialCodeEnabled !== false);
  const [websiteSection, setWebsiteSection] = useState<'design' | 'menu' | 'checkout' | 'free-trial' | 'maintenance'>('design');
  const [couponEnabled, setCouponEnabled] = useState(settings.couponEnabled !== false);
  // Auth page ON/OFF — OFF makes the store public with an email checkout field.
  const [authPageEnabled, setAuthPageEnabled] = useState(settings.authPageEnabled !== false);
  // Website menu items — every entry in the public Menu has its own ON/OFF.
  const [webMenuStoreEnabled, setWebMenuStoreEnabled] = useState(settings.webMenuStoreEnabled !== false);
  const [webMenuRulesEnabled, setWebMenuRulesEnabled] = useState(settings.webMenuRulesEnabled !== false);
  const [webMenuTrackEnabled, setWebMenuTrackEnabled] = useState(settings.webMenuTrackEnabled !== false);
  const [webMenuFaqEnabled, setWebMenuFaqEnabled] = useState(settings.webMenuFaqEnabled !== false);
  const [webMenuSupportEnabled, setWebMenuSupportEnabled] = useState(settings.webMenuSupportEnabled !== false);
  const [webMenuTelegramEnabled, setWebMenuTelegramEnabled] = useState(settings.webMenuTelegramEnabled !== false);
  const [webMenuBalanceEnabled, setWebMenuBalanceEnabled] = useState(settings.webMenuBalanceEnabled !== false);
  const [webMenuGenerateEnabled, setWebMenuGenerateEnabled] = useState(settings.webMenuGenerateEnabled !== false);
  // Request Stock (restock tickets) — hides the button on Generate Key + Store.
  const [stockRequestEnabled, setStockRequestEnabled] = useState(settings.stockRequestEnabled !== false);
  const [showUserPanelOnWebsite, setShowUserPanelOnWebsite] = useState(settings.showUserPanelOnWebsite === true);
  const [showAdminPanelOnWebsite, setShowAdminPanelOnWebsite] = useState(settings.showAdminPanelOnWebsite !== false);
  const [navbarStoreText, setNavbarStoreText] = useState(settings.navbarStoreText ?? 'Store');
  const [navbarRulesText, setNavbarRulesText] = useState(settings.navbarRulesText ?? 'Follow Rules');
  const [navbarTrackText, setNavbarTrackText] = useState(settings.navbarTrackText ?? 'Track Order');
  const [navbarFaqText, setNavbarFaqText] = useState(settings.navbarFaqText ?? 'FAQ');
  const [navbarSupportText, setNavbarSupportText] = useState(settings.navbarSupportText ?? 'Support');
  const [navbarTelegramText, setNavbarTelegramText] = useState(settings.navbarTelegramText ?? 'Telegram Support');
  const [navbarAdminText, setNavbarAdminText] = useState(settings.navbarAdminText ?? 'Admin');
  const [navbarMenuText, setNavbarMenuText] = useState(settings.navbarMenuText ?? 'Menu');
  const [navbarCloseText, setNavbarCloseText] = useState(settings.navbarCloseText ?? 'Close');
  const [navbarTagline, setNavbarTagline] = useState(settings.navbarTagline ?? 'Instant Digital License & Key Portal');
  const [navbarStoreDescription, setNavbarStoreDescription] = useState(settings.navbarStoreDescription ?? 'Products & Licenses');
  const [navbarRulesDescription, setNavbarRulesDescription] = useState(settings.navbarRulesDescription ?? 'Flag Ban Safety');
  const [navbarTrackDescription, setNavbarTrackDescription] = useState(settings.navbarTrackDescription ?? 'Find Key by Order ID');
  const [navbarFaqDescription, setNavbarFaqDescription] = useState(settings.navbarFaqDescription ?? 'Frequently Asked Questions');
  const [navbarSupportDescription, setNavbarSupportDescription] = useState(settings.navbarSupportDescription ?? 'Contact & Ticket');
  const [navbarTelegramDescription, setNavbarTelegramDescription] = useState(settings.navbarTelegramDescription ?? 'Telegram Support');
  const [navbarAdminDescription, setNavbarAdminDescription] = useState(settings.navbarAdminDescription ?? 'Login to Control Panel');
  const [rulesTitle, setRulesTitle] = useState(settings.rulesTitle ?? 'Follow Rules');
  const [rulesSubtitle, setRulesSubtitle] = useState(settings.rulesSubtitle ?? 'Flag Ban Safety Notice');
  const [rulesDoneText, setRulesDoneText] = useState(settings.rulesDoneText ?? 'Done & Close');
  const [heroEyebrow, setHeroEyebrow] = useState(settings.heroEyebrow ?? 'Auto-Delivery License Portal');
  const [heroTitle, setHeroTitle] = useState(settings.heroTitle ?? 'Game Panel');
  const [heroEyebrowVisible, setHeroEyebrowVisible] = useState(settings.heroEyebrowVisible !== false);
  const [heroTitleVisible, setHeroTitleVisible] = useState(settings.heroTitleVisible !== false);
  const [heroSubtitle, setHeroSubtitle] = useState(settings.heroSubtitle ?? 'Select your software or gaming pass below. Receive your original license key immediately upon payment.');
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(settings.websiteMaintenanceEnabled ?? (settings.maintenanceEnabled === true));
  const [maintenanceTitle, setMaintenanceTitle] = useState(settings.maintenanceTitle ?? 'Website Under Maintenance');
  const [maintenanceMessage, setMaintenanceMessage] = useState(settings.maintenanceMessage ?? 'We are currently updating the website. Please check back soon.');
  const [maintenanceContactText, setMaintenanceContactText] = useState(settings.maintenanceContactText ?? 'Contact Support');
  const [maintenanceContactUrl, setMaintenanceContactUrl] = useState(settings.maintenanceContactUrl ?? '');
  const [footerBrandText, setFooterBrandText] = useState(settings.footerBrandText ?? 'Game Panel');
  const [footerYearText, setFooterYearText] = useState(settings.footerYearText ?? '2026');
  const [footerCopyrightText, setFooterCopyrightText] = useState(settings.footerCopyrightText ?? 'All rights reserved.');
  const [footerStoreText, setFooterStoreText] = useState(settings.footerStoreText ?? 'Store');
  const [footerTrackText, setFooterTrackText] = useState(settings.footerTrackText ?? 'Track Order');
  const [footerFaqText, setFooterFaqText] = useState(settings.footerFaqText ?? 'FAQ');
  const [footerSupportText, setFooterSupportText] = useState(settings.footerSupportText ?? 'Support');
  const [productLogos, setProductLogos] = useState<Record<string, string>>(settings.productLogos ?? {});
  const [uploadingProductLogo, setUploadingProductLogo] = useState<string | null>(null);
  const [uploadingWebsiteLogo, setUploadingWebsiteLogo] = useState(false);
  const [apkLinkProductId, setApkLinkProductId] = useState('');
  const [apkLinkNameInput, setApkLinkNameInput] = useState('');
  const [apkLinkUrlInput, setApkLinkUrlInput] = useState('');
  const [apkLinkVersionInput, setApkLinkVersionInput] = useState('');
  const [uploadingProductApk, setUploadingProductApk] = useState(false);
  const [deletingProductApkId, setDeletingProductApkId] = useState<string | null>(null);
  const [setupChannelUrlSetting, setSetupChannelUrlSetting] = useState(settings.setupChannelUrl ?? '');

  // Dashboard metrics are derived only from live orders and key inventory.
  // Customer admins cannot manually change the figures.
  const dashboardStats = React.useMemo(() => ({
    revenue: orders.filter(o => o.status === 'paid').reduce((n, o) => n + Number(o.finalAmount || 0), 0),
    sales: orders.filter(o => o.status === 'paid').length,
    stock: licenseKeys.filter(k => !k.used).length,
    delivered: licenseKeys.filter(k => k.used).length
  }), [orders, licenseKeys]);
  // Sync the non-website settings when props change from Firebase
  useEffect(() => {
    if (settings) {
      setFamApiKeyInput(settings.famGatewayApiKey ?? '');
      setTelegramBotTokenInput(settings.telegramBotToken ?? '');
      setTelegramWelcomeInput(settings.telegramWelcomeMessage ?? '');
      setTelegramAdminIdInput(settings.telegramAdminId ?? '');
      setAdminUserSetting(settings.adminUsername ?? '');
      setAdminPassSetting(settings.adminPassword ?? '');
      setApkNameSetting(settings.apkAppName ?? '');
      setApkVersionSetting(settings.apkVersion ?? '');
      setSetupChannelUrlSetting(settings.setupChannelUrl ?? '');
    }
  }, [settings]);

  // The Website Editor loads its fields exactly once, right after the first
  // settings/website snapshot arrives. From then on the editor owns these
  // values and auto-saves every change, so a later Firebase echo can never
  // overwrite text the admin is still typing.
  const websiteHydratedRef = React.useRef(false);
  useEffect(() => {
    if (!settingsReady || websiteHydratedRef.current || !settings) return;
    setWebsiteLogoUrl(settings.websiteLogoUrl ?? '/logo.jpg');
    setWebsiteName(settings.websiteName ?? 'Game Panel');
    setWebsiteTheme(normalizeTheme(settings.websiteTheme));
    setFreeTrialEnabled(settings.freeTrialEnabled !== false);
    setRedeemTrialCodeEnabled(settings.redeemTrialCodeEnabled !== false);
    setCouponEnabled(settings.couponEnabled !== false);
    setAuthPageEnabled(settings.authPageEnabled !== false);
    setWebMenuStoreEnabled(settings.webMenuStoreEnabled !== false);
    setWebMenuRulesEnabled(settings.webMenuRulesEnabled !== false);
    setWebMenuTrackEnabled(settings.webMenuTrackEnabled !== false);
    setWebMenuFaqEnabled(settings.webMenuFaqEnabled !== false);
    setWebMenuSupportEnabled(settings.webMenuSupportEnabled !== false);
    setWebMenuTelegramEnabled(settings.webMenuTelegramEnabled !== false);
    setWebMenuBalanceEnabled(settings.webMenuBalanceEnabled !== false);
    setWebMenuGenerateEnabled(settings.webMenuGenerateEnabled !== false);
    setStockRequestEnabled(settings.stockRequestEnabled !== false);
    setShowUserPanelOnWebsite(settings.showUserPanelOnWebsite === true);
    setShowAdminPanelOnWebsite(settings.showAdminPanelOnWebsite !== false);
    setNavbarStoreText(settings.navbarStoreText ?? 'Store');
    setNavbarRulesText(settings.navbarRulesText ?? 'Follow Rules');
    setNavbarTrackText(settings.navbarTrackText ?? 'Track Order');
    setNavbarFaqText(settings.navbarFaqText ?? 'FAQ');
    setNavbarSupportText(settings.navbarSupportText ?? 'Support');
    setNavbarTelegramText(settings.navbarTelegramText ?? 'Telegram Support');
    setNavbarAdminText(settings.navbarAdminText ?? 'Admin');
    setNavbarMenuText(settings.navbarMenuText ?? 'Menu');
    setNavbarCloseText(settings.navbarCloseText ?? 'Close');
    setNavbarTagline(settings.navbarTagline ?? 'Instant Digital License & Key Portal');
    setNavbarStoreDescription(settings.navbarStoreDescription ?? 'Products & Licenses');
    setNavbarRulesDescription(settings.navbarRulesDescription ?? 'Flag Ban Safety');
    setNavbarTrackDescription(settings.navbarTrackDescription ?? 'Find Key by Order ID');
    setNavbarFaqDescription(settings.navbarFaqDescription ?? 'Frequently Asked Questions');
    setNavbarSupportDescription(settings.navbarSupportDescription ?? 'Contact & Ticket');
    setNavbarTelegramDescription(settings.navbarTelegramDescription ?? 'Telegram Support');
    setNavbarAdminDescription(settings.navbarAdminDescription ?? 'Login to Control Panel');
    setRulesTitle(settings.rulesTitle ?? 'Follow Rules');
    setRulesSubtitle(settings.rulesSubtitle ?? 'Flag Ban Safety Notice');
    setRulesDoneText(settings.rulesDoneText ?? 'Done & Close');
    setHeroEyebrow(settings.heroEyebrow ?? 'Auto-Delivery License Portal');
    setHeroTitle(settings.heroTitle ?? 'Game Panel');
    setHeroEyebrowVisible(settings.heroEyebrowVisible !== false);
    setHeroTitleVisible(settings.heroTitleVisible !== false);
    setHeroSubtitle(settings.heroSubtitle ?? 'Select your software or gaming pass below. Receive your original license key immediately upon payment.');
    setMaintenanceEnabled(settings.websiteMaintenanceEnabled ?? (settings.maintenanceEnabled === true));
    setMaintenanceTitle(settings.maintenanceTitle ?? 'Website Under Maintenance');
    setMaintenanceMessage(settings.maintenanceMessage ?? 'We are currently updating the website. Please check back soon.');
    setMaintenanceContactText(settings.maintenanceContactText ?? 'Contact Support');
    setMaintenanceContactUrl(settings.maintenanceContactUrl ?? '');
    setFooterBrandText(settings.footerBrandText ?? 'Game Panel');
    setFooterYearText(settings.footerYearText ?? '2026');
    setFooterCopyrightText(settings.footerCopyrightText ?? 'All rights reserved.');
    setFooterStoreText(settings.footerStoreText ?? 'Store');
    setFooterTrackText(settings.footerTrackText ?? 'Track Order');
    setFooterFaqText(settings.footerFaqText ?? 'FAQ');
    setFooterSupportText(settings.footerSupportText ?? 'Support');
    setProductLogos(settings.productLogos ?? {});
    websiteHydratedRef.current = true;
  }, [settings, settingsReady]);

  // 7. Orders Filter Search
  const [orderSearchTerm, setOrderSearchTerm] = useState('');

  // Admin Console: securely validate the current password against the existing
  // credential record before changing the login credentials. The app's existing
  // Firebase auth model is preserved so this remains backward compatible.
  const handleUpdateAdminAccount = async () => {
    if (updatingAdminAccount) return;
    const storedPassword = settings.adminPassword || 'password123';
    const storedUsername = settings.adminUsername || 'admin';
    const username = newAdminUsername.trim() || storedUsername;

    if (!currentAdminPassword) {
      alert('Enter your current password.');
      return;
    }
    if (currentAdminPassword !== storedPassword) {
      alert('Current password is incorrect.');
      return;
    }
    if (!username) {
      alert('Username cannot be empty.');
      return;
    }
    if (newAdminPassword && newAdminPassword.length < 8) {
      alert('New password must be at least 8 characters.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      alert('New password and confirmation do not match.');
      return;
    }
    if (!newAdminUsername.trim() && !newAdminPassword) {
      alert('Enter a new username or a new password.');
      return;
    }

    try {
      setUpdatingAdminAccount(true);
      await setData('settings/admin', {
        username,
        password: newAdminPassword || storedPassword
      });
      setCurrentAdminPassword('');
      setNewAdminUsername('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      alert('Admin account updated successfully. Please login again with the new credentials.');
      onAdminLogout();
    } catch (err: any) {
      console.error('Admin account update failed:', err);
      alert(err?.message || 'Admin account update failed.');
    } finally {
      setUpdatingAdminAccount(false);
    }
  };

  // Login Handler
  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validUser = settings.adminUsername || 'admin';
    const validPass = settings.adminPassword || 'password123';

    if (loginUser.trim() === validUser && loginPass.trim() === validPass) {
      setLoginError('');
      onAdminLoginSuccess();
    } else {
      setLoginError('Invalid username or password credentials.');
    }
  };

  // Dashboard Stats Calculations
  const totalOrdersCount = orders.length;
  const paidOrders = orders.filter(o => o.status === 'paid');
  const totalRevenue = dashboardStats.revenue;
  const totalSalesCount = dashboardStats.sales;
  const activeKeysCount = dashboardStats.stock;
  const usedKeysCount = dashboardStats.delivered;

  // PRODUCT CRUD
  const handleOpenProductModal = (prod?: Product) => {
    if (prod) {
      setProductEditId(prod.id);
      setProductNameInput(prod.name);
      setProductCategoryInput(prod.category || '');
      setProductDescInput(prod.description || '');
      setProductEnabledInput(prod.enabled !== false);
    } else {
      setProductEditId(null);
      setProductNameInput('');
      setProductCategoryInput('');
      setProductDescInput('');
      setProductEnabledInput(true);
    }
    setProductModalOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!productNameInput.trim()) return;
    if (productEditId) {
      await updateData(`products/${productEditId}`, {
        name: productNameInput.trim(),
        category: productCategoryInput.trim(),
        description: productDescInput.trim(),
        enabled: productEnabledInput
      });
    } else {
      await pushData('products', {
        name: productNameInput.trim(),
        category: productCategoryInput.trim(),
        description: productDescInput.trim(),
        enabled: productEnabledInput,
        createdAt: Date.now()
      });
    }
    setProductModalOpen(false);
  };

  const handleDeleteProduct = async (id: string) => {
    if (confirm('Are you sure you want to delete this product?')) {
      await deleteData(`products/${id}`);
    }
  };

  // DURATION CRUD
  const handleOpenDurationModal = (dur?: Duration) => {
    if (dur) {
      setDurationEditId(dur.id);
      setDurationProductId(dur.productId);
      setDurationNameInput(dur.name);
      setDurationUnitInput(dur.unit || 'days');
    } else {
      setDurationEditId(null);
      setDurationProductId(products[0]?.id || '');
      setDurationNameInput('');
      setDurationUnitInput('days');
    }
    setDurationModalOpen(true);
  };

  const handleSaveDuration = async () => {
    if (!durationProductId || !durationNameInput.trim()) return;
    if (durationEditId) {
      await updateData(`durations/${durationEditId}`, {
        productId: durationProductId,
        name: durationNameInput.trim(),
        unit: durationUnitInput
      });
    } else {
      await pushData('durations', {
        productId: durationProductId,
        name: durationNameInput.trim(),
        unit: durationUnitInput,
        createdAt: Date.now()
      });
    }
    setDurationModalOpen(false);
  };

  const handleDeleteDuration = async (id: string) => {
    if (confirm('Delete this duration?')) {
      await deleteData(`durations/${id}`);
    }
  };

  // PRICE CRUD
  const handleOpenPriceModal = (pr?: Price) => {
    if (pr) {
      setPriceEditId(pr.id);
      setPriceProductId(pr.productId);
      setPriceDurationId(pr.durationId);
      setPriceValueInput(pr.price);
    } else {
      setPriceEditId(null);
      setPriceProductId(products[0]?.id || '');
      setPriceDurationId('');
      setPriceValueInput(99);
    }
    setPriceModalOpen(true);
  };

  const handleSavePrice = async () => {
    if (!priceProductId || !priceDurationId || priceValueInput <= 0) return;
    if (priceEditId) {
      await updateData(`prices/${priceEditId}`, {
        productId: priceProductId,
        durationId: priceDurationId,
        price: priceValueInput
      });
    } else {
      await pushData('prices', {
        productId: priceProductId,
        durationId: priceDurationId,
        price: priceValueInput,
        createdAt: Date.now()
      });
    }
    setPriceModalOpen(false);
  };

  const handleDeletePrice = async (id: string) => {
    if (confirm('Delete this price setting?')) {
      await deleteData(`prices/${id}`);
    }
  };

  // LICENSE KEYS
  const handleAddSingleKey = async () => {
    if (!keyProductId || !keyDurationId || !singleKeyInput.trim()) {
      alert('Select product, duration, and enter key text.');
      return;
    }
    await pushData('licenseKeys', {
      productId: keyProductId,
      durationId: keyDurationId,
      key: singleKeyInput.trim(),
      used: false,
      createdAt: Date.now()
    });
    setSingleKeyInput('');
    alert('License key added to stock!');
  };

  const handleImportBulkKeys = async () => {
    if (!keyProductId || !keyDurationId || !bulkKeysInput.trim()) {
      alert('Select product, duration, and paste keys into the textarea.');
      return;
    }
    const lines = bulkKeysInput.split('\n').map(l => l.trim()).filter(l => l);
    let count = 0;
    for (const keyStr of lines) {
      await pushData('licenseKeys', {
        productId: keyProductId,
        durationId: keyDurationId,
        key: keyStr,
        used: false,
        usageCount: 0,
        createdAt: Date.now()
      });
      count++;
    }
    setBulkKeysInput('');
    alert(`${count} keys imported into stock successfully!`);
  };

  const handleDeleteKey = async (id: string) => {
    if (confirm('Remove this license key from database?')) {
      await deleteData(`licenseKeys/${id}`);
    }
  };

  // TRIAL KEYS HANDLERS
  const handleGenerateTrialKeyFromActualKey = async () => {
    let targetProductId = trialProductId || (products[0] ? products[0].id : '');
    if (!targetProductId) {
      alert('Please create at least one product in Product Manager first.');
      return;
    }
    if (!trialSingleKeyInput.trim()) {
      alert('Please enter/paste the actual key that should be delivered when user activates trial!');
      return;
    }

    const manualTrialCode = trialCodeInput.trim();
    if (!manualTrialCode) {
      alert('Please enter the Trial Code manually. Random trial codes are disabled.');
      return;
    }

    const duplicate = trialKeys.some(k =>
      (k.trialCode || k.key || '').trim().toUpperCase() === manualTrialCode.toUpperCase()
    );
    if (duplicate) {
      alert('This Trial Code already exists. Please enter a different code.');
      return;
    }

    try {
      await pushData('trialKeys', {
        productId: targetProductId,
        durationName: trialDurationNameInput.trim() || '2 Hours Free Trial',
        trialCode: manualTrialCode,
        actualKey: trialSingleKeyInput.trim(),
        key: manualTrialCode,
        used: false,
        usageCount: 0,
        createdAt: Date.now()
      });

      const savedKey = trialSingleKeyInput.trim();
      setTrialSingleKeyInput('');
      setTrialCodeInput('');
      setTrialFilterTab('active');
      alert(`Trial Code Saved Successfully!\n\nTrial Code: ${manualTrialCode}\nAttached Actual Key: ${savedKey}\n\nGive this Trial Code to users.`);
    } catch (err) {
      console.error('Error generating trial key:', err);
      alert('Failed to save generated trial key. Please try again.');
    }
  };

  const handleDeleteTrialKey = async (trialKeyItem: TrialKey) => {
    if (!trialKeyItem) return;
    if (confirm('Delete this trial key permanently?')) {
      try {
        await deleteTrialKeyFromDb({
          id: trialKeyItem.id,
          trialCode: trialKeyItem.trialCode,
          key: trialKeyItem.key
        });
        alert('Trial key deleted successfully from Firebase.');
      } catch (err) {
        console.error('Delete trial key error:', err);
        alert(`Failed to delete trial key from Firebase. ${err instanceof Error ? err.message : 'Please check Firebase Database Rules.'}`);
      }
    }
  };

  const handleClearAllFilteredTrialKeys = async () => {
    const listToDelete = trialKeys.filter(k => trialFilterTab === 'active' ? true : (Number(k.usageCount || 0) > 0 || k.used));
    if (listToDelete.length === 0) {
      alert(`No ${trialFilterTab === 'active' ? 'active' : 'claimed/used'} trial keys to delete.`);
      return;
    }
    const label = trialFilterTab === 'active' ? 'Active Trial Codes' : 'Used Trial Codes';
    if (confirm(`Are you sure you want to delete ALL ${listToDelete.length} ${label}?`)) {
      try {
        const result = await clearTrialKeysFromDb(trialFilterTab);
        alert(`${result.deleted} ${label} deleted successfully from Firebase.`);
      } catch (err) {
        console.error('Error clearing trial keys:', err);
        alert(`Failed to delete trial keys from Firebase. ${err instanceof Error ? err.message : 'Please check Firebase Database Rules.'}`);
      }
    }
  };

  // COUPON CRUD
  const handleOpenCouponModal = (coupon?: Coupon) => {
    if (coupon) { setCouponEditId(coupon.id); setCouponCodeInput(coupon.code); setCouponTypeInput(coupon.type); setCouponValueInput(coupon.value); setCouponMinOrderInput(coupon.minOrderValue || 0); setCouponExpiryInput(coupon.expiryDate || ''); setCouponUsageLimitInput(coupon.usageLimit || 0); setCouponPerUserLimitInput(coupon.perUserLimit || 0); setCouponPrebookingOnlyInput(!!coupon.prebookingOnly); setCouponActiveInput(coupon.active !== false); setCouponProductIdInput(coupon.productId || ''); setCouponDurationIdInput(coupon.durationId || ''); setCouponPriceIdInput(coupon.priceId || ''); }
    else { setCouponEditId(null); setCouponCodeInput(''); setCouponTypeInput('percentage'); setCouponValueInput(10); setCouponMinOrderInput(0); setCouponExpiryInput(''); setCouponUsageLimitInput(0); setCouponPerUserLimitInput(0); setCouponPrebookingOnlyInput(false); setCouponActiveInput(true); setCouponProductIdInput(''); setCouponDurationIdInput(''); setCouponPriceIdInput(''); }
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async () => {
    if (!couponCodeInput.trim() || couponValueInput <= 0) return;
    const payload = { code: couponCodeInput.trim().toUpperCase(), type: couponTypeInput, value: couponValueInput, minOrderValue: couponMinOrderInput || 0, expiryDate: couponExpiryInput || null, usageLimit: couponUsageLimitInput || 0, perUserLimit: couponPerUserLimitInput || 0, prebookingOnly: couponPrebookingOnlyInput, active: couponActiveInput, productId: couponProductIdInput || null, durationId: couponDurationIdInput || null, priceId: couponPriceIdInput || null };
    if (couponEditId) await updateData(`coupons/${couponEditId}`, payload); else await pushData('coupons', { ...payload, usageCount: 0, createdAt: Date.now() });
    setCouponModalOpen(false); setCouponEditId(null);
  };

  const handleDeleteCoupon = async (id: string) => {
    if (confirm('Delete this coupon?')) {
      await deleteData(`coupons/${id}`);
    }
  };

  const handleOpenPreBookingModal = (item?: PreBooking) => {
    if (item) {
      setPreBookingEditId(item.id); setPreBookingProductId(item.productId); setPreBookingDurationId(item.durationId); setPreBookingEnabled(item.enabled !== false);
      setPreBookingTitle(item.title || 'Early Pre-Booking'); setPreBookingDescription(item.description || 'Pay the full amount now and reserve your release.'); setPreBookingBadge(item.badgeText || 'PRE-BOOKING');
      setPreBookingRelease(item.releaseDate || ''); setPreBookingPrice(Number(item.priceOverride || 0)); setPreBookingStart(item.startDate || ''); setPreBookingEnd(item.endDate || ''); setPreBookingSlots(Number(item.slots || 0)); setPreBookingRules(item.rules || '');
    } else {
      setPreBookingEditId(null); setPreBookingProductId(products[0]?.id || ''); setPreBookingDurationId(''); setPreBookingEnabled(true); setPreBookingTitle('Early Pre-Booking'); setPreBookingDescription('Pay the full amount now and reserve your release.'); setPreBookingBadge('PRE-BOOKING'); setPreBookingRelease(''); setPreBookingPrice(0); setPreBookingStart(''); setPreBookingEnd(''); setPreBookingSlots(0); setPreBookingRules('Full payment is required. Pre-bookings are confirmed after successful payment.');
    }
    setPreBookingModalOpen(true);
  };

  const handleSavePreBooking = async () => {
    if (!preBookingProductId || !preBookingDurationId) { alert('Select product and duration.'); return; }
    const payload = { productId: preBookingProductId, durationId: preBookingDurationId, enabled: preBookingEnabled, title: preBookingTitle.trim(), description: preBookingDescription.trim(), badgeText: preBookingBadge.trim() || 'PRE-BOOKING', releaseDate: preBookingRelease || null, startDate: preBookingStart || null, endDate: preBookingEnd || null, slots: Math.max(0, preBookingSlots || 0), rules: preBookingRules.trim(), priceOverride: preBookingPrice > 0 ? preBookingPrice : null, ...(preBookingEditId ? {} : { bookedCount: 0, createdAt: Date.now() }) };
    if (preBookingEditId) await updateData(`preBookings/${preBookingEditId}`, payload); else await pushData('preBookings', payload);
    setPreBookingModalOpen(false);
  };

  const handleDeletePreBooking = async (id: string) => { if (confirm('Delete this pre-booking configuration?')) await deleteData(`preBookings/${id}`); };

  const handleReleaseBooking = async (order: Order) => {
    if (order.bookingStatus === 'cancelled') return;

    // A pre-booking can only ever receive one key. If it was released before,
    // reuse the exact same key instead of assigning a new one.
    const existingAssignedKey = licenseKeys.find(
      k => k.orderId === order.orderId && k.productId === order.productId && k.durationId === order.durationId
    ) || licenseKeys.find(
      k => !!order.licenseKey && k.key === order.licenseKey && k.productId === order.productId && k.durationId === order.durationId
    );

    const keyObj = existingAssignedKey || licenseKeys.find(
      k => k.productId === order.productId && k.durationId === order.durationId && !k.used
    );

    if (!keyObj) { alert('No license key is available for this booking yet.'); return; }

    await updateData(`licenseKeys/${keyObj.id}`, {
      used: true,
      usedAt: keyObj.usedAt || Date.now(),
      orderId: order.orderId
    });
    await updateData(`orders/${order.id}`, { bookingStatus: 'released', licenseKey: keyObj.key });
  };

  const handleDeleteRelease = async (order: Order) => {
    if (!confirm(`Delete the release for pre-booking ${order.bookingId || order.orderId}? The assigned key will be preserved and this booking can be released again later with the SAME key.`)) return;

    // IMPORTANT: do not free/delete the key assignment. The order-to-key
    // mapping is permanent until the admin explicitly deletes the order.
    await updateData(`orders/${order.id}`, { bookingStatus: 'confirmed' });
  };

  const handlePermanentDeletePreBookingOrder = async (order: Order) => {
    const id = order.bookingId || order.orderId;
    if (!confirm(`PERMANENTLY DELETE order ${id}? This removes the booking, its permanent key assignment, and the order record. This cannot be undone.`)) return;

    const assignedKey = licenseKeys.find(k =>
      k.orderId === order.orderId ||
      (!!order.licenseKey && k.key === order.licenseKey)
    );

    if (assignedKey) {
      await deleteData(`licenseKeys/${assignedKey.id}`);
    }
    await deleteData(`orders/${order.id}`);
  };

  const handleCancelBooking = async (order: Order) => {
    if (confirm(`Cancel pre-booking ${order.bookingId || order.orderId}?`)) await updateData(`orders/${order.id}`, { bookingStatus: 'cancelled' });
  };

  // PRODUCT APK DOWNLOADS — multiple APK releases can be kept for each product.
  // APK files are added via external download URLs (hosted on GitHub Releases,
  // Google Drive, a CDN, your own server, etc.). No file storage service is used.
  const handleAddProductApkUrl = async () => {
    if (!apkLinkProductId) { alert('Please select a product first.'); return; }
    if (uploadingProductApk) return;
    const url = apkLinkUrlInput.trim();
    if (!/^https?:\/\//i.test(url)) { alert('Please enter a valid HTTP or HTTPS APK URL.'); return; }
    const product = products.find(p => p.id === apkLinkProductId);
    if (!product) return;
    try {
      setUploadingProductApk(true);
      const link: ApkDownloadLink = {
        id: `apk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: apkLinkNameInput.trim() || `APK ${apkLinkVersionInput.trim() || 'Release'}`,
        url,
        version: apkLinkVersionInput.trim(),
        createdAt: Date.now()
      };
      const existingLinks = Array.isArray(product.apkLinks) ? product.apkLinks : [];
      await updateData(`products/${product.id}`, { apkLinks: [...existingLinks, link] });
      setApkLinkNameInput('');
      setApkLinkVersionInput('');
      setApkLinkUrlInput('');
      alert(`${product.name} APK URL added successfully. Existing APK releases were kept.`);
    } catch (error: any) {
      alert(error?.message || 'Product APK URL save failed.');
    } finally {
      setUploadingProductApk(false);
    }
  };

  const handleDeleteApkLink = async (product: Product, linkId: string) => {
    const link = (product.apkLinks || []).find(item => item.id === linkId);
    if (!link) return;
    if (!confirm(`Delete the APK for ${product.name}?`)) return;
    try {
      setDeletingProductApkId(product.id);
      // Only the Firebase record is removed. Files hosted on external services
      // (GitHub, Drive, CDN...) are managed by the admin on that service.
      const remainingLinks = (product.apkLinks || []).filter(item => item.id !== linkId);
      await updateData(`products/${product.id}`, { apkLinks: remainingLinks });
    } catch (error: any) {
      alert(error?.message || 'Product APK delete failed.');
    } finally {
      setDeletingProductApkId(null);
    }
  };

  // SAVE SETTINGS — admin credentials, gateway key, APK and setup links.
  // Website Editor values are auto-saved by the effect below.
  // Registers the /start welcome webhook with Telegram for `token`. Called
  // AFTER the Firebase writes so the server reads the fresh token. An
  // unchanged token still re-registers harmlessly (drop_pending_updates keeps
  // old messages from replaying as welcome bursts).
  const registerWelcomeWebhook = async (token: string) => {
    if (!token) return;
    try {
      const res = await fetch('/api/telegram-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          origin: window.location.origin,
          adminUser: adminUserSetting.trim() || 'admin',
          adminPass: adminPassSetting.trim() || 'password123',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.webhook === 'set') {
        setTelegramConnectMsg({ ok: true, text: `Welcome message is live — ${data.botUsername} will reply when a user starts the bot.` });
      } else if (res.ok && data.ok && data.webhook === 'skipped_insecure_origin') {
        setTelegramConnectMsg({ ok: false, text: `Bot verified (${data.botUsername}), but the webhook needs the deployed HTTPS site — it will register after you deploy to Vercel.` });
      } else {
        setTelegramConnectMsg({ ok: false, text: data.error || 'Saved, but the welcome-message webhook could not be registered.' });
      }
    } catch {
      setTelegramConnectMsg({ ok: false, text: 'Saved, but the welcome-message webhook could not be registered (network error).' });
    }
  };

  const handleSaveSettings = async () => {
    if (savingSettings) return;
    setSavingSettings(true);
    setSettingsSavedMsg(false);
    setTelegramConnectMsg(null);
    try {
      await Promise.all([
        setData('settings/famgateway', { apiKey: famApiKeyInput.trim() }),
        // Merge (not set) so any sibling keys under settings/telegram survive.
        // This token decides which bot delivers the QR image AND the /start
        // welcome message; welcomeMessage is the text it sends.
        updateData('settings/telegram', {
          botToken: telegramBotTokenInput.trim(),
          welcomeMessage: telegramWelcomeInput.trim(),
        }),
        setData('settings/admin', {
          username: adminUserSetting.trim() || 'admin',
          password: adminPassSetting.trim() || 'password123'
        }),
        setData('settings/apk', {
          url: apkUrlSetting.trim(),
          appName: apkNameSetting.trim(),
          version: apkVersionSetting.trim()
        }),
        setData('settings/setup', { channelUrl: setupChannelUrlSetting.trim() })
      ]);
      setSettingsSavedMsg(true);
      setTimeout(() => setSettingsSavedMsg(false), 3000);

      // Register the /start welcome webhook with Telegram (after the writes,
      // so the server reads the fresh token).
      await registerWelcomeWebhook(telegramBotTokenInput.trim());
    } catch (err: any) {
      console.error('Settings save failed:', err);
      alert(`Settings could not be saved. ${err?.message || 'Please check Firebase Database Rules and your connection.'}`);
    } finally {
      setSavingSettings(false);
    }
  };

  /* -------------------------------------------------------------------------
     Help tab save — writes ONLY the Help fields, so editing the admin
     Telegram @username never disturbs the Settings tab's other values and
     never re-registers the webhook (unless the bot token itself changed).
     ------------------------------------------------------------------------- */
  const handleSaveHelp = async () => {
    if (savingHelp) return;
    setSavingHelp(true);
    setHelpSavedMsg(false);
    setTelegramConnectMsg(null);
    try {
      const token = telegramBotTokenInput.trim();
      const tokenChanged = token !== (settings.telegramBotToken ?? '');

      // Merge so sibling keys under settings/telegram (botUsername,
      // webhookUrl, welcomeMessage...) survive.
      await updateData('settings/telegram', {
        adminId: telegramAdminIdInput.trim(),
        ...(tokenChanged ? { botToken: token } : {}),
      });
      await setData('settings/setup', { channelUrl: setupChannelUrlSetting.trim() });

      // Ticket bot lives in its own node so this save never touches the
      // welcome bot's config. Skipped until the first snapshot has arrived —
      // otherwise a save before Firebase answers would wipe a saved token.
      // An empty chat id removes the key (null).
      if (ticketBotLoadedRef.current) {
        const chatIdRaw = ticketBotChatInput.trim().replace(/\D/g, '');
        await updateData('settings/ticketBot', {
          botToken: ticketBotTokenInput.trim(),
          adminChatId: chatIdRaw ? Number(chatIdRaw) : null,
        });
      }

      setHelpSavedMsg(true);
      setTimeout(() => setHelpSavedMsg(false), 3000);

      // Only touch Telegram when the token actually changed.
      if (tokenChanged) await registerWelcomeWebhook(token);
    } catch (err: any) {
      console.error('Help save failed:', err);
      alert(`Help settings could not be saved. ${err?.message || 'Please check your connection.'}`);
    } finally {
      setSavingHelp(false);
    }
  };

  /* -------------------------------------------------------------------------
     Ticket bot — ask Telegram which chat last messaged the ticket bot and
     store that as the delivery target. The admin has to send the bot one
     message first: Telegram only exposes a chat id once the bot has heard
     from it. Works with a freshly pasted token (admin credentials checked
     server-side) or the already-saved one.
     ------------------------------------------------------------------------- */
  const handleDetectTicketChat = async () => {
    if (detectingChat) return;
    setDetectingChat(true);
    setTicketBotMsg(null);
    try {
      const response = await fetch('/api/ticket-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bind',
          token: ticketBotTokenInput.trim(),
          adminUser: settings.adminUsername,
          adminPass: settings.adminPassword,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload.ok) {
        setTicketBotChatInput(String(payload.chatId));
        setTicketBotCfg(prev => ({ ...prev, botToken: ticketBotTokenInput.trim(), botUsername: payload.botUsername, adminChatId: payload.chatId }));
        ticketBotLoadedRef.current = true;
        setTicketBotMsg({ ok: true, text: `Connected to ${payload.chatLabel || 'your chat'} — stock requests will be delivered there.` });
      } else if (payload.reason === 'no_message') {
        setTicketBotMsg({ ok: false, text: 'No message found yet — open your ticket bot in Telegram, send it any message (e.g. /start), then press Detect again.' });
      } else {
        setTicketBotMsg({ ok: false, text: String(payload.error || 'Could not detect the chat. Please try again.') });
      }
    } catch {
      setTicketBotMsg({ ok: false, text: 'Network error — please check your connection and try again.' });
    } finally {
      setDetectingChat(false);
    }
  };

  /* -------------------------------------------------------------------------
     Stock-request tickets + ticket bot config — subscribed for as long as
     the admin session is open, so the sidebar badge shows the live open
     count without the Tickets tab ever being opened.
     ------------------------------------------------------------------------- */
  useEffect(() => {
    if (!isAdminLoggedIn) return;
    const unsubTickets = subscribeToPath<Record<string, Omit<StockTicket, 'id'>>>('tickets', (data) => {
      const list = data
        ? Object.entries(data).map(([id, value]) => ({ ...value, id } as StockTicket))
        : [];
      list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      setStockTickets(list);
    });
    const unsubTicketBot = subscribeToPath<{ botToken?: string; adminChatId?: number | string; botUsername?: string }>('settings/ticketBot', (cfg) => {
      setTicketBotCfg(cfg || {});
      if (!ticketBotLoadedRef.current) {
        ticketBotLoadedRef.current = true;
        setTicketBotTokenInput(String(cfg?.botToken || ''));
        setTicketBotChatInput(cfg?.adminChatId ? String(cfg.adminChatId) : '');
      }
    });
    return () => {
      unsubTickets();
      unsubTicketBot();
    };
  }, [isAdminLoggedIn]);

  // ---- Website Editor auto-save -------------------------------------------
  // There is no Save button in the Website Editor: every toggle and field is
  // written to Firebase shortly after the admin stops touching it. The value
  // is written to settings/website/<key> so nothing else is disturbed.
  const websiteSaveTimerRef = React.useRef<number | null>(null);
  const buildWebsiteSettings = () => ({
    websiteLogoUrl: websiteLogoUrl.trim(),
    websiteName: websiteName.trim(),
    websiteTheme,
    freeTrialEnabled,
    redeemTrialCodeEnabled,
    couponEnabled,
    authPageEnabled,
    showUserPanelOnWebsite,
    showAdminPanelOnWebsite,
    webMenuStoreEnabled,
    webMenuRulesEnabled,
    webMenuTrackEnabled,
    webMenuFaqEnabled,
    webMenuSupportEnabled,
    webMenuTelegramEnabled,
    webMenuBalanceEnabled,
    webMenuGenerateEnabled,
    stockRequestEnabled,
    navbarStoreText: navbarStoreText.trim(),
    navbarRulesText: navbarRulesText.trim(),
    navbarTrackText: navbarTrackText.trim(),
    navbarFaqText: navbarFaqText.trim(),
    navbarSupportText: navbarSupportText.trim(),
    navbarTelegramText: navbarTelegramText.trim(),
    navbarAdminText: navbarAdminText.trim(),
    navbarMenuText: navbarMenuText.trim(),
    navbarCloseText: navbarCloseText.trim(),
    navbarTagline: navbarTagline.trim(),
    navbarStoreDescription: navbarStoreDescription.trim(),
    navbarRulesDescription: navbarRulesDescription.trim(),
    navbarTrackDescription: navbarTrackDescription.trim(),
    navbarFaqDescription: navbarFaqDescription.trim(),
    navbarSupportDescription: navbarSupportDescription.trim(),
    navbarTelegramDescription: navbarTelegramDescription.trim(),
    navbarAdminDescription: navbarAdminDescription.trim(),
    rulesTitle: rulesTitle.trim(),
    rulesSubtitle: rulesSubtitle.trim(),
    rulesDoneText: rulesDoneText.trim(),
    heroEyebrow: heroEyebrow.trim(),
    heroTitle: heroTitle.trim(),
    heroEyebrowVisible,
    heroTitleVisible,
    heroSubtitle: heroSubtitle.trim(),
    maintenanceEnabled,
    websiteMaintenanceEnabled: maintenanceEnabled,
    maintenanceTitle: maintenanceTitle.trim(),
    maintenanceMessage: maintenanceMessage.trim(),
    maintenanceContactText: maintenanceContactText.trim(),
    maintenanceContactUrl: maintenanceContactUrl.trim(),
    // Force App Update was removed from the editor — keep the flag off.
    forceUpdateEnabled: false,
    footerBrandText: footerBrandText.trim(),
    footerYearText: footerYearText.trim(),
    footerCopyrightText: footerCopyrightText.trim(),
    footerStoreText: footerStoreText.trim(),
    footerTrackText: footerTrackText.trim(),
    footerFaqText: footerFaqText.trim(),
    footerSupportText: footerSupportText.trim(),
    productLogos
  });

  // Pick the website color theme: instant local preview (this whole panel
  // restyles too), then persist the single key immediately — the debounced
  // full save carries websiteTheme as well, so no other editor field can
  // ever wipe the choice.
  const chooseWebsiteTheme = (id: ThemeId) => {
    setWebsiteTheme(id);
    applyTheme(id);
    setData('settings/website/websiteTheme', id).catch(err => {
      alert(err?.message || 'Could not save the website color.');
    });
  };

  useEffect(() => {
    if (!settingsReady || !websiteHydratedRef.current) return;
    if (websiteSaveTimerRef.current !== null) window.clearTimeout(websiteSaveTimerRef.current);
    websiteSaveTimerRef.current = window.setTimeout(() => {
      websiteSaveTimerRef.current = null;
      setData('settings/website', buildWebsiteSettings()).catch(err => {
        console.error('Website settings auto-save failed:', err);
      });
    }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settingsReady, websiteLogoUrl, websiteName, freeTrialEnabled, redeemTrialCodeEnabled,
    couponEnabled, authPageEnabled, showUserPanelOnWebsite, showAdminPanelOnWebsite,
    webMenuStoreEnabled, webMenuRulesEnabled, webMenuTrackEnabled, webMenuFaqEnabled,
    webMenuSupportEnabled, webMenuTelegramEnabled, webMenuBalanceEnabled, webMenuGenerateEnabled,
    stockRequestEnabled,
    navbarStoreText, navbarRulesText, navbarTrackText, navbarFaqText, navbarSupportText,
    navbarTelegramText, navbarAdminText, navbarMenuText, navbarCloseText, navbarTagline,
    navbarStoreDescription, navbarRulesDescription, navbarTrackDescription, navbarFaqDescription,
    navbarSupportDescription, navbarTelegramDescription, navbarAdminDescription,
    rulesTitle, rulesSubtitle, rulesDoneText,
    heroEyebrow, heroTitle, heroEyebrowVisible, heroTitleVisible, heroSubtitle,
    maintenanceEnabled, maintenanceTitle, maintenanceMessage, maintenanceContactText, maintenanceContactUrl,
    footerBrandText, footerYearText, footerCopyrightText, footerStoreText, footerTrackText,
    footerFaqText, footerSupportText, productLogos
  ]);

  // If not logged in, render the Admin Login Card. This branch MUST stay
  // below every hook — the website auto-save useRef/useEffect live further
  // up now — because an early return above them changes the hook count
  // between renders and crashes React with a blank screen right after login.
  if (!isAdminLoggedIn) {
    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md glass-deep border border-white/10 rounded-3xl p-8 shadow-2xl shadow-black/80 glass-glow text-center">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-400 mb-5">Game Panel</p>
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/15">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-extrabold text-white">Admin Authentication</h2>
          <p className="text-xs text-slate-400 mt-1 mb-6">Enter your administrator credentials to access store controls.</p>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-medium">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Username</label>
              <input
                type="text"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="admin"
                className="w-full bg-white/5 border border-white/10 focus:border-emerald-500 text-white text-sm rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Password</label>
              <input
                type="password"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-white/5 border border-white/10 focus:border-emerald-500 text-white text-sm rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/25 transition-all"
            >
              Access Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------
     Sidebar navigation — grouped sections, live count badges, active accent
     bar, collapsible rail (reference sidebar spec).
     ------------------------------------------------------------------------- */
  const navCounts: Record<AdminNavCountKey, number> = {
    products: products.length,
    keys: licenseKeys.length,
    trials: trialKeys?.length ?? 0,
    coupons: coupons.length,
    orders: orders.length,
    prebookings: preBookings.length,
    users: appUsers.length,
    // Badge = requests still waiting to be restocked.
    tickets: stockTickets.filter(t => (t.status || 'open') === 'open').length
  };

  const formatNavCount = (n: number) => (n >= 100 ? '99+' : String(n));

  // "Today" CTA card — paid orders placed since local midnight.
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const todayPaidOrders = paidOrders.filter(o => Number(o.createdAt || 0) >= dayStart.getTime());
  const todayRevenue = todayPaidOrders.reduce((n, o) => n + Number(o.finalAmount || 0), 0);

  let activeNavLabel = 'Dashboard';
  for (const group of ADMIN_NAV) {
    for (const item of group.items) {
      if (item.id === activeTab) {
        activeNavLabel = item.label;
        break;
      }
    }
  }

  const selectTab = (id: AdminTabId) => {
    setActiveTab(id);
    setMobileNavOpen(false);
  };

  const navRow = (item: AdminNavItem, rail: boolean) => {
    const IconComponent = item.icon;
    const isActive = activeTab === item.id;
    const count = item.countKey ? navCounts[item.countKey] : null;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => selectTab(item.id)}
        title={rail ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={`group relative flex items-center w-full h-10 rounded-xl text-[13px] font-bold transition-colors ${
          rail ? 'justify-center px-0' : 'gap-2.5 pl-2 pr-3'
        } ${
          isActive
            ? 'bg-emerald-500/15 text-emerald-400'
            : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <span className={`grid place-items-center w-8 h-8 rounded-lg shrink-0 transition-colors ${
          isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/[0.06] text-slate-400 group-hover:text-slate-300'
        }`}>
          <IconComponent className="w-4 h-4" />
        </span>
        {!rail && (
          <>
            <span className="flex-1 min-w-0 text-left truncate">{item.label}</span>
            {count !== null && (
              <span className={`shrink-0 min-w-[20px] h-5 px-1.5 grid place-items-center rounded-md text-[10px] font-black font-mono tabular-nums ${
                isActive ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/[0.08] text-slate-500'
              }`}>
                {formatNavCount(count)}
              </span>
            )}
          </>
        )}
        {rail && count !== null && count > 0 && (
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
        )}
        {isActive && (
          <span className="absolute right-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-l-full bg-emerald-500" />
        )}
      </button>
    );
  };

  const navGroup = (group: { section: string; items: AdminNavItem[] }, rail: boolean) => (
    <div key={group.section}>
      {rail ? (
        <div className="my-2.5 mx-3 border-t border-white/[0.06]" />
      ) : (
        <div className="px-3 pb-1.5 pt-1 text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
          {group.section}
        </div>
      )}
      <div className="space-y-1">{group.items.map(item => navRow(item, rail))}</div>
    </div>
  );

  const brandHeader = (rail: boolean, onClose?: () => void) => {
    const toggle = onClose ? (
      <button
        type="button"
        onClick={onClose}
        aria-label="Close navigation"
        className="shrink-0 p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    ) : rail ? (
      <button
        type="button"
        onClick={toggleRail}
        aria-label="Expand sidebar"
        className="shrink-0 p-1 rounded-lg bg-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    ) : (
      <button
        type="button"
        onClick={toggleRail}
        aria-label="Collapse sidebar"
        className="shrink-0 p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
    );

    if (rail) {
      return (
        <div className="flex items-center justify-center gap-1 h-16 shrink-0 px-2 border-b border-white/[0.08]">
          <div className="w-8 h-8 rounded-lg overflow-hidden bg-white/5 border border-white/10 shrink-0">
            <img src={websiteLogoUrl || '/logo.jpg'} alt="" className="w-full h-full object-cover" />
          </div>
          {toggle}
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-2 h-16 shrink-0 px-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl overflow-hidden bg-white/5 border border-white/10 shrink-0">
            <img src={websiteLogoUrl || '/logo.jpg'} alt="" className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white truncate">{websiteName || 'Game Panel'}</div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-emerald-400">Admin Panel</div>
          </div>
        </div>
        {toggle}
      </div>
    );
  };

  const sidebarBody = (rail: boolean, onClose?: () => void) => (
    <>
      {brandHeader(rail, onClose)}

      {/* Scrollable nav list — visible slim scrollbar so it's obvious
          every option is reachable. Header/footer stay pinned. */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 py-4 space-y-4">
        {ADMIN_NAV.map(group => navGroup(group, rail))}

        {!rail && (
          <div className="pt-1">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3.5 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">Today</div>
              <div className="text-xl font-black font-mono tabular-nums text-white">₹{todayRevenue}</div>
              <div className="text-[11px] text-slate-400">
                {todayPaidOrders.length} paid {todayPaidOrders.length === 1 ? 'order' : 'orders'} · {paidOrders.length} total
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Account footer — avatar + name + logout */}
      <div className="shrink-0 border-t border-white/[0.08] p-3 space-y-2">
        <div className={`flex items-center gap-2.5 ${rail ? 'justify-center' : ''}`}>
          <div className="w-9 h-9 rounded-full grid place-items-center bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs font-black uppercase shrink-0">
            {(settings.adminUsername || 'admin').charAt(0)}
          </div>
          {!rail && (
            <>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-white truncate">{settings.adminUsername || 'admin'}</div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Administrator</div>
              </div>
              <button
                type="button"
                onClick={onAdminLogout}
                aria-label="Logout"
                className="p-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
        {rail && (
          <button
            type="button"
            onClick={onAdminLogout}
            aria-label="Logout"
            className="w-full grid place-items-center py-2 rounded-xl bg-white/[0.06] text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </>
  );

  return (
    <div className="py-6 sm:py-8 max-w-[1440px] mx-auto px-3 sm:px-6">
      <div className="flex items-start gap-4 xl:gap-6">
        {/* Desktop sidebar — sticky at the top of the row so its full height
            (header + scrolling nav + pinned footer) stays inside the viewport */}
        <aside className={`hidden lg:flex sticky top-24 shrink-0 flex-col h-[calc(100vh-8rem)] overflow-hidden bg-[#0b101c] border border-white/[0.08] rounded-2xl transition-all duration-200 ${navRail ? 'w-[76px]' : 'w-[250px]'}`}>
          {sidebarBody(navRail)}
        </aside>

        {/* Content column */}
        <div className="flex-1 min-w-0">
          {/* Top header — the navbar Menu button opens the admin drawer, so
              no separate trigger here (that would be a second Menu button). */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-5 border-b border-slate-800">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
                Authenticated Admin Mode
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Store Control Center</h2>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {activeNavLabel} · Live
            </div>
          </div>
      
        {/* TAB CONTENT: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-8">
          
          {/* Metrics Row */}
          <div className="mb-3">
            <h3 className="text-sm font-bold text-white">Dashboard Statistics</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center justify-between gap-4">
              <div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Total Revenue</span>
                <div className="text-2xl font-black font-mono text-emerald-400 mt-1">₹{totalRevenue}</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center justify-between gap-4">
              <div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Total Sales</span>
                <div className="text-2xl font-black text-white mt-1">{totalSalesCount} Orders</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center justify-between gap-4">
              <div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Keys In Stock</span>
                <div className="text-2xl font-black text-teal-400 mt-1">{activeKeysCount} Active</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-400 border border-teal-500/20 flex items-center justify-center shrink-0">
                <Key className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center justify-between gap-4">
              <div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Keys Delivered</span>
                <div className="text-2xl font-black text-cyan-400 mt-1">{usedKeysCount} Sold</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Stock Availability Matrix Cards */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4 flex flex-wrap items-center justify-between gap-2">
              <span>Inventory Stock Overview</span>
              <span className="text-xs font-normal text-slate-400">{activeKeysCount} Total Active Keys</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {durations.map((dur) => {
                const prod = products.find(p => p.id === dur.productId);
                const activeForThis = licenseKeys.filter(
                  k => k.productId === dur.productId && k.durationId === dur.id && !k.used
                ).length;
                const isLow = activeForThis > 0 && activeForThis <= 2;
                const isOut = activeForThis === 0;

                return (
                  <div key={dur.id} className="bg-slate-950 p-4 rounded-2xl border border-white/10/80">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white text-sm truncate">{prod?.name || 'Product'}</div>
                        <div className="text-xs text-slate-400 truncate">{dur.name} ({dur.unit})</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                        isOut ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                        isLow ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                        'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}>
                        {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                      </span>
                    </div>

                    <div className="text-xl font-extrabold font-mono text-emerald-400 mt-2">
                      {activeForThis} <span className="text-xs font-normal text-slate-400">Keys</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Orders List */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4">Recent Transactions</h3>
            <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Order ID</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Amount</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10/60 text-slate-300">
                  {orders.slice(0, 5).map((ord) => (
                    <tr key={ord.id || ord.orderId} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5 font-mono font-bold text-white whitespace-nowrap">{ord.orderId}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{ord.productName}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{ord.durationName}</td>
                      <td className="px-4 py-3.5 font-mono text-emerald-400 whitespace-nowrap">₹{ord.finalAmount}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          {ord.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">No transactions recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* TAB CONTENT: ANALYTICS */}
      {activeTab === 'analytics' && (
        <AdminAnalytics
          orders={orders}
          products={products}
        />
      )}

      {/* TAB CONTENT: PRODUCTS */}
      {activeTab === 'products' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold text-white">Products Catalog</h3>
            <button
              onClick={() => handleOpenProductModal()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 shrink-0 transition-all"
            >
              <Plus className="w-4 h-4" /> Add Product
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product Name</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Category</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10/60 text-slate-300">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/30 transition-colors">
                    <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">{p.name}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">{p.category || 'General'}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        p.enabled !== false ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-white/10 text-slate-500'
                      }`}>
                        {p.enabled !== false ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenProductModal(p)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-400 transition-colors"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: DURATIONS */}
      {activeTab === 'durations' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold text-white">Access Durations</h3>
            <button
              onClick={() => handleOpenDurationModal()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 shrink-0 transition-all"
            >
              <Plus className="w-4 h-4" /> Add Duration
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration Name</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Unit</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10/60 text-slate-300">
                {durations.map((d) => {
                  const prod = products.find(p => p.id === d.productId);
                  return (
                    <tr key={d.id} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">{prod?.name || 'Unknown'}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{d.name}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-teal-500/10 text-teal-300 border border-teal-500/20">
                          {d.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenDurationModal(d)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-400 transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteDuration(d.id)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: PRICES */}
      {activeTab === 'prices' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold text-white">Pricing Matrix</h3>
            <button
              onClick={() => handleOpenPriceModal()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 shrink-0 transition-all"
            >
              <Plus className="w-4 h-4" /> Set Price
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Price</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10/60 text-slate-300">
                {prices.map((pr) => {
                  const prod = products.find(p => p.id === pr.productId);
                  const dur = durations.find(d => d.id === pr.durationId);
                  return (
                    <tr key={pr.id} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">{prod?.name || 'Unknown'}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{dur ? `${dur.name} (${dur.unit})` : 'Unknown'}</td>
                      <td className="px-4 py-3.5 font-mono font-bold text-emerald-400 whitespace-nowrap">₹{pr.price}</td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenPriceModal(pr)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-400 transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeletePrice(pr.id)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: BALANCE (packages + Scan & Pay top-ups) */}
      {activeTab === 'balance' && (
        <div className="space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Packages', value: balancePackages.length, tone: 'text-emerald-400' },
              { label: 'Top-ups', value: balanceOrders.length, tone: 'text-blue-400' },
              { label: 'Credited', value: balanceOrders.filter((o) => o.status === 'credited').length, tone: 'text-teal-400' },
              { label: 'Needs Review', value: balanceOrders.filter((o) => o.status === 'needs_review' || o.status === 'failed').length, tone: 'text-rose-400' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <p className={`text-xl font-black ${stat.tone}`}>{stat.value}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>

          {balanceError && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {balanceError}
            </div>
          )}

          {/* Packages */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-base font-bold text-white">Balance Packages</h3>
                <p className="text-xs text-slate-400 mt-0.5">₹ price the user pays → balance they receive. Shown on Register and the Balance page.</p>
              </div>
              <button
                onClick={() => handleOpenPkgModal()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 shrink-0 transition-all"
              >
                <Plus className="w-4 h-4" /> Add Package
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10/80">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Price (₹)</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Balance Get</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Status</th>
                    <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10/60 text-slate-300">
                  {balancePackages.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500 font-semibold">
                        No packages yet — add your first ₹ → balance package.
                      </td>
                    </tr>
                  )}
                  {balancePackages.map((pkg) => (
                    <tr key={pkg.id} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5 font-mono font-bold text-white whitespace-nowrap">₹{Number(pkg.inr).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3.5 font-mono font-bold text-emerald-400 whitespace-nowrap">{Number(pkg.balance).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                          pkg.enabled !== false
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                            : 'bg-slate-500/15 text-slate-400 border-white/10'
                        }`}>
                          {pkg.enabled !== false ? 'Active' : 'Hidden'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenPkgModal(pkg)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-400 transition-colors"
                            title="Edit price & balance"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeletePackage(pkg.id)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top-up orders */}
          <div className="bg-white/5 border border-white/10 rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-white/10">
              <h3 className="text-base font-bold text-white">Scan & Pay Top-ups</h3>
              <p className="text-xs text-slate-400 mt-0.5">UPI payments are verified automatically — credit manually only if a payment needs review.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">User</th>
                    <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Paid (₹)</th>
                    <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Gets</th>
                    <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Date</th>
                    <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Status</th>
                    <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10/60 text-slate-300">
                  {balanceOrders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500 font-semibold">No balance payments yet.</td>
                    </tr>
                  )}
                  {balanceOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-white">{order.username || '—'}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{order.paymentId || order.famOrderId || '—'}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-white whitespace-nowrap">₹{Number(order.inr || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3.5 font-mono font-bold text-emerald-400 whitespace-nowrap">{Number(order.balance || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                          order.status === 'credited'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                            : order.status === 'needs_review' || order.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-400 border-rose-500/25'
                              : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                        }`}>
                          {order.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {order.status !== 'credited' && (
                          <button
                            onClick={() => handleManualCredit(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 text-[11px] font-black"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Credit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: LICENSE KEYS */}
      {activeTab === 'keys' && (
        <div className="space-y-6">
          
          {/* Key Import Box */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <h3 className="text-base font-bold text-white mb-4">Add / Batch Import License Keys</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Select Product</label>
                <select
                  value={keyProductId}
                  onChange={(e) => {
                    setKeyProductId(e.target.value);
                    setKeyDurationId('');
                  }}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Choose Product</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Select Duration</label>
                <select
                  value={keyDurationId}
                  onChange={(e) => setKeyDurationId(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Choose Duration</option>
                  {durations.filter(d => d.productId === keyProductId).map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.unit})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Single Key Adder</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="KEY-1234-ABCD-5678"
                    value={singleKeyInput}
                    onChange={(e) => setSingleKeyInput(e.target.value)}
                    className="flex-1 bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={handleAddSingleKey}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 shrink-0 transition-all"
                  >
                    Add Key
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Bulk Key Importer (One key per line)</label>
                <textarea
                  rows={3}
                  placeholder={`NOVA-KEY-001-AAA\nNOVA-KEY-002-BBB\nNOVA-KEY-003-CCC`}
                  value={bulkKeysInput}
                  onChange={(e) => setBulkKeysInput(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleImportBulkKeys}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500 text-slate-950 font-bold text-xs hover:bg-teal-400 transition-all"
                >
                  <Upload className="w-3.5 h-3.5" /> Import Batch
                </button>
              </div>
            </div>
          </div>

          {/* Keys Inventory Tables */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <button
                onClick={() => setKeyFilterTab('active')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  keyFilterTab === 'active'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-white/10'
                }`}
              >
                Active Keys ({activeKeysCount})
              </button>
              <button
                onClick={() => setKeyFilterTab('used')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  keyFilterTab === 'used'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-white/10'
                }`}
              >
                Delivered / Used Keys ({usedKeysCount})
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Key Text</th>
                    <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10/60 text-slate-300">
                  {licenseKeys
                    .filter(k => (keyFilterTab === 'active' ? !k.used : k.used))
                    .map((k) => {
                      const prod = products.find(p => p.id === k.productId);
                      const dur = durations.find(d => d.id === k.durationId);
                      return (
                        <tr key={k.id} className="hover:bg-slate-900/30 transition-colors">
                          <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">{prod?.name || 'Unknown'}</td>
                          <td className="px-4 py-3.5 whitespace-nowrap">{dur?.name || 'Unknown'}</td>
                          <td className="px-4 py-3.5 font-mono text-emerald-400 select-all whitespace-nowrap">{k.key}</td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleDeleteKey(k.id)}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                              title="Delete Key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* TAB CONTENT: TRIAL KEYS */}
      {activeTab === 'trials' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-emerald-400" />
                  <span>Free Trial Keys Generator & Management</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Select a product, attach your actual license key, and click generate. The system creates a reusable Trial Code. The same code can be activated by unlimited users until you delete it.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Select Target Product</label>
                <select
                  value={trialProductId}
                  onChange={(e) => setTrialProductId(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Choose Product</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Trial Duration Title</label>
                <input
                  type="text"
                  value={trialDurationNameInput}
                  onChange={(e) => setTrialDurationNameInput(e.target.value)}
                  placeholder="2 Hours Free Trial"
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Single Actual Key Input & Generate Trial Code */}
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-6 space-y-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Save Actual Key & Generate Trial Code</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Enter the real key below. Enter the Trial Code manually. No random code is generated. When users enter that Trial Code, each user receives this actual key. The same Trial Code can be reused by unlimited users!
              </p>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  placeholder="Type Trial Code manually (e.g. NOVA-TRIAL-001)"
                  value={trialCodeInput}
                  onChange={(e) => setTrialCodeInput(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl px-3.5 py-3 focus:outline-none focus:border-emerald-500"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Paste Actual Real Key here (e.g. VIP-REALKEY-9922-8811)"
                  value={trialSingleKeyInput}
                  onChange={(e) => setTrialSingleKeyInput(e.target.value)}
                  className="flex-1 bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl px-3.5 py-3 focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleGenerateTrialKeyFromActualKey}
                  className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition-all shrink-0 flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  <span>Generate Trial Code</span>
                </button>
                </div>
              </div>
            </div>
          </div>

          {/* Trial Keys Table */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setTrialFilterTab('active')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    trialFilterTab === 'active'
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-white/10'
                  }`}
                >
                  Active Trial Codes ({trialKeys.length})
                </button>
                <button
                  onClick={() => setTrialFilterTab('used')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    trialFilterTab === 'used'
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-white/10'
                  }`}
                >
                  Activated Trial Codes ({trialKeys.filter(t => Number(t.usageCount || 0) > 0 || t.used).length})
                </button>
              </div>

              {trialKeys.filter(k => (trialFilterTab === 'active' ? true : (Number(k.usageCount || 0) > 0 || k.used))).length > 0 && (
                <button
                  onClick={handleClearAllFilteredTrialKeys}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-all flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All {trialFilterTab === 'active' ? 'Active' : 'Activated'}</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Generated Trial Code (For User)</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Saved Actual Key (Revealed)</th>
                    <th className="px-4 py-3.5 font-bold whitespace-nowrap">Claimed By / Date</th>
                    <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10/60 text-slate-300">
                  {trialKeys
                    .filter(k => (trialFilterTab === 'active' ? true : (Number(k.usageCount || 0) > 0 || k.used)))
                    .map((k) => {
                      const prod = products.find(p => p.id === k.productId);
                      const displayTrialCode = k.trialCode || k.key || 'N/A';
                      const displayActualKey = k.actualKey || k.key || 'N/A';

                      return (
                        <tr key={k.id} className="hover:bg-slate-900/30 transition-colors">
                          <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">{prod?.name || 'Unknown'}</td>
                          <td className="px-4 py-3.5 whitespace-nowrap">{k.durationName || '2 Hours Trial'}</td>
                          <td className="px-4 py-3.5 font-mono text-emerald-400 select-all font-bold whitespace-nowrap">{displayTrialCode}</td>
                          <td className="px-4 py-3.5 font-mono text-slate-300 select-all whitespace-nowrap">{displayActualKey}</td>
                          <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-emerald-400 font-semibold">
                                {Number(k.usageCount || 0)} activation{Number(k.usageCount || 0) === 1 ? '' : 's'} • Unlimited users
                              </span>
                              {k.lastUsedAt && (
                                <span className="text-[10px] text-slate-500">
                                  Last: {k.lastUsedByEmail || 'Trial User'} • {new Date(k.lastUsedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleDeleteTrialKey(k)}
                              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                              title="Delete Trial Key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  {trialKeys.filter(k => (trialFilterTab === 'active' ? true : (Number(k.usageCount || 0) > 0 || k.used))).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No {trialFilterTab} trial keys found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: COUPONS */}
      {activeTab === 'coupons' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold text-white">Discount Coupons</h3>
            <button
              onClick={() => handleOpenCouponModal()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 shrink-0 transition-all"
            >
              <Plus className="w-4 h-4" /> Create Coupon
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Code</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Discount</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Works On</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Min Order</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Usage</th><th className="px-4 py-3.5 font-bold whitespace-nowrap">Type</th><th className="px-4 py-3.5 font-bold whitespace-nowrap">Expiry</th>
                  <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10/60 text-slate-300">
                {coupons.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/30 transition-colors">
                    <td className="px-4 py-3.5 font-mono font-bold text-emerald-400 whitespace-nowrap">{c.code}</td>
                    <td className="px-4 py-3.5 font-bold whitespace-nowrap">{c.type === 'percentage' ? `${c.value}%` : `₹${c.value}`}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {(() => {
                        const productName = c.productId ? products.find(p => p.id === c.productId)?.name : null;
                        const durationObj = c.durationId ? durations.find(d => d.id === c.durationId) : null;
                        const priceObj = c.priceId ? prices.find(p => p.id === c.priceId) : null;
                        if (!productName && !durationObj && !priceObj) return <span className="text-slate-500">All products</span>;
                        return <span className="text-emerald-300 font-bold">{[productName, durationObj ? `${durationObj.name} ${durationObj.unit}` : null, priceObj ? `₹${priceObj.price}` : null].filter(Boolean).join(' · ') || 'All products'}</span>;
                      })()}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">₹{c.minOrderValue || 0}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">{c.usageCount||0} / {Number(c.usageLimit||0)>0 ? c.usageLimit : 'Unlimited'}</td><td className="px-4 py-3.5 whitespace-nowrap">{c.prebookingOnly ? 'Pre-booking only' : 'All orders'}</td><td className="px-4 py-3.5 whitespace-nowrap">{c.expiryDate || 'No expiry'}</td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleOpenCouponModal(c)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 transition-colors mr-1" title="Edit Coupon"><Edit className="w-3.5 h-3.5" /></button>
                      <button
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-rose-400 transition-colors"
                        title="Delete Coupon"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: PRE-BOOKINGS */}
      {activeTab === 'prebookings' && (
        <PreBookingManagement
          preBookings={preBookings}
          products={products}
          durations={durations}
          orders={orders}
          onAdd={() => handleOpenPreBookingModal()}
          onEdit={handleOpenPreBookingModal}
          onDelete={handleDeletePreBooking}
          onRelease={handleReleaseBooking}
          onDeleteRelease={handleDeleteRelease}
          onPermanentDelete={handlePermanentDeletePreBookingOrder}
          onCancel={handleCancelBooking}
        />
      )}

      {/* TAB CONTENT: ORDERS */}
      {activeTab === 'orders' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold text-white">Store Order Logs</h3>
            <div className="relative min-w-[200px]">
              <input
                type="text"
                placeholder="Search orders..."
                value={orderSearchTerm}
                onChange={(e) => setOrderSearchTerm(e.target.value.toLowerCase())}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-emerald-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/10/80 bg-white/5">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Order ID</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Product</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Duration</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Pay Amount</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Assigned Key</th>
                  <th className="px-4 py-3.5 font-bold whitespace-nowrap">Purchased At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10/60 text-slate-300">
                {orders
                  .filter(
                    o =>
                      !orderSearchTerm ||
                      o.orderId.toLowerCase().includes(orderSearchTerm) ||
                      o.productName.toLowerCase().includes(orderSearchTerm)
                  )
                  .map((ord) => (
                    <tr key={ord.id || ord.orderId} className="hover:bg-slate-900/30 transition-colors">
                      <td className="px-4 py-3.5 font-mono font-bold text-white whitespace-nowrap">{ord.orderId}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{ord.productName}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{ord.durationName}</td>
                      <td className="px-4 py-3.5 font-mono text-emerald-400 whitespace-nowrap">₹{ord.finalAmount}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-400 select-all whitespace-nowrap">{(ord.licenseKeys?.filter(Boolean).length ? ord.licenseKeys.join(' • ') : ord.licenseKey)}</td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                        {ord.createdAt ? new Date(ord.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'N/A'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: USERS (registered accounts from the Auth page) */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: 'Total Users', value: appUsers.length, icon: Users, tone: 'text-emerald-400' },
              { label: 'Total Logins', value: appUsers.reduce((s, u) => s + u.loginCount, 0), icon: LogIn, tone: 'text-amber-400' },
              { label: 'Active', value: appUsers.filter((u) => u.status === 'active').length, icon: CheckCircle2Icon, tone: 'text-emerald-400' },
              { label: 'Blocked', value: appUsers.filter((u) => u.status === 'blocked').length, icon: Ban, tone: 'text-rose-400' },
              { label: 'Wallet Balance', value: appUsers.reduce((s, u) => s + u.balance, 0).toLocaleString('en-IN'), icon: Wallet, tone: 'text-blue-400' },
            ].map((stat) => {
              const IconComponent = stat.icon;
              return (
                <div key={stat.label} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl bg-white/5 ${stat.tone}`}>
                    <IconComponent className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xl font-black text-white leading-tight">{stat.value}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{stat.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white/5 border border-white/10 rounded-3xl overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-white/10">
              <div>
                <h3 className="text-base font-extrabold text-white">Registered Users</h3>
                <p className="text-xs text-slate-400 mt-0.5">Wallet balance, login counts, blocking and account removal</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    value={usersSearch}
                    onChange={(e) => setUsersSearch(e.target.value)}
                    placeholder="Search username..."
                    className="pl-9 pr-3 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500/50 w-full sm:w-56"
                  />
                </div>
                <button
                  onClick={loadAppUsers}
                  disabled={usersLoading}
                  className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white transition-all disabled:opacity-50"
                  title="Refresh"
                >
                  <RefreshCw className={`w-4 h-4 ${usersLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {addUserOpen ? (
              <form onSubmit={submitAddUser} className="m-4 mb-0 p-4 rounded-2xl bg-[#080c15] border border-white/[0.08] space-y-3">
                <div>
                  <p className="text-sm font-bold text-white">Add User manually</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Creates the account immediately — the user signs in with these credentials and the starting wallet balance.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1.5">
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">Username</span>
                    <input
                      type="text"
                      value={addUsername}
                      onChange={(e) => setAddUsername(e.target.value)}
                      placeholder="3–24 characters"
                      autoComplete="off"
                      className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-slate-600 outline-none focus:border-emerald-500/50 font-mono"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">Password</span>
                    <input
                      type="text"
                      value={addPassword}
                      onChange={(e) => setAddPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      autoComplete="off"
                      className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-slate-600 outline-none focus:border-emerald-500/50 font-mono"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">Balance (₹)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={addBalance}
                      onChange={(e) => setAddBalance(e.target.value)}
                      placeholder="0"
                      autoComplete="off"
                      className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-slate-600 outline-none focus:border-emerald-500/50 font-mono tabular-nums"
                    />
                  </label>
                </div>
                {addUserError && (
                  <p className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {addUserError}
                  </p>
                )}
                {addUserDone && (
                  <p className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {addUserDone}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={addUserBusy}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    {addUserBusy ? 'Adding…' : 'Add User'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddUserOpen(false); setAddUserError(''); setAddUserDone(''); }}
                    className="px-4 py-2.5 rounded-xl border border-white/10 text-slate-400 hover:text-white text-xs font-bold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="px-5 py-4 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => { setAddUserOpen(true); setAddUserError(''); setAddUserDone(''); }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm py-3.5 transition-colors active:scale-[0.99]"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  Add User
                </button>
              </div>
            )}

            {usersError && (
              <div className="p-4 m-4 mb-0 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {usersError}
              </div>
            )}

            {usersLoading && appUsers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 font-semibold">Loading users…</div>
            ) : appUsers.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="w-8 h-8 mx-auto text-slate-600 mb-3" />
                <p className="text-sm font-bold text-slate-400">No accounts yet</p>
                <p className="text-xs text-slate-500 mt-1">Users appear here after they sign up on the Auth page — or use <b>Add User</b> above to create one manually.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-black/30 text-slate-400 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">User</th>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Password</th>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Wallet</th>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Status</th>
                      <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Logins</th>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Joined</th>
                      <th className="px-4 py-3.5 font-bold text-left whitespace-nowrap">Last Login</th>
                      <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10/60 text-slate-300">
                    {appUsers
                      .filter((u) => {
                        const q = usersSearch.trim().toLowerCase();
                        return !q || u.username.toLowerCase().includes(q) || u.password.toLowerCase().includes(q);
                      })
                      .map((user) => (
                        <tr key={user.key} className="hover:bg-slate-900/30 transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-500 to-amber-500 text-black font-black text-xs flex items-center justify-center">
                                {(user.username || '?').charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{user.username}</p>
                                <p className="text-[10px] text-slate-500 font-mono truncate">{user.key}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 font-mono text-xs text-amber-300 select-all">
                              {user.password || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <button
                              onClick={() => { setBalanceEditUser(user); setBalanceEditMode('set'); setBalanceEditInput(String(user.balance ?? 0)); setBalanceEditError(''); }}
                              title="Set or add wallet balance"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-500/15 border border-blue-500/25 text-blue-300 text-xs font-black hover:bg-blue-500/25 transition-all"
                            >
                              <Wallet size={12} /> ₹{user.balance ?? 0}
                            </button>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                              user.status === 'blocked'
                                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/25'
                                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                            }`}>
                              {user.status}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-black text-white whitespace-nowrap">{user.loginCount}</td>
                          <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                            {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                            {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={async () => {
                                  const block = user.status !== 'blocked';
                                  if (block && !window.confirm(`Block ${user.username}? They will no longer be able to sign in.`)) return;
                                  try {
                                    await setUserBlocked(user.key, block);
                                    setAppUsers((prev) => prev.map((u) => u.key === user.key ? { ...u, status: block ? 'blocked' : 'active' } : u));
                                  } catch {
                                    setUsersError('Failed to update user status.');
                                  }
                                }}
                                className={`px-3 py-2 rounded-xl text-[11px] font-black transition-all ${
                                  user.status === 'blocked'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/25'
                                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/25 hover:bg-amber-500/25'
                                }`}
                              >
                                {user.status === 'blocked' ? 'Unblock' : 'Block'}
                              </button>
                              <button
                                onClick={async () => {
                                  if (!window.confirm(`Delete ${user.username} permanently? This cannot be undone.`)) return;
                                  try {
                                    await deleteUserAccount(user.key);
                                    setAppUsers((prev) => prev.filter((u) => u.key !== user.key));
                                  } catch {
                                    setUsersError('Failed to delete user.');
                                  }
                                }}
                                className="px-3 py-2 rounded-xl text-[11px] font-black bg-rose-500/15 text-rose-400 border border-rose-500/25 hover:bg-rose-500/25 transition-all"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {appUsers.filter((u) => {
                  const q = usersSearch.trim().toLowerCase();
                  return !q || u.username.toLowerCase().includes(q) || u.password.toLowerCase().includes(q);
                }).length === 0 && (
                  <div className="p-8 text-center text-sm text-slate-500 font-semibold">No users match “{usersSearch}”.</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: ADMIN CONSOLE */}
      {activeTab === 'admin-console' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-6 max-w-2xl">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Admin Console</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Update the administrator username and password.</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Current Username</div>
            <div className="text-sm font-bold text-white mt-1">{settings.adminUsername || 'admin'}</div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Current Password</label>
            <input type="password" value={currentAdminPassword} onChange={e=>setCurrentAdminPassword(e.target.value)} placeholder="Enter current password" autoComplete="current-password" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500" />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">New Username</label>
            <input type="text" value={newAdminUsername} onChange={e=>setNewAdminUsername(e.target.value)} placeholder="Leave empty to keep current username" autoComplete="username" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">New Password</label>
              <input type="password" value={newAdminPassword} onChange={e=>setNewAdminPassword(e.target.value)} placeholder="Minimum 8 characters" autoComplete="new-password" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Confirm New Password</label>
              <input type="password" value={confirmAdminPassword} onChange={e=>setConfirmAdminPassword(e.target.value)} placeholder="Repeat new password" autoComplete="new-password" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          <button onClick={handleUpdateAdminAccount} disabled={updatingAdminAccount} className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20">
            {updatingAdminAccount ? 'Updating Admin Account...' : 'Update Admin Account'}
          </button>

          <p className="text-[11px] leading-5 text-slate-500">After a successful update, the current admin session is logged out so you can sign in again with the new credentials.</p>
        </div>
      )}

      {/* TAB CONTENT: WEBSITE */}
      {activeTab === 'website' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Globe2 className="w-5 h-5 text-emerald-400" /> Website Editor</h3>
              <p className="text-xs text-slate-400 mt-1">Choose one simple section below. Only its options are shown, so settings stay easy to use.</p>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {([
                ['design', 'Design & Branding'], ['menu', 'Menu & Panels'], ['checkout', 'Checkout'],
                ['free-trial', 'Free Trial'], ['maintenance', 'Maintenance & Update']
              ] as const).map(([id, label]) => <button key={id} type="button" onClick={() => setWebsiteSection(id)} className={`shrink-0 rounded-xl px-3 py-2.5 text-xs font-bold transition ${websiteSection === id ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 border border-white/10 text-slate-400 hover:text-white'}`}>{label}</button>)}
            </div>
            <div className={websiteSection === 'design' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'hidden'}>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Website Logo</label>
                <p className="text-[11px] text-slate-500 -mt-1 mb-2">Also shown as the round badge on the login page (in place of the lock icon). Clear the URL below to show the lock icon instead.</p>
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center shrink-0">
                    <img src={websiteLogoUrl || '/logo.jpg'} alt="Website logo" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer hover:bg-emerald-400 transition">
                        <Upload className="w-4 h-4" />
                        {uploadingWebsiteLogo ? 'Uploading...' : 'Upload Logo'}
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.gif"
                          className="hidden"
                          disabled={uploadingWebsiteLogo}
                          onChange={async e => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (!file) return;
                            try {
                              setUploadingWebsiteLogo(true);
                              const url = await uploadWebsiteLogo(file);
                              setWebsiteLogoUrl(url);
                              await setData('settings/website/websiteLogoUrl', url);
                            } catch (err: any) {
                              alert(err?.message || 'Website logo upload failed.');
                            } finally {
                              setUploadingWebsiteLogo(false);
                            }
                          }}
                        />
                      </label>
                      <span className="text-[11px] text-slate-500">PNG, JPG, WEBP, GIF · max 300 KB</span>
                    </div>
                    <input value={websiteLogoUrl} onChange={e=>setWebsiteLogoUrl(e.target.value)} placeholder="Or paste an image URL..." className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" />
                  </div>
                </div>
              </div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Website / Navbar Name</label><input value={websiteName} onChange={e=>setWebsiteName(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer Brand</label><input value={footerBrandText} onChange={e=>setFooterBrandText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            </div>
            <div className={websiteSection === 'design' ? 'rounded-3xl border border-white/10 bg-white/5 p-6 space-y-4' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Website Color & UI</h4>
                <p className="text-xs text-slate-400 mt-1">Pick the color the whole website runs in — page, buttons, glows, cards, badges and confetti all switch together. Saves automatically and applies live for every visitor, no reload needed.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {THEMES.map(theme => {
                  const active = websiteTheme === theme.id;
                  const [bg, tile, accent, accent2] = theme.swatches;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => chooseWebsiteTheme(theme.id)}
                      aria-pressed={active}
                      className={`group rounded-2xl border p-4 text-left transition ${active ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-white/10 bg-white/5 hover:border-white/30'}`}
                    >
                      {/* mini preview of that theme: page, glow, tile, CTAs */}
                      <div className="relative h-24 overflow-hidden rounded-xl border border-white/10" style={{ backgroundColor: bg }}>
                        <div
                          className="absolute inset-0"
                          style={{ background: `radial-gradient(140px 70px at 18% 0%, ${accent}40, transparent 70%), radial-gradient(120px 60px at 85% 100%, ${accent2}33, transparent 70%)` }}
                        />
                        <div className="absolute left-3 right-3 top-3 h-3 rounded-md border border-white/10" style={{ backgroundColor: tile }} />
                        <div className="absolute bottom-3 left-3 flex gap-1.5">
                          <span className="h-5 w-16 rounded-md" style={{ backgroundColor: accent }} />
                          <span className="h-5 w-10 rounded-md border border-white/15 bg-white/5" />
                        </div>
                        <span className="absolute bottom-3.5 right-3 h-3.5 w-3.5 rounded-full" style={{ backgroundColor: accent2 }} />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white">{theme.name}</span>
                        <span className={`text-[10px] font-black uppercase tracking-[0.18em] ${active ? 'text-emerald-300' : 'text-slate-500 group-hover:text-slate-300'}`}>{active ? 'Active' : 'Select'}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-400">{theme.blurb}</p>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={websiteSection === 'free-trial' ? 'space-y-4' : 'hidden'}>
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/10 p-4">
                <div><h4 className="text-sm font-bold text-white">Free Trial Card</h4><p className="mt-1 text-xs text-slate-400">Show or hide the complete free-trial card for users.</p></div>
                <button type="button" onClick={() => setFreeTrialEnabled(enabled => !enabled)} className={`shrink-0 rounded-xl px-4 py-2 text-xs font-black transition ${freeTrialEnabled ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}>{freeTrialEnabled ? 'ENABLED' : 'DISABLED'}</button>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/10 p-4"><div><h4 className="text-sm font-bold text-white">Redeem Trial Code</h4><p className="mt-1 text-xs text-slate-400">Keep existing admin-created code redemption available separately.</p></div><button type="button" onClick={() => setRedeemTrialCodeEnabled(enabled => !enabled)} className={`shrink-0 rounded-xl px-4 py-2 text-xs font-black transition ${redeemTrialCodeEnabled ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}>{redeemTrialCodeEnabled ? 'ENABLED' : 'DISABLED'}</button></div>
            </div>
            <div className={websiteSection === 'checkout' ? 'flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/10 p-4' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Coupon Code</h4>
                <p className="mt-1 text-xs text-slate-400">Show or hide the coupon code field for users. When hidden, the apply-coupon step is skipped entirely.</p>
              </div>
              <button
                type="button"
                onClick={() => setCouponEnabled(enabled => !enabled)}
                className={`shrink-0 rounded-xl px-4 py-2 text-xs font-black transition ${couponEnabled ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}
              >
                {couponEnabled ? 'ENABLED' : 'DISABLED'}
              </button>
            </div>
            <div className={websiteSection === 'menu' ? 'rounded-2xl border border-white/10 bg-white/10 p-4 space-y-3' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Website Panel Visibility</h4>
                <p className="mt-1 text-xs text-slate-400">Control whether visitors see the Store and whether the Admin menu entry appears on the website. A signed-in admin can always open the Control Panel. When the Auth page is OFF, the Admin entry stays visible automatically — it is the only way to sign in, so you can never lock yourself out.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button type="button" onClick={() => setShowUserPanelOnWebsite(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${showUserPanelOnWebsite ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Website: User Store</span><span className="text-[10px] font-black">{showUserPanelOnWebsite ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setShowAdminPanelOnWebsite(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${showAdminPanelOnWebsite ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Website: Admin Menu</span><span className="text-[10px] font-black">{showAdminPanelOnWebsite ? 'ON' : 'OFF'}</span></button>
              </div>
            </div>
            <div className={websiteSection === 'menu' ? 'rounded-2xl border border-white/10 bg-white/10 p-4 space-y-3' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Auth Page (Sign In / Create Account)</h4>
                <p className="mt-1 text-xs text-slate-400">ON — visitors must sign in or create an account before using the store; a signed-in account's email is attached to its orders. OFF — the store opens for everyone as guest checkout (no login). Checkout never asks for an email either way — visitors just select a product and duration and pay. Admins sign in from the Menu → Admin entry (shown whenever the Auth page is OFF).</p>
              </div>
              <button
                type="button"
                onClick={() => setAuthPageEnabled(enabled => !enabled)}
                className={`flex items-center justify-between w-full rounded-xl border px-3 py-3 text-left transition ${authPageEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}
              >
                <span className="text-xs font-bold">Auth Page</span>
                <span className="text-[10px] font-black">{authPageEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            <div className={websiteSection === 'menu' ? 'rounded-2xl border border-white/10 bg-white/10 p-4 space-y-3' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Website Menu Items</h4>
                <p className="mt-1 text-xs text-slate-400">Switch each entry of the public website Menu on or off. Balance and Generate Key only appear for signed-in resellers. Changes save automatically — no Save button needed.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button type="button" onClick={() => setWebMenuStoreEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuStoreEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Store</span><span className="text-[10px] font-black">{webMenuStoreEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuRulesEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuRulesEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Follow Rules</span><span className="text-[10px] font-black">{webMenuRulesEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuTrackEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuTrackEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Track Order</span><span className="text-[10px] font-black">{webMenuTrackEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuFaqEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuFaqEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">FAQ</span><span className="text-[10px] font-black">{webMenuFaqEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuSupportEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuSupportEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Support</span><span className="text-[10px] font-black">{webMenuSupportEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuTelegramEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuTelegramEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Telegram Support</span><span className="text-[10px] font-black">{webMenuTelegramEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuBalanceEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuBalanceEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Balance (Wallet)</span><span className="text-[10px] font-black">{webMenuBalanceEnabled ? 'ON' : 'OFF'}</span></button>
                <button type="button" onClick={() => setWebMenuGenerateEnabled(enabled => !enabled)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${webMenuGenerateEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Generate Key</span><span className="text-[10px] font-black">{webMenuGenerateEnabled ? 'ON' : 'OFF'}</span></button>
              </div>
              <p className="text-[11px] text-slate-500">Logout stays visible always so signed-in users can always end their session (returns to the Auth page when it is enabled, or to the Store when it is disabled).</p>
            </div>
            <div className={websiteSection === 'menu' ? 'rounded-2xl border border-white/10 bg-white/10 p-4 space-y-3' : 'hidden'}>
              <div>
                <h4 className="text-sm font-bold text-white">Request Stock (Restock Tickets)</h4>
                <p className="mt-1 text-xs text-slate-400">ON — sold-out plans show a blue <b>Request Stock</b> button on Generate Key and in the Store, so users can ask you to restock a specific plan. OFF — the button disappears everywhere for users (existing tickets stay readable in Tickets / My Stock Requests) and new sends are refused by the server too. Changes save automatically.</p>
              </div>
              <button
                type="button"
                onClick={() => setStockRequestEnabled(enabled => !enabled)}
                className={`flex items-center justify-between w-full rounded-xl border px-3 py-3 text-left transition ${stockRequestEnabled ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}
              >
                <span className="text-xs font-bold">Request Stock</span>
                <span className="text-[10px] font-black">{stockRequestEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>
          <div className={websiteSection === 'design' ? 'bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5' : 'hidden'}>
            <div>
              <h4 className="text-sm font-bold text-white">Product Download Logos</h4>
              <p className="text-xs text-slate-400 mt-1">Set a separate logo for each product. It will appear beside the Download APK button on purchase and trial success screens.</p>
            </div>
            <div className="space-y-3">
              {products.map(product => (
                <div key={product.id} className="grid grid-cols-1 sm:grid-cols-[180px_1fr_auto] gap-3 items-center bg-white/10 border border-white/10 rounded-2xl p-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-10 h-10 rounded-xl overflow-hidden border border-slate-700 bg-slate-900 shrink-0 flex items-center justify-center">
                      <img src={productLogos[product.id] || product.icon || '/logo.jpg'} alt="" className="w-full h-full object-cover" />
                    </div>
                    <span className="text-xs font-bold text-white truncate">{product.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer hover:bg-emerald-400 transition">
                      <Upload className="w-4 h-4" />
                      {uploadingProductLogo === product.id ? 'Uploading...' : 'Upload Logo'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.gif"
                        className="hidden"
                        disabled={uploadingProductLogo === product.id}
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = '';
                          if (!file) return;
                          try {
                            setUploadingProductLogo(product.id);
                            const url = await uploadProductLogo(product.id, file);
                            setProductLogos(prev => ({ ...prev, [product.id]: url }));
                            await setData(`settings/website/productLogos/${product.id}`, url);
                          } catch (err: any) {
                            alert(err?.message || 'Logo upload failed.');
                          } finally {
                            setUploadingProductLogo(null);
                          }
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-slate-500">PNG, JPG, WEBP · max 300 KB</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => { setProductLogos(prev => { const next = { ...prev }; delete next[product.id]; return next; }); await deleteData(`settings/website/productLogos/${product.id}`); }}
                    className="h-10 px-3 rounded-xl bg-white/10 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 text-xs font-bold"
                    title="Use default logo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {products.length === 0 && <p className="text-xs text-slate-500">Add products first to configure their logos.</p>}
            </div>
          </div>
          <div className={websiteSection === 'menu' ? 'bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5' : 'hidden'}>
            <div><h4 className="text-sm font-bold text-white">Menu Bar & Navigation</h4><p className="text-xs text-slate-400 mt-1">These fields match the actual public Menu. Pre-Booking is intentionally not a menu item; it remains inside the Store flow.</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                ['Menu Button',navbarMenuText,setNavbarMenuText],['Close Button',navbarCloseText,setNavbarCloseText],
                ['Store',navbarStoreText,setNavbarStoreText],['Follow Rules',navbarRulesText,setNavbarRulesText],
                ['Track Order',navbarTrackText,setNavbarTrackText],['FAQ',navbarFaqText,setNavbarFaqText],
                ['Support',navbarSupportText,setNavbarSupportText],['Telegram Support',navbarTelegramText,setNavbarTelegramText],
                ['Admin',navbarAdminText,setNavbarAdminText],['Navbar Tagline',navbarTagline,setNavbarTagline],
                ['Store Description',navbarStoreDescription,setNavbarStoreDescription],['Rules Description',navbarRulesDescription,setNavbarRulesDescription],
                ['Track Description',navbarTrackDescription,setNavbarTrackDescription],['FAQ Description',navbarFaqDescription,setNavbarFaqDescription],
                ['Support Description',navbarSupportDescription,setNavbarSupportDescription],['Telegram Description',navbarTelegramDescription,setNavbarTelegramDescription],
                ['Admin Description',navbarAdminDescription,setNavbarAdminDescription],['Rules Title',rulesTitle,setRulesTitle],
                ['Rules Subtitle',rulesSubtitle,setRulesSubtitle],['Rules Done Text',rulesDoneText,setRulesDoneText]
              ].map(([label,value,setter])=><div key={label as string}><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">{label as string}</label><input value={value as string} onChange={e=>(setter as any)(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>)}
            </div>
          </div>
          <div className={websiteSection === 'design' ? 'bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5' : 'hidden'}>
            <h4 className="text-sm font-bold text-white">Homepage Hero Content</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button type="button" onClick={() => setHeroEyebrowVisible(visible => !visible)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${heroEyebrowVisible ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Auto-Delivery License Portal</span><span className="text-[10px] font-black">{heroEyebrowVisible ? 'ON' : 'OFF'}</span></button>
              <button type="button" onClick={() => setHeroTitleVisible(visible => !visible)} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition ${heroTitleVisible ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-800 bg-slate-900 text-slate-400'}`}><span className="text-xs font-bold">Game Panel Heading</span><span className="text-[10px] font-black">{heroTitleVisible ? 'ON' : 'OFF'}</span></button>
            </div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Eyebrow</label><input value={heroEyebrow} onChange={e=>setHeroEyebrow(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Main Heading</label><input value={heroTitle} onChange={e=>setHeroTitle(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Subtitle</label><textarea rows={3} value={heroSubtitle} onChange={e=>setHeroSubtitle(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 resize-y" /></div>
          </div>
          <div className={websiteSection === 'maintenance' ? 'bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5' : 'hidden'}>
            <div className="flex items-center justify-between gap-4"><div><h4 className="text-sm font-bold text-white">Website & App Maintenance</h4><p className="text-xs text-slate-400 mt-1">When enabled, users see the maintenance card while admin remains accessible.</p></div><button onClick={()=>setMaintenanceEnabled(v=>!v)} className={`px-4 py-2 rounded-xl text-xs font-black ${maintenanceEnabled?'bg-rose-500 text-white':'bg-emerald-500 text-slate-950'}`}>{maintenanceEnabled?'ON':'OFF'}</button></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Maintenance Title</label><input value={maintenanceTitle} onChange={e=>setMaintenanceTitle(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Maintenance Message</label><textarea rows={3} value={maintenanceMessage} onChange={e=>setMaintenanceMessage(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Contact Button Text</label><input value={maintenanceContactText} onChange={e=>setMaintenanceContactText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div><div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Contact URL</label><input value={maintenanceContactUrl} onChange={e=>setMaintenanceContactUrl(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div></div>
          </div>
          <div className={websiteSection === 'design' ? 'bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5' : 'hidden'}>
            <h4 className="text-sm font-bold text-white">Footer Content</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer Brand</label><input value={footerBrandText} onChange={e=>setFooterBrandText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Year</label><input value={footerYearText} onChange={e=>setFooterYearText(e.target.value)} placeholder="2026" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Copyright Text</label><input value={footerCopyrightText} onChange={e=>setFooterCopyrightText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer Store Link</label><input value={footerStoreText} onChange={e=>setFooterStoreText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer Track Order Link</label><input value={footerTrackText} onChange={e=>setFooterTrackText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer FAQ Link</label><input value={footerFaqText} onChange={e=>setFooterFaqText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Footer Support Link</label><input value={footerSupportText} onChange={e=>setFooterSupportText(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
            </div>
          </div>
          <p className="text-[11px] text-center text-slate-500">Changes save automatically — there is no Save button. Every toggle and field is written to Firebase as soon as you stop editing it.</p>
        </div>
      )}

      {/* TAB CONTENT: APK DOWNLOADS */}
      {activeTab === 'apk-links' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Product APK Downloads</h3>
              <p className="text-xs text-slate-400 mt-1">Select a product and add APK releases using a direct download URL. Multiple APK versions can be kept for the same product; existing releases are never deleted automatically. Users only see APKs mapped to the product they purchased or activated in a trial.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Select Product</label>
                <select value={apkLinkProductId} onChange={e=>setApkLinkProductId(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3">
                  <option value="">Select a product</option>
                  {products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">APK Version</label>
                <input value={apkLinkVersionInput} onChange={e=>setApkLinkVersionInput(e.target.value)} placeholder="v2.4.0" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">APK Display Name (optional)</label>
              <input value={apkLinkNameInput} onChange={e=>setApkLinkNameInput(e.target.value)} placeholder="APK v2.4.0" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" />
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white">APK Download URL</h4>
                <p className="text-[10px] text-slate-500 mt-1">Add the APK's direct download link — host the file on GitHub Releases, Google Drive, Dropbox, OneDrive, a CDN, your own server, or any HTTP/HTTPS URL.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={apkLinkUrlInput} onChange={e=>setApkLinkUrlInput(e.target.value)} placeholder="https://example.com/app.apk" className="sm:col-span-2 w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" />
              </div>
              <button type="button" onClick={handleAddProductApkUrl} disabled={uploadingProductApk || !apkLinkUrlInput.trim()} className="px-4 py-3 rounded-xl bg-sky-500 text-slate-950 text-xs font-black hover:bg-sky-400 disabled:opacity-50">
                {uploadingProductApk ? 'Saving APK...' : 'Add APK for Selected Product'}
              </button>
            </div>
            <p className="text-[10px] text-slate-500">Each URL creates a new release. Existing APK releases are never replaced or deleted automatically. Admin Delete is required to remove a release.</p>
          </div>

          <div className="space-y-3">
            {products.map(product => {
              const links = [...(product.apkLinks || [])].sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
              return (
                <div key={product.id} className="bg-white/5 border border-white/10 rounded-2xl p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">{product.name}</div>
                      {links.length > 0 ? (
                        <div className="mt-2 space-y-2">
                          {links.map((link, index) => (
                            <div key={link.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/10 p-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-emerald-400">{link.name}</span>
                                  {link.version && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">{link.version}</span>}
                                  {index === 0 && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">Latest</span>}
                                  {link.fileSize ? <span className="text-[9px] text-slate-500">{(link.fileSize/(1024*1024)).toFixed(2)} MB</span> : null}
                                </div>
                                <p className="text-[10px] text-slate-500 mt-1 truncate">{link.fileName || link.url}</p>
                              </div>
                              <button onClick={()=>handleDeleteApkLink(product, link.id)} disabled={deletingProductApkId===product.id} className="shrink-0 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 text-xs font-bold">{deletingProductApkId===product.id ? 'Deleting...' : 'Delete'}</button>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-xs text-slate-500 mt-1">No APK uploaded for this product.</p>}
                    </div>
                  </div>
                </div>
              );
            })}
            {products.length===0 && <p className="text-xs text-slate-500">Add products first to configure product APKs.</p>}
          </div>
        </div>
      )}

      {/* TAB CONTENT: HELP — the Telegram contact the user menu opens */}
      {/* TAB CONTENT: TICKETS */}
      {activeTab === 'tickets' && (() => {
        const openNow = (t: StockTicket) => (t.status || 'open') === 'open';
        const filteredTickets = ticketFilter === 'all' ? stockTickets : stockTickets.filter(t => openNow(t) === (ticketFilter === 'open'));
        const openTickets = stockTickets.filter(openNow).length;

        const toggleTicketStatus = async (ticket: StockTicket) => {
          try {
            // null deletes resolvedAt in Firebase — a reopened ticket leaves
            // no stale "resolved" timestamp behind.
            await updateData(`tickets/${ticket.id}`, openNow(ticket)
              ? { status: 'resolved', resolvedAt: Date.now() }
              : { status: 'open', resolvedAt: null });
          } catch (err: any) {
            alert(`Ticket could not be updated. ${err?.message || 'Please check your connection.'}`);
          }
        };

        const removeTicket = async (ticket: StockTicket) => {
          if (!confirm(`Delete ticket ${ticket.id}? This cannot be undone.`)) return;
          try {
            await deleteData(`tickets/${ticket.id}`);
          } catch (err: any) {
            alert(`Ticket could not be deleted. ${err?.message || 'Please check your connection.'}`);
          }
        };

        return (
        <div className="space-y-4 max-w-3xl">
          {/* Header tile — counts, bot status, filter chips */}
          <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-violet-400" />
              <h3 className="text-base font-bold text-white">Stock Request Tickets</h3>
              <span className="ml-auto text-[10px] font-black font-mono uppercase tracking-wider px-2 py-1 rounded-md border bg-amber-500/10 text-amber-300 border-amber-500/25">
                {openTickets} open
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Requests users sent for out-of-stock plans. They are always listed here — even when the
              Ticket Bot in <span className="text-slate-300 font-bold">Help</span> is not configured yet.
            </p>

            {(!ticketBotCfg.botToken || !ticketBotCfg.adminChatId) && (
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <span className="flex-1 min-w-[200px] text-[11px] font-bold text-amber-300">
                  Ticket bot delivery is not fully set up — configure it in Help so requests also reach your Telegram.
                </span>
                <button
                  type="button"
                  onClick={() => selectTab('help')}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[10px] font-black uppercase tracking-wider transition-colors"
                >
                  Open Help
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {(['all', 'open', 'resolved'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setTicketFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-colors ${
                    ticketFilter === filter
                      ? 'bg-emerald-500 border-emerald-500 text-white'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {filter} ({filter === 'all' ? stockTickets.length : stockTickets.filter(t => openNow(t) === (filter === 'open')).length})
                </button>
              ))}
            </div>
          </div>

          {/* Ticket list */}
          <div className="bg-white/5 border border-white/10 rounded-3xl overflow-hidden">
            {filteredTickets.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 font-semibold">
                {stockTickets.length === 0
                  ? 'No stock requests yet — users can send one from Generate Key or the store when a plan is sold out.'
                  : `No ${ticketFilter} tickets right now.`}
              </p>
            ) : (
              <div className="divide-y divide-white/5">
                {filteredTickets.map((ticket) => {
                  const resolved = !openNow(ticket);
                  return (
                    <div key={ticket.id} className="p-4 sm:p-5 flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white">{ticket.id}</span>
                          <span
                            className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border ${
                              resolved
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                                : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                            }`}
                          >
                            {resolved ? 'Resolved' : 'Open'}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                            {new Date(Number(ticket.createdAt) || 0).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-white">
                          {ticket.productName}
                          {ticket.durationName ? <span className="text-slate-500"> · {ticket.durationName}</span> : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Requested by <span className="font-mono text-slate-300">{ticket.username || ticket.userKey}</span>
                        </p>
                        {ticket.message && (
                          <p className="mt-2 text-xs text-slate-300 bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 whitespace-pre-wrap break-words">
                            {ticket.message}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleTicketStatus(ticket)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-colors ${
                            resolved
                              ? 'border-white/10 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> {resolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTicket(ticket)}
                          title="Delete ticket"
                          className="p-2 rounded-lg border border-white/10 text-slate-500 hover:text-rose-400 hover:border-rose-400/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {activeTab === 'help' && (() => {
        const stripAt = (v?: string) => String(v || '').trim().replace(/^@+/, '');
        const adminHandle = stripAt(telegramAdminIdInput);
        const botHandle = stripAt(settings.telegramBotUsername);
        const configured = String(setupChannelUrlSetting || settings.telegramUrl || '').trim();
        // Same priority as the user menu's NEED HELP card.
        const previewHref = adminHandle && !/^\d+$/.test(adminHandle)
          ? `https://t.me/${adminHandle}`
          : botHandle
            ? `https://t.me/${botHandle}`
            : /^(https?:\/\/)?(t\.me|tg:)/i.test(configured)
              ? (/^https?:/i.test(configured) ? configured : `https://${configured.replace(/^\/+/, '')}`)
              : 'https://t.me';
        const previewLabel = adminHandle && !/^\d+$/.test(adminHandle)
          ? `t.me/${adminHandle} (admin chat)`
          : botHandle
            ? `t.me/${botHandle} (bot chat)`
            : previewHref;

        return (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-6 max-w-2xl">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Help — Telegram Contact</h3>
          </div>
          <p className="text-xs text-slate-500">
            This is what the user menu's <span className="text-slate-300 font-bold">NEED HELP → Telegram</span> button
            opens. It launches Telegram directly (app or web) — never a plain website.
          </p>

          {helpSavedMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold">
              Help settings saved successfully!
            </div>
          )}
          {telegramConnectMsg && (
            <div className={`p-3 rounded-xl border text-xs font-bold ${telegramConnectMsg.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-400'}`}>
              {telegramConnectMsg.text}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Telegram Admin @username</label>
              <input
                type="text"
                value={telegramAdminIdInput}
                onChange={(e) => setTelegramAdminIdInput(e.target.value)}
                placeholder="@yourusername"
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-[11px] text-slate-500">Your personal Telegram handle — NEED HELP opens a direct chat with you. Must be a @username (a bare numeric Telegram ID has no chat link). Leave empty to fall back to the bot.</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Telegram Bot Token</label>
              <input
                type="password"
                value={telegramBotTokenInput}
                onChange={(e) => setTelegramBotTokenInput(e.target.value)}
                placeholder="123456789:AA..."
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {botHandle
                  ? <>Connected bot: <span className="text-emerald-400 font-bold">{botHandle}</span> — used for QR delivery, the /start welcome message, and as the NEED HELP fallback.</>
                  : 'No bot connected yet — paste a token from @BotFather → My Bots → API Token. Re-registers the welcome webhook only when the token changes.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Setup Guide URL</label>
              <input
                type="text"
                value={setupChannelUrlSetting}
                onChange={(e) => setSetupChannelUrlSetting(e.target.value)}
                placeholder="https://t.me/yourchannel"
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-[11px] text-slate-500">Optional. Used only if it points at Telegram (t.me); otherwise the link falls back to t.me.</p>
            </div>

            {/* ---- Ticket Bot: dedicated delivery channel for stock requests ---- */}
            <div className="pt-4 mt-2 border-t border-white/10 space-y-3">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-violet-400" />
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-violet-300">Ticket Bot — Stock Requests</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                A <span className="text-slate-300 font-bold">separate bot</span> that only delivers users' stock requests to you —
                keep it distinct from the welcome/QR bot above. Users never see which bot is used. Create it with
                @BotFather → New Bot, then paste its token here.
              </p>

              {ticketBotMsg && (
                <div className={`p-3 rounded-xl border text-xs font-bold ${ticketBotMsg.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-300'}`}>
                  {ticketBotMsg.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Ticket Bot Token</label>
                <input
                  type="password"
                  value={ticketBotTokenInput}
                  onChange={(e) => setTicketBotTokenInput(e.target.value)}
                  placeholder="987654321:AA..."
                  className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Admin Chat ID</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={ticketBotChatInput}
                    onChange={(e) => setTicketBotChatInput(e.target.value)}
                    placeholder="e.g. 612345678"
                    className="flex-1 min-w-0 bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleDetectTicketChat}
                    disabled={detectingChat || !ticketBotTokenInput.trim()}
                    className="shrink-0 px-4 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {detectingChat ? 'Detecting…' : 'Detect my chat'}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Send the ticket bot one message in Telegram first (any text, e.g. <span className="font-mono">/start</span>), then press Detect —
                  Telegram only reveals a chat id after the bot has heard from you.
                </p>
              </div>

              <div className={`p-3 rounded-xl border text-[11px] font-bold ${ticketBotCfg.botToken && ticketBotCfg.adminChatId ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : ticketBotCfg.botToken ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' : 'bg-white/5 border-white/10 text-slate-400'}`}>
                {!ticketBotCfg.botToken
                  ? 'Not configured — stock requests are still saved in the Tickets tab, just not pushed to Telegram.'
                  : !ticketBotCfg.adminChatId
                    ? 'Token saved — detect your chat to start live delivery.'
                    : `Ready — stock requests are delivered${ticketBotCfg.botUsername ? ` to ${ticketBotCfg.botUsername}` : ''} in your detected chat.`}
              </div>
            </div>

            {/* Live preview of exactly what NEED HELP will open */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-400">NEED HELP will open</div>
              <a
                href={previewHref}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-mono text-sm font-bold text-white hover:text-emerald-400 break-all"
              >
                {previewLabel} ↗
              </a>
            </div>
          </div>

          <button
            onClick={handleSaveHelp}
            disabled={savingHelp}
            className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm transition-colors disabled:opacity-50"
          >
            {savingHelp ? 'Saving...' : 'Save Help Settings'}
          </button>
        </div>
        );
      })()}

      {/* TAB CONTENT: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-6 max-w-2xl">
          <h3 className="text-base font-bold text-white">Store Configuration & Payment Settings</h3>

          {settingsSavedMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold">
              All settings saved successfully!
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">UPI Payment API Key (Zero-Fee QR)</label>
              <input
                type="password"
                value={famApiKeyInput}
                onChange={(e) => setFamApiKeyInput(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3"
              />
              <p className="mt-1 text-[11px] text-slate-500">Key source: famgateway.in → Dashboard → API Keys. This key never appears anywhere in the customer-facing store.</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Telegram Bot Token (QR Delivery + Welcome Message)</label>
              <input
                type="password"
                value={telegramBotTokenInput}
                onChange={(e) => setTelegramBotTokenInput(e.target.value)}
                placeholder="123456789:AA..."
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3"
              />
              <p className="mt-1 text-[11px] text-slate-500">The Download QR button sends the UPI QR image into the customer's Telegram chat through THIS bot, and the same bot sends the welcome message below when a user starts it. Paste the token from @BotFather → My Bots → API Token. Customers must press Start on the bot once first. Leave empty to use the server fallback token.</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Welcome Message (sent on /start)</label>
              <textarea
                value={telegramWelcomeInput}
                onChange={(e) => setTelegramWelcomeInput(e.target.value)}
                rows={4}
                placeholder={'👋 Welcome to Game Panel, {name}!\n\nGrab license keys, top up your balance and track orders — all in one place.\n\nTap the button below to open the panel 🚀'}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 resize-none focus:outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Sent automatically when a user presses Start on the bot. Use {'{name}'} for the user's first name and {'{username}'} for their @username. An "Open Game Panel" button is added below the message. Leave empty to use the default message. Click <span className="text-slate-300 font-bold">Save All Settings</span> to apply.
              </p>
              {telegramConnectMsg && (
                <div className={`mt-2 p-3 rounded-xl border text-xs font-bold ${telegramConnectMsg.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-300'}`}>
                  {telegramConnectMsg.text}
                </div>
              )}
              {settings.telegramBotUsername && !telegramConnectMsg && (
                <p className="mt-2 text-[11px] text-slate-500">Connected bot: <span className="text-emerald-400 font-bold">{settings.telegramBotUsername}</span></p>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Setup Guide Channel URL</label><input type="url" value={setupChannelUrlSetting} onChange={e=>setSetupChannelUrlSetting(e.target.value)} placeholder="https://t.me/your_setup_channel" className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /><p className="text-[11px] text-slate-500 mt-1">Shown as Setup Guide on purchase and trial success pages.</p></div>
          </div>

          <button
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20"
          >
            {savingSettings ? 'Saving Settings...' : 'Save All Settings'}
          </button>
        </div>
      )}

      {/* MODAL: Product Add/Edit */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">
              {productEditId ? 'Edit Product' : 'Add New Product'}
            </h3>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Product Name</label>
              <input
                type="text"
                value={productNameInput}
                onChange={(e) => setProductNameInput(e.target.value)}
                placeholder="e.g. Game Panel Premium"
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Category</label>
              <input
                type="text"
                value={productCategoryInput}
                onChange={(e) => setProductCategoryInput(e.target.value)}
                placeholder="e.g. Gaming ESP / Software"
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Description</label>
              <textarea
                value={productDescInput}
                onChange={(e) => setProductDescInput(e.target.value)}
                rows={2}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="enableCheck"
                checked={productEnabledInput}
                onChange={(e) => setProductEnabledInput(e.target.checked)}
                className="rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-0"
              />
              <label htmlFor="enableCheck" className="text-xs text-white">Enabled in Store</label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setProductModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProduct}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Duration Add/Edit */}
      {durationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">
              {durationEditId ? 'Edit Duration' : 'Add Access Duration'}
            </h3>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Product</label>
              <select
                value={durationProductId}
                onChange={(e) => setDurationProductId(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Duration Title</label>
              <input
                type="text"
                value={durationNameInput}
                onChange={(e) => setDurationNameInput(e.target.value)}
                placeholder="e.g. 7 Days Access"
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Time Unit</label>
              <select
                value={durationUnitInput}
                onChange={(e) => setDurationUnitInput(e.target.value as any)}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              >
                <option value="hours">Hours</option>
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setDurationModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDuration}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Price Add/Edit */}
      {priceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Set Pricing</h3>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Product</label>
              <select
                value={priceProductId}
                onChange={(e) => {
                  setPriceProductId(e.target.value);
                  setPriceDurationId('');
                }}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Duration</label>
              <select
                value={priceDurationId}
                onChange={(e) => setPriceDurationId(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              >
                <option value="">-- Choose Duration --</option>
                {durations.filter(d => d.productId === priceProductId).map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.unit})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Price (₹)</label>
              <input
                type="number"
                value={priceValueInput}
                onChange={(e) => setPriceValueInput(parseFloat(e.target.value) || 0)}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setPriceModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePrice}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors"
              >
                Save Price
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Balance Package Add/Edit */}
      {pkgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{pkgEditId ? 'Edit Balance Package' : 'Add Balance Package'}</h3>
              <Wallet className="w-5 h-5 text-blue-400" />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Package Price (₹)</label>
              <input
                type="number"
                min="0"
                value={pkgInrInput}
                onChange={(e) => setPkgInrInput(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Balance Credited (₹)</label>
              <input
                type="number"
                min="0"
                value={pkgBalanceInput}
                onChange={(e) => setPkgBalanceInput(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-blue-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">This amount is added to the user's wallet after a successful payment.</p>
            </div>

            <label className="flex items-center gap-2 text-xs text-white">
              <input type="checkbox" checked={pkgEnabledInput} onChange={(e) => setPkgEnabledInput(e.target.checked)} /> Visible in store
            </label>

            {pkgError && <p className="text-[11px] font-bold text-rose-400">{pkgError}</p>}

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setPkgModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePackage}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 text-white text-xs font-bold hover:opacity-90 transition-all"
              >
                Save Package
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: User Wallet Balance — set a value or add to the current one */}
      {balanceEditUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">{balanceEditUser.username}</h3>
                <p className="text-[11px] text-slate-500">Set the wallet balance or add to it.</p>
              </div>
              <Wallet className="w-5 h-5 text-blue-400" />
            </div>

            <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 p-3 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-blue-300/70">Current Balance</p>
              <p className="text-2xl font-black text-white mt-1">₹{balanceEditUser.balance ?? 0}</p>
            </div>

            {/* Set vs Add */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/5 border border-white/10">
              {(['set', 'add'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setBalanceEditMode(m); setBalanceEditError(''); setBalanceEditInput(''); }}
                  className={`py-2 rounded-lg text-xs font-black transition-all ${
                    balanceEditMode === m
                      ? 'bg-gradient-to-r from-blue-500 to-violet-500 text-white shadow-lg shadow-blue-500/25'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'set' ? 'Set Balance' : 'Add Balance'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                {balanceEditMode === 'set' ? 'New Balance (₹)' : 'Amount to Add (₹)'}
              </label>
              <input
                type="number"
                min="0"
                value={balanceEditInput}
                onChange={(e) => setBalanceEditInput(e.target.value)}
                placeholder={balanceEditMode === 'set' ? 'e.g. 500' : 'e.g. 100'}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-sm rounded-xl p-3 focus:outline-none focus:border-blue-500"
              />
              {balanceEditMode === 'add' && Number(balanceEditInput) > 0 && (
                <p className="text-[11px] font-bold text-emerald-400 mt-1.5">
                  New balance → ₹{(Math.round(Number(balanceEditUser.balance) || 0) + Math.round(Number(balanceEditInput) || 0)).toLocaleString('en-IN')}
                </p>
              )}
            </div>

            {balanceEditError && <p className="text-[11px] font-bold text-rose-400">{balanceEditError}</p>}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => { setBalanceEditUser(null); setBalanceEditError(''); setBalanceEditMode('set'); }}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveUserBalance}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 text-white text-xs font-bold hover:opacity-90 transition-all"
              >
                {balanceEditMode === 'set' ? 'Save Balance' : 'Add to Wallet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Pre-Booking Add/Edit */}
      {preBookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-slate-900 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between"><h3 className="text-base font-bold text-white">{preBookingEditId?'Edit Pre-Booking':'Create Pre-Booking'}</h3><CalendarDays className="w-5 h-5 text-amber-400"/></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Product</label><select value={preBookingProductId} onChange={e=>{setPreBookingProductId(e.target.value);setPreBookingDurationId('')}} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3">{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Duration</label><select value={preBookingDurationId} onChange={e=>setPreBookingDurationId(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"><option value="">Choose duration</option>{durations.filter(d=>d.productId===preBookingProductId).map(d=><option key={d.id} value={d.id}>{d.name} ({d.unit})</option>)}</select></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-slate-400 mb-1">Title</label><input value={preBookingTitle} onChange={e=>setPreBookingTitle(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div><div><label className="block text-xs font-bold text-slate-400 mb-1">Badge</label><input value={preBookingBadge} onChange={e=>setPreBookingBadge(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div></div>
            <div><label className="block text-xs font-bold text-slate-400 mb-1">Description</label><textarea value={preBookingDescription} onChange={e=>setPreBookingDescription(e.target.value)} rows={2} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div>
            <div><label className="block text-xs font-bold text-slate-400 mb-1">Pre-Booking Price (0 = Use Normal Price)</label><input type="number" min="0" value={preBookingPrice} onChange={e=>setPreBookingPrice(parseFloat(e.target.value)||0)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-slate-400 mb-1">Start Date</label><input type="datetime-local" value={preBookingStart} onChange={e=>setPreBookingStart(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div><div><label className="block text-xs font-bold text-slate-400 mb-1">Close Date</label><input type="datetime-local" value={preBookingEnd} onChange={e=>setPreBookingEnd(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-slate-400 mb-1">Release Date</label><input type="datetime-local" value={preBookingRelease} onChange={e=>setPreBookingRelease(e.target.value)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div><div><label className="block text-xs font-bold text-slate-400 mb-1">Slots (0 = Unlimited)</label><input type="number" min="0" value={preBookingSlots} onChange={e=>setPreBookingSlots(parseInt(e.target.value)||0)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div></div>
            <div><label className="block text-xs font-bold text-slate-400 mb-1">Pre-Booking Rules</label><textarea value={preBookingRules} onChange={e=>setPreBookingRules(e.target.value)} rows={4} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"/></div>
            <label className="flex items-center gap-2 text-xs text-white"><input type="checkbox" checked={preBookingEnabled} onChange={e=>setPreBookingEnabled(e.target.checked)}/> Enabled in Store</label>
            <div className="flex gap-2"><button onClick={()=>setPreBookingModalOpen(false)} className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold">Cancel</button><button onClick={handleSavePreBooking} className="flex-1 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold">Save Pre-Booking</button></div>
          </div>
        </div>
      )}

      {/* MODAL: Coupon Add */}
      {couponModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xl">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">{couponEditId ? 'Edit Coupon Code' : 'Create Coupon Code'}</h3>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Coupon Code</label>
              <input
                type="text"
                placeholder="SAVE20"
                value={couponCodeInput}
                onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs uppercase rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Type</label>
              <select
                value={couponTypeInput}
                onChange={(e) => setCouponTypeInput(e.target.value as any)}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Value</label>
              <input
                type="number"
                value={couponValueInput}
                onChange={(e) => setCouponValueInput(parseFloat(e.target.value) || 0)}
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">Works On — Product</label>
                <select
                  value={couponProductIdInput}
                  onChange={(e) => { setCouponProductIdInput(e.target.value); setCouponDurationIdInput(''); setCouponPriceIdInput(''); }}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">All products (everywhere)</option>
                  {products.filter(p => p.enabled !== false).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">Duration</label>
                <select
                  value={couponDurationIdInput}
                  onChange={(e) => { setCouponDurationIdInput(e.target.value); setCouponPriceIdInput(''); }}
                  disabled={!couponProductIdInput}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <option value="">{couponProductIdInput ? 'All durations of this product' : 'Choose a product first'}</option>
                  {durations.filter(d => d.productId === couponProductIdInput).map(d => <option key={d.id} value={d.id}>{d.name} ({d.unit})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">Price</label>
                <select
                  value={couponPriceIdInput}
                  onChange={(e) => setCouponPriceIdInput(e.target.value)}
                  disabled={!couponDurationIdInput}
                  className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <option value="">{couponDurationIdInput ? 'Any price for this duration' : 'Choose a duration first'}</option>
                  {prices.filter(p => p.productId === couponProductIdInput && p.durationId === couponDurationIdInput).map(p => <option key={p.id} value={p.id}>₹{p.price}</option>)}
                </select>
              </div>
              <p className="text-[10px] leading-4 text-emerald-200/70">Leave all three on the top option to make this code work everywhere. Pick a product (and optionally duration/price) so the code only discounts that selection. The same code can exist again for another product/duration/price — the matching one applies.</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Minimum Order Value (₹)</label>
              <input
                type="number"
                value={couponMinOrderInput}
                onChange={(e) => setCouponMinOrderInput(parseFloat(e.target.value) || 0)}
                placeholder="0 = no min"
                className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={couponExpiryInput}
                onChange={(e) => setCouponExpiryInput(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Usage Limit (0 = Unlimited)</label><input type="number" min="0" value={couponUsageLimitInput} onChange={e=>setCouponUsageLimitInput(parseInt(e.target.value)||0)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Scope</label><select value={couponPrebookingOnlyInput ? 'pre' : 'all'} onChange={e=>setCouponPrebookingOnlyInput(e.target.value==='pre')} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3"><option value="all">All orders</option><option value="pre">Pre-booking only</option></select></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Per User Limit (0 = Unlimited)</label><input type="number" min="0" value={couponPerUserLimitInput} onChange={e=>setCouponPerUserLimitInput(parseInt(e.target.value)||0)} className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl p-3" /></div>
              <label className="flex items-center gap-2 text-xs text-white pt-6"><input type="checkbox" checked={couponActiveInput} onChange={e=>setCouponActiveInput(e.target.checked)}/> Active Coupon</label>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCouponModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 text-slate-300 text-xs font-bold hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCoupon}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && isAdminLoggedIn && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9998] flex" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <div
            className="absolute inset-0 bg-black/60 animate-fadeIn"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex h-full w-[300px] max-w-[86vw] flex-col overflow-hidden bg-[#0b101c] border-r border-white/[0.08] shadow-[8px_0_40px_rgba(0,0,0,0.55)] animate-slideInLeft">
            {sidebarBody(false, () => setMobileNavOpen(false))}
          </aside>
        </div>, document.body)}
    </div>
  );
};
