import type { RoleName } from "@repo/types";

export const SITE = { name: "Shopline", tagline: "Everything you love, delivered." } as const;

export const ROUTES = {
  home: "/",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  account: "/account",
  checkout: "/checkout",
  cart: "/cart",
  wishlist: "/wishlist",
  orders: "/orders",
  addresses: "/account/addresses",
  adminLogin: "/admin/login",
  adminRegister: "/admin/register",
  admin: "/admin",
  adminProducts: "/admin/products",
  adminCategories: "/admin/categories",
  adminOrders: "/admin/orders",
  adminUsers: "/admin/users",
  adminReviews: "/admin/reviews",
  adminCoupons: "/admin/coupons",
  products: "/products",
} as const;

/** Where each role lands after signing in. */
export const DASHBOARD_BY_ROLE: Record<RoleName, string> = {
  admin: ROUTES.admin,
  user: ROUTES.account,
};

/** Paths that need a signed-in user, and the role required (undefined = any signed-in user). */
export const PROTECTED_PREFIXES: { prefix: string; role?: RoleName }[] = [
  { prefix: "/admin", role: "admin" },
  { prefix: "/account" },
  { prefix: "/checkout" },
  { prefix: "/cart" },
  { prefix: "/wishlist" },
  { prefix: "/orders" },
];

/** Only for signed-out visitors. */
export const GUEST_ONLY: string[] = [ROUTES.login, ROUTES.register, ROUTES.forgotPassword, ROUTES.adminLogin, ROUTES.adminRegister];

export const OTP_LENGTH = 6; // keep in step with OTP_LENGTH on the API (OTP_LENGTH setting)

/** Prices are stored as integer minor units (paise/cents). */
export const CURRENCY = { code: "INR", locale: "en-IN", fractionDigits: 2 } as const;
export const PRODUCTS_PAGE_SIZE = 12;
