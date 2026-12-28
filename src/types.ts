export interface ApkDownloadLink {
  id: string;
  name: string;
  url: string;
  version?: string;
  createdAt?: number;
  storagePath?: string;
  fileName?: string;
  fileSize?: number;
}

export interface Product {
  id: string;
  name: string;
  enabled: boolean;
  icon?: string;
  description?: string;
  category?: string;
  createdAt?: number;
  apkLinks?: ApkDownloadLink[];
}

export interface Duration {
  id: string;
  productId: string;
  name: string;
  unit: 'hours' | 'days' | 'weeks' | 'months' | 'years';
  createdAt?: number;
}

export interface Price {
  id: string;
  productId: string;
  durationId: string;
  price: number;
  createdAt?: number;
}

export interface LicenseKey {
  id: string;
  productId: string;
  durationId: string;
  key: string;
  used: boolean;
  usedAt?: number;
  /** userKey of the account the key was issued to (Menu → Key Tools
      ownership check alongside the account's orders). */
  usedBy?: string;
  orderId?: string;
  createdAt?: number;
}

export interface TrialKey {
  id: string;
  productId: string;
  durationName?: string;
  trialCode: string;
  actualKey: string;
  key?: string; // Fallback for backwards compatibility
  used: boolean;
  usedByEmail?: string;
  usedAt?: number;
  usageCount?: number;
  lastUsedByEmail?: string;
  lastUsedAt?: number;
  createdAt?: number;
}

export interface PreBooking {
  id: string;
  productId: string;
  durationId: string;
  enabled: boolean;
  title?: string;
  description?: string;
  badgeText?: string;
  releaseDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  slots?: number;
  bookedCount?: number;
  rules?: string;
  priceOverride?: number | null;
  createdAt?: number;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderValue?: number;
  expiryDate?: string | null;
  usageLimit?: number;
  usageCount?: number;
  perUserLimit?: number;
  prebookingOnly?: boolean;
  active?: boolean;
  /** Optional scope — empty/null means the coupon works everywhere. */
  productId?: string | null;
  durationId?: string | null;
  priceId?: string | null;
  createdAt?: number;
}

/** Reseller balance package — the ₹ price the admin sets and the balance the
 *  user receives after the UPI payment is verified (INR only, no USD). */
export interface BalancePackage {
  id: string;
  /** Price in ₹ the user pays. */
  inr: number;
  /** Balance credited to the user's wallet. */
  balance: number;
  enabled?: boolean;
  createdAt?: number;
}

/** A balance top-up purchase (Scan & Pay) made by a registered user. */
export interface BalanceOrder {
  id: string;
  userKey: string;
  username: string;
  packageId: string;
  inr: number;
  balance: number;
  famOrderId?: string;
  paymentId?: string | null;
  status: 'created' | 'crediting' | 'credited' | 'failed' | 'needs_review';
  createdAt: number;
  creditedAt?: number;
  reviewReason?: string;
}

export interface Order {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  durationId: string;
  durationName: string;
  originalPrice: number;
  discountAmount: number;
  finalAmount: number;
  couponCode?: string | null;
  licenseKey: string;
  /** Retained for existing orders; manual checkout now issues one stock key at a time. */
  licenseKeys?: string[];
  deliverySource?: 'manual-stock';
  paymentId: string;
  status: 'paid' | 'failed' | 'pending';
  orderType?: 'purchase' | 'prebooking';
  bookingId?: string | null;
  bookingStatus?: 'confirmed' | 'released' | 'cancelled' | 'pending';
  releaseDate?: string | null;
  customerEmail?: string;
  emailDeliveryStatus?: 'pending' | 'sent' | 'failed';
  emailSentAt?: number;
  /** 'balance' = key generated from the user's wallet balance (stock key). */
  source?: 'manual-stock' | 'balance';
  /** RTDB key of the wallet user who generated this key. */
  userKey?: string;
  /** Balance deducted from the wallet for this key. */
  debitAmount?: number;
  createdAt: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  paymentId: string;
  amount: number;
  gateway: string;
  status: 'success' | 'failed';
  createdAt: number;
}

export interface Settings {
  /** Zero-fee UPI gateway API key (provider kept out of the storefront UI). */
  famGatewayApiKey?: string;
  /** Telegram bot token that delivers the UPI QR image (set in Admin → Settings). */
  telegramBotToken?: string;
  /** Welcome message sent when a user starts the bot; supports {name} / {username}. */
  telegramWelcomeMessage?: string;
  /** @username of the connected welcome-message bot, written by /api/telegram-connect. */
  telegramBotUsername?: string;
  /** Admin's own Telegram @username — the user menu's NEED HELP → Telegram
      opens a direct chat with this handle (falls back to the bot). */
  telegramAdminId?: string;
  adminUsername: string;
  adminPassword: string;
  apkUrl: string;
  apkAppName?: string;
  apkVersion?: string;
  apkStoragePath?: string;
  apkFileName?: string;
  apkFileSize?: number;
  telegramUrl?: string;
  setupChannelUrl?: string;
  websiteLogoUrl?: string;
  websiteName?: string;
  /** Website color theme — 'blue' (default) or 'crimson'. See lib/themes.ts. */
  websiteTheme?: string;
  freeTrialEnabled?: boolean;
  /** Keeps the admin-created manual trial-code redemption option available. */
  redeemTrialCodeEnabled?: boolean;
  couponEnabled?: boolean;
  showUserPanelOnWebsite?: boolean;
  showAdminPanelOnWebsite?: boolean;
  /** Website Menu items — each public navbar entry has its own on/off switch. */
  webMenuStoreEnabled?: boolean;
  webMenuRulesEnabled?: boolean;
  webMenuTrackEnabled?: boolean;
  webMenuFaqEnabled?: boolean;
  webMenuSupportEnabled?: boolean;
  webMenuTelegramEnabled?: boolean;
  /** Request Stock (restock ticket) button on Generate Key + the Store.
      OFF hides the option everywhere for users; admin can still read tickets. */
  stockRequestEnabled?: boolean;
  /** Auth page (Sign In / Create Account). Disabled = guest checkout with an email field. */
  authPageEnabled?: boolean;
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
  heroEyebrow?: string;
  heroTitle?: string;
  /** Controls whether the hero eyebrow is shown on the public store. */
  heroEyebrowVisible?: boolean;
  /** Controls whether the hero heading is shown on the public store. */
  heroTitleVisible?: boolean;
  heroSubtitle?: string;
  maintenanceEnabled?: boolean;
  websiteMaintenanceEnabled?: boolean;
  maintenanceTitle?: string;
  maintenanceMessage?: string;
  maintenanceContactText?: string;
  maintenanceContactUrl?: string;
  footerBrandText?: string;
  footerYearText?: string;
  footerCopyrightText?: string;
  footerStoreText?: string;
  footerTrackText?: string;
  footerFaqText?: string;
  footerSupportText?: string;
  productLogos?: Record<string, string>;
}

export interface StockSummary {
  productId: string;
  productName: string;
  durationId: string;
  durationName: string;
  total: number;
  active: number;
  used: number;
}

/** A user's "please restock this plan" request (Generate page / store).
    Saved under tickets/{id}; the admin Tickets tab lists every one of them
    and the ticket bot is notified separately — the bot is never named
    anywhere the user can see. */
export interface StockTicket {
  /** TKT-xxxxxx — shown to the user as their reference. */
  id: string;
  productId: string;
  productName: string;
  durationId?: string;
  durationName?: string;
  /** RTDB key of the signed-in wallet user who sent the request. */
  userKey: string;
  username: string;
  /** Optional free-text note, capped client-side at 500 chars. */
  message?: string;
  status: 'open' | 'resolved';
  createdAt: number;
  resolvedAt?: number;
}
