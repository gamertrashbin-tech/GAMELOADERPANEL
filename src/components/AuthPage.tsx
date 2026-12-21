import React, { useEffect, useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  Wallet,
  ChevronDown,
  CreditCard,
} from 'lucide-react';
import { AppUser, AuthResult, PendingRegistration, logInUser, logOutUser, prepareRegistration, resetPassword } from '../lib/auth';
import { BalancePackage } from '../types';
import { ScanPayModal, formatBalanceAmount } from './ScanPayModal';

type AuthMode = 'signin' | 'signup' | 'forgot';

interface AuthPageProps {
  websiteLogoUrl?: string;
  websiteName: string;
  adminUsername: string;
  adminPassword: string;
  balancePackages: BalancePackage[];
  currentUser: AppUser | null;
  onUserLogin: (user: AppUser) => void;
  onUserLogout: () => void;
  onAdminLoginSuccess: () => void;
  onBackToStore: () => void;
}

const formatTs = (ts: number) => (ts ? new Date(ts).toLocaleString() : '—');

export function AuthPage({
  websiteLogoUrl,
  websiteName,
  adminUsername,
  adminPassword,
  balancePackages,
  currentUser,
  onUserLogin,
  onUserLogout,
  onAdminLoginSuccess,
  onBackToStore,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  // Forgot password only: confirmation of the new password.
  const [confirmInput, setConfirmInput] = useState('');
  const [packageId, setPackageId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Falls back to the lock icon if the admin's logo URL is broken/unreachable.
  const [failedLogo, setFailedLogo] = useState('');

  // Admin-controlled logo for the login header (empty = show lock icon).
  const logoSrc = (websiteLogoUrl || '').trim();

  // Scan & Pay opened straight after registration. The account does NOT exist
  // yet — it is created by the server only once the payment is verified.
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [pendingPackage, setPendingPackage] = useState<BalancePackage | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    setPasswordInput('');
    setConfirmInput('');
    setShowPassword(false);
  };

  // Notices (registration cancelled, welcome back…) clear themselves after
  // 10 seconds so a message never stays stuck on the screen. Errors stay
  // until the user acts on them.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 10000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const enabledPackages = balancePackages.filter((pkg) => pkg.enabled !== false && Number(pkg.inr) > 0);

  const handleUserSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      // Admin credentials typed into Sign In open the admin panel directly —
      // no separate Admin tab on this page.
      if (mode === 'signin' &&
          usernameInput.trim() === adminUsername &&
          passwordInput === adminPassword) {
        await new Promise((r) => setTimeout(r, 300));
        setLoading(false);
        onAdminLoginSuccess();
        return;
      }

      // Sign up: validate + reserve the username, but create NOTHING yet.
      // The account is written to the database by /api/verify-balance-order
      // only after the gateway confirms the payment.
      if (mode === 'signup') {
        const chosen = enabledPackages.find((pkg) => pkg.id === packageId) || null;
        if (!chosen) {
          setError('Select a balance package to continue — your account is created only after the payment is verified.');
          return;
        }
        const prepared = await prepareRegistration(usernameInput, passwordInput);
        if ('error' in prepared) {
          setError(prepared.error);
          return;
        }
        setPendingRegistration(prepared.value);
        setPendingPackage(chosen);
        setLoading(false);
        return;
      }

      // Forgot password — only a username that already exists may be reset.
      if (mode === 'forgot') {
        if (passwordInput !== confirmInput) {
          setError('Passwords do not match. Please retype the new password.');
          return;
        }
        const reset = await resetPassword(usernameInput, passwordInput);
        if ('error' in reset) {
          setError(reset.error);
          return;
        }
        setMode('signin');
        setUsernameInput(reset.user.username);
        setPasswordInput('');
        setConfirmInput('');
        setNotice(`Password updated for ${reset.user.username}. You can sign in now.`);
        return;
      }

      const result: AuthResult = await logInUser(usernameInput, passwordInput);
      if ('error' in result) {
        setError(result.error);
        return;
      }

      onUserLogin(result.user);
      setNotice(`Welcome back, ${result.user.username}!`);
      setPasswordInput('');
    } catch {
      setError('Something went wrong. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  // The server created the account together with the credited balance, so we
  // can sign straight in with the same credentials.
  const handlePaymentSuccess = async (result: { balance: number; creditBalance: number }) => {
    if (!pendingRegistration) return;
    const { username, password } = pendingRegistration;
    setPendingRegistration(null);
    setPendingPackage(null);
    try {
      const signedIn = await logInUser(username, password);
      if ('error' in signedIn) throw new Error(signedIn.error);
      onUserLogin(signedIn.user);
    } catch {
      setMode('signin');
      setUsernameInput(username);
      setPasswordInput('');
      setNotice('Payment received and your account is created. Sign in with your username and password.');
    }
  };

  const handleSignOut = () => {
    logOutUser();
    onUserLogout();
    setNotice('');
    setError('');
    setMode('signin');
    setConfirmInput('');
  };

  const showAccountPanel = currentUser !== null;
  const isRegister = mode === 'signup';
  const isForgot = mode === 'forgot';

  const inputClass =
    'w-full pl-12 pr-4 py-4 rounded-2xl bg-white/5 border border-white/10 text-[15px] text-white placeholder:text-slate-500 font-medium outline-none transition-all focus:border-emerald-500/70 focus:bg-white/[0.07] focus:shadow-[0_0_0_4px_rgba(79,107,255,0.16)]';

  // The package <select> shares every input style but owns its text colour
  // (gray until a package is picked) and its wider right padding for the
  // chevron — Tailwind resolves duplicate utilities by stylesheet order,
  // never by the order they appear in the class attribute.
  const selectClass = `${inputClass
    .replace('text-white', '')
    .replace('pr-4', '')} ${packageId ? 'text-white' : 'text-slate-500'}`;

  return (
    <div className="relative flex flex-1 items-center justify-center px-4 py-10 overflow-hidden">
      {/* Ambient background orbs */}
      <div className="pointer-events-none absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-emerald-500/15 blur-[110px] animate-floatOrb" />
      <div className="pointer-events-none absolute -bottom-40 -right-28 w-[460px] h-[460px] rounded-full bg-amber-500/12 blur-[120px] animate-floatOrb" style={{ animationDelay: '2.5s' }} />
      <div className="pointer-events-none absolute top-1/3 left-1/2 w-[300px] h-[300px] rounded-full bg-blue-600/10 blur-[100px]" />

      <div className="relative z-10 w-full max-w-md animate-slideUp">
        {/* Card */}
        <div className="rounded-[28px] border border-white/10 bg-[#121722]/95 shadow-2xl shadow-black/70 p-6 sm:p-8 glass-deep">
          {/* Header badge — shows the admin's website logo when one is set
              (Admin → Website Editor → Design & Branding), otherwise a plain
              lock icon. No glow effect. */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="mb-4">
              <div className="w-24 h-24 rounded-full bg-white/[0.04] border border-white/10 overflow-hidden flex items-center justify-center">
                {logoSrc && failedLogo !== logoSrc ? (
                  <img
                    key={logoSrc}
                    src={logoSrc}
                    alt={websiteName}
                    onError={() => setFailedLogo(logoSrc)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Lock className="w-11 h-11 text-slate-400" strokeWidth={2.2} />
                )}
              </div>
            </div>
            <h1 className="text-3xl sm:text-[34px] font-black text-white tracking-tight leading-tight">
              {isForgot ? 'Forgot Password' : isRegister ? 'Create Account' : showAccountPanel ? 'Your Account' : 'Welcome Back'}
            </h1>
            <p className="text-sm text-slate-400 mt-2">
              {showAccountPanel
                ? 'Manage your wallet and session'
                : isForgot
                  ? 'Reset the password of your registered account'
                  : isRegister
                    ? 'Register your reseller account'
                    : 'Login to continue to your account'}
            </p>
          </div>

          {/* Banners */}
          {error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-semibold animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-semibold animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-px" />
              <span>{notice}</span>
            </div>
          )}

          {/* ---------------------- Account panel ---------------------- */}
          {showAccountPanel && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/5 border border-white/10">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-amber-500 text-white font-black text-lg flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/25">
                  {currentUser.username.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{currentUser.username}</p>
                  <p className="text-[11px] text-slate-400">Reseller account</p>
                </div>
                <span className={`ml-auto px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider shrink-0 ${
                  currentUser.status === 'blocked'
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/25'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                }`}>
                  {currentUser.status}
                </span>
              </div>

              {/* Wallet */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-500/15 to-amber-500/10 border border-emerald-500/25 p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Wallet Balance</p>
                  <p className="text-2xl font-black text-white leading-tight">{formatBalanceAmount(currentUser.balance)}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-lg font-black text-white">{currentUser.loginCount}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">Logins</p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-[11px] font-bold text-white leading-tight mt-1">{formatTs(currentUser.createdAt).split(',')[0]}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">Joined</p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                  <p className="text-[11px] font-bold text-white leading-tight mt-1">{currentUser.lastLoginAt ? formatTs(currentUser.lastLoginAt).split(', ')[1] || '—' : '—'}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">Last Login</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-3.5 rounded-2xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 text-sm font-bold transition-all flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-400 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
              </button>
            </div>
          )}

          {/* ---------------------- User forms ---------------------- */}
          {!showAccountPanel && (
            <form onSubmit={handleUserSubmit} className="space-y-3.5 animate-fadeIn">
              {/* Username */}
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder={isForgot ? 'Registered username' : 'Username'}
                  autoComplete="username"
                  className={inputClass}
                  required
                />
              </div>

              {/* Password */}
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={isForgot ? 'New password (min 6 characters)' : isRegister ? 'Password (min 6 characters)' : 'Password'}
                  autoComplete={isForgot || isRegister ? 'new-password' : 'current-password'}
                  className={`${inputClass} pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {/* Confirm new password (forgot password only) */}
              {isForgot && (
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    className={`${inputClass} pr-12`}
                    required
                  />
                </div>
              )}

              {/* Balance package (register only) — INR only.
                  The icons must be centered on the SELECT itself, so the
                  helper text lives outside the positioning wrapper. */}
              {isRegister && (
                <div>
                  <div className="relative">
                    <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
                    <select
                      value={packageId}
                      onChange={(e) => setPackageId(e.target.value)}
                      className={`${selectClass} appearance-none pr-11`}
                      required
                    >
                      <option value="">Select balance package</option>
                      {enabledPackages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          ₹{Math.round(pkg.inr).toLocaleString('en-IN')} → Get {formatBalanceAmount(pkg.balance)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                    Your account is created only after the payment is verified. Closing the payment screen cancels the signup.
                  </p>
                </div>
              )}

              {/* Remember me / forgot password (sign in only) */}
              {mode === 'signin' && (
                <div className="flex items-center justify-between pt-0.5">
                  <label className="flex items-center gap-2.5 text-sm text-slate-300 font-medium cursor-pointer select-none">
                    <input type="checkbox" className="w-4.5 h-4.5 rounded border-white/20 bg-white/5" />
                    Remember Me
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-sm font-bold text-emerald-400 hover:text-amber-400 transition-colors"
                  >
                    Forgot Password
                  </button>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-white font-black text-[15px] shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/45 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-1"
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Please wait…</>
                ) : isForgot ? (
                  <>Reset Password</>
                ) : isRegister ? (
                  <>Pay &amp; Register</>
                ) : (
                  <>Login</>
                )}
              </button>

              <p className="text-center text-sm text-slate-400 pt-1">
                {isForgot ? 'Remember your password? ' : isRegister ? 'Already have an account? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => switchMode(isRegister || isForgot ? 'signin' : 'signup')}
                  className="text-emerald-400 font-bold hover:text-amber-400 transition-colors"
                >
                  {isRegister || isForgot ? 'Login Here' : 'Register Here'}
                </button>
              </p>
            </form>
          )}
        </div>

        <p className="text-center text-[10px] text-slate-600 mt-5 font-medium">
          Secure sign-in · Your data stays private
        </p>
      </div>

      {/* Scan & Pay for the selected balance package — no account exists yet */}
      {pendingRegistration && pendingPackage && (
        <ScanPayModal
          open={true}
          userKey={pendingRegistration.userKey}
          username={pendingRegistration.username}
          pkg={pendingPackage}
          register={pendingRegistration}
          websiteLogoUrl={websiteLogoUrl}
          onClose={() => {
            const typed = pendingRegistration.username;
            setPendingRegistration(null);
            setPendingPackage(null);
            setMode('signin');
            setUsernameInput(typed);
            setPasswordInput('');
            setNotice('Registration cancelled — no account was created. If you already completed a payment, please contact support.');
          }}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
}
