import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Mail,
  MapPin,
  Menu,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NAV_ITEMS, under, type NavItem, type NavKey } from '../Nav';
import { useMarketplaceAuth } from '../../context/MarketplaceAuthContext';
import ImageSlot from './ImageSlot';
import { useShopCart } from '../../pages/figma/shop/ShopCartContext';
import { naira } from '../../pages/figma/shop/shopData';
import { img } from '../../pages/figma/images';
import whiteLogo from '../../assets/CoconotoWhitePalmLogo.png';

/**
 * The shop keeps its own "Marketplace" entry pointing at `/shop`. The shared
 * public nav no longer carries a marketplace item (CocoConnect is not launched),
 * so this is the one place that link still exists.
 */
const SHOP_LINKS: NavItem[] = [
  { label: 'Marketplace', to: '/shop', match: ['/shop'] },
  ...NAV_ITEMS,
];

/** The small grey circle behind every account-menu icon. */
function AccountMenuIcon({
  src,
  fallback: Icon,
  danger = false,
}: {
  src?: string;
  fallback: LucideIcon;
  danger?: boolean;
}) {
  return (
    <span
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
        danger ? 'bg-[#FDECEC]' : 'bg-[#F1F1F1]'
      }`}
    >
      {src ? (
        <img src={src} alt="" className="h-4 w-4 object-contain" aria-hidden="true" />
      ) : (
        <Icon className={`h-4 w-4 ${danger ? 'text-[#E53935]' : 'text-[#4F4F4F]'}`} aria-hidden="true" />
      )}
    </span>
  );
}

/** One row in the signed-in account dropdown. */
function AccountMenuItem({
  icon,
  label,
  onSelect,
  danger = false,
  highlighted = false,
}: {
  icon: React.ReactNode;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  highlighted?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`group relative flex w-full items-center gap-3 px-3 py-[9px] text-left transition-colors ${
        highlighted
          ? 'bg-[#F1F8E9]'
          : danger
            ? 'bg-white hover:bg-[#FDECEC]'
            : 'bg-white hover:bg-[#F7F7F7]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 h-full w-[3px] bg-[#17AD10] transition-opacity ${
          highlighted ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      />
      {icon}
      <span
        className={`flex-1 font-montserrat text-[14px] font-normal leading-[20px] ${
          danger ? 'text-[#E53935]' : highlighted ? 'text-[#238849]' : 'text-[#1C1C1C]'
        }`}
      >
        {label}
      </span>
      <ChevronRight
        className={`h-4 w-4 shrink-0 ${
          danger ? 'text-[#E53935]' : highlighted ? 'text-[#238849]' : 'text-[#8A8A8A]'
        }`}
        aria-hidden="true"
      />
    </button>
  );
}

/**
 * The **black** navbar used by the Coco-connect shop (`/shop`).
 *
 * Same links as `Nav` — it imports `NAV_ITEMS` from there rather than
 * keeping its own copy of the shared items — but on `#0B0B0B`. The right-hand cluster follows the
 * Figma auth states: signed in → mail, cart, SELL and the round avatar;
 * signed out → Log in and a green Sign Up pill.
 *
 * Kept as its own component instead of a `variant` prop on `Nav`: the dark
 * treatment changes the logo asset, every text colour, the dropdown panel and
 * the right-hand cluster, so a prop would just mean branching on ~20 strings.
 */
export default function ShopNav({ active }: { active?: NavKey }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, loading } = useMarketplaceAuth();
  // Avoid flashing the signed-out cluster while the cookie session is loading.
  const signedIn = Boolean(session) && !loading;
  const { lines, count, subtotal, setQuantity, remove } = useShopCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const servicesRef = useRef<HTMLDivElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const derived = SHOP_LINKS.find((item) => item.match.some((p) => under(pathname, p)))?.label;
  const activeKey = active ?? derived;

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (servicesRef.current && !servicesRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
      if (cartRef.current && !cartRef.current.contains(e.target as Node)) {
        setCartOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAccountOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setServicesOpen(false);
    setCartOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  /** Every account row goes through here so the panel closes before routing. */
  const goToAccountPage = (to: string, tab?: 'orders' | 'profile') => {
    setAccountOpen(false);
    if (tab) navigate(to, { state: { tab } });
    else navigate(to);
  };

  const linkBase =
    'flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 pb-[3px] font-montserrat text-[16px] leading-none transition-colors';
  const linkState = (isActive: boolean) =>
    isActive
      ? 'border-[#8CC63F] text-[#8CC63F]'
      : 'border-transparent text-white/85 hover:border-[#8CC63F] hover:text-white';

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0B0B0B]">
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-[100px]">
        {/* Logo — the *white* wordmark. The light nav's `nav-logo.png` is brown
            and disappears on black. */}
        <Link to="/shop" aria-label="Coconoto shop home" className="shrink-0">
          <img src={whiteLogo} alt="Coconoto" className="h-8 w-auto object-contain sm:h-9" />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-4 lg:flex xl:gap-[34px]">
          {SHOP_LINKS.map((item) =>
            item.dropdown ? (
              <div key={item.label} ref={servicesRef} className="relative">
                <button
                  type="button"
                  onClick={() => setServicesOpen((v) => !v)}
                  aria-expanded={servicesOpen}
                  className={`${linkBase} ${linkState(activeKey === item.label)}`}
                >
                  {item.label}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${servicesOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {servicesOpen && (
                  <div className="absolute left-1/2 top-[calc(100%+14px)] w-56 -translate-x-1/2 overflow-hidden rounded-xl border border-white/10 bg-[#161616] py-2 shadow-2xl">
                    {item.dropdown.map((sub) => (
                      <Link
                        key={sub.label}
                        to={sub.to}
                        onClick={() => setServicesOpen(false)}
                        className="block px-4 py-2.5 font-montserrat text-[15px] text-white/80 transition-colors hover:bg-white/5 hover:text-[#8CC63F]"
                      >
                        {sub.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={item.label}
                to={item.to}
                className={() => `${linkBase} ${linkState(activeKey === item.label)}`}
              >
                {item.label}
              </NavLink>
            ),
          )}
        </nav>

        {/* Right-hand cluster — the two states drawn in the Figma frames. */}
        {signedIn ? (
          <div className="flex shrink-0 items-center gap-3">
            {/* Envelope — the icon that was missing from our signed-in nav. */}
            <Link
              to="/buyer-dashboard"
              aria-label="Messages"
              className="grid h-9 w-9 place-items-center text-white transition-opacity hover:opacity-80"
            >
              <Mail className="h-5 w-5" aria-hidden="true" />
            </Link>

            <div ref={cartRef} className="relative">
            <button
              type="button"
              onClick={() => setCartOpen((v) => !v)}
              aria-expanded={cartOpen}
              aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
              className="relative grid h-9 w-9 place-items-center text-white transition-opacity hover:opacity-80"
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#1AC212] px-1 text-[10px] font-bold leading-none text-white">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>

            {cartOpen && (
              <div className="absolute right-0 top-[calc(100%+10px)] w-[330px] overflow-hidden rounded-xl border border-neutral-200 bg-white text-[#1C1C1C] shadow-2xl">
                <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
                  <p className="font-montserrat text-[15px] font-semibold">Your cart</p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    aria-label="Close cart"
                    className="text-neutral-400 hover:text-neutral-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {lines.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-neutral-500">
                    Your cart is empty.
                  </p>
                ) : (
                  <>
                    <ul className="max-h-[280px] divide-y divide-neutral-100 overflow-y-auto">
                      {lines.map(({ product, quantity }) => (
                        <li key={product.id} className="flex gap-3 px-4 py-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-neutral-100">
                            <ImageSlot
                              slot={product.imageSlot}
                              label={product.name}
                              className="h-full w-full"
                              hint="80 × 80"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-montserrat text-[13px] font-semibold">{product.name}</p>
                            <p className="mt-0.5 text-[12px] text-neutral-500">{naira(product.price)}</p>
                            <div className="mt-1 flex items-center gap-2">
                              <div className="flex items-center rounded border border-neutral-200">
                                <button
                                  type="button"
                                  aria-label={`Decrease ${product.name}`}
                                  onClick={() => setQuantity(product.id, quantity - 1)}
                                  className="h-6 w-6 text-[13px] leading-none text-neutral-600 hover:bg-neutral-50"
                                >
                                  −
                                </button>
                                <span className="w-6 text-center text-[12px]">{quantity}</span>
                                <button
                                  type="button"
                                  aria-label={`Increase ${product.name}`}
                                  onClick={() => setQuantity(product.id, quantity + 1)}
                                  className="h-6 w-6 text-[13px] leading-none text-neutral-600 hover:bg-neutral-50"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove ${product.name}`}
                                onClick={() => remove(product.id)}
                                className="text-neutral-400 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <div className="border-t border-neutral-100 px-4 py-3">
                      <div className="mb-3 flex items-center justify-between text-[13px]">
                        <span className="text-neutral-500">Subtotal</span>
                        <span className="font-semibold">{naira(subtotal)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          navigate('/shop/checkout');
                        }}
                        className="w-full rounded-[10px] bg-[#1AC212] py-2.5 font-montserrat text-[14px] font-semibold text-white transition-colors hover:bg-[#17ad10]"
                      >
                        Checkout
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          navigate('/shop/cart');
                        }}
                        className="mt-2 w-full rounded-[10px] border border-neutral-300 py-2.5 font-montserrat text-[14px] font-semibold text-[#1C1C1C] transition-colors hover:border-[#1AC212] hover:text-[#17AD10]"
                      >
                        View cart
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            </div>

            <Link
              to="/seller-dashboard"
              className="hidden rounded-[100px] bg-[#1AC212] px-[22px] py-[10px] font-montserrat text-[18px] font-semibold leading-none text-white transition-colors hover:bg-[#17ad10] sm:block"
            >
              SELL
            </Link>

            {/* Round account avatar. Clicking it opens the Figma account menu;
                it used to be a bare link straight to the dashboard. */}
            <div ref={accountRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                className="block h-8 w-8 overflow-hidden rounded-full ring-2 ring-white/25 transition-opacity hover:opacity-85"
              >
                {img('shop-nav-avatar') ? (
                  <img
                    src={img('shop-nav-avatar')}
                    alt="Account avatar"
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center rounded-full bg-[#D9D9D9] font-montserrat text-[12px] font-semibold text-white">
                    {signedIn && session?.name
                      ? session.name
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase())
                          .join('')
                      : 'JD'}
                  </span>
                )}
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 top-[calc(100%+14px)] z-50 w-[286px] overflow-hidden rounded-[16px] bg-white p-2 shadow-[0_12px_40px_rgba(0,0,0,0.18)] ring-1 ring-black/5"
                >
                  <AccountMenuItem
                    icon={<AccountMenuIcon src={img('account-orders')} fallback={ShoppingBag} />}
                    label="Orders"
                    highlighted
                    onSelect={() => goToAccountPage('/buyer-dashboard', 'orders')}
                  />
                  <AccountMenuItem
                    icon={<AccountMenuIcon src={img('account-listings')} fallback={FileText} />}
                    label="My Listings"
                    onSelect={() => goToAccountPage('/seller-dashboard')}
                  />
                  <AccountMenuItem
                    icon={<AccountMenuIcon src={undefined} fallback={MapPin} />}
                    label="Addresses"
                    onSelect={() => goToAccountPage('/buyer-dashboard', 'profile')}
                  />
                  <AccountMenuItem
                    icon={<AccountMenuIcon src={undefined} fallback={Mail} />}
                    label="Inbox"
                    onSelect={() => goToAccountPage('/buyer-dashboard')}
                  />
                  <AccountMenuItem
                    icon={<AccountMenuIcon src={undefined} fallback={UserRound} />}
                    label="My Profile"
                    onSelect={() => goToAccountPage('/buyer-dashboard', 'profile')}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="hidden shrink-0 items-center gap-4 sm:flex">
            <Link
              to="/buyer-login"
              className="whitespace-nowrap font-montserrat text-[15px] text-white/85 transition-colors hover:text-white"
            >
              Log in
            </Link>
            <Link
              to="/buyer-signup"
              className="whitespace-nowrap rounded-[8px] bg-[#1AC212] px-[18px] py-[11px] font-montserrat text-[16px] font-semibold leading-none text-white transition-colors hover:bg-[#17ad10]"
            >
              Sign Up
            </Link>
          </div>
        )}

        <button
          type="button"
          className="p-1.5 lg:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-6 w-6 text-[#8CC63F]" /> : <Menu className="h-6 w-6 text-[#8CC63F]" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0B0B0B] px-6 pb-6 lg:hidden">
          {SHOP_LINKS.map((item) => (
            <div key={item.label}>
              <NavLink
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={() =>
                  `block py-3 font-montserrat text-[16px] ${
                    activeKey === item.label ? 'text-[#8CC63F]' : 'text-white'
                  } ${item.dropdown ? '' : 'border-b border-white/10'}`
                }
              >
                {item.label}
              </NavLink>
              {item.dropdown && (
                <ul className="border-b border-white/10 pb-2">
                  {item.dropdown.map((sub) => (
                    <li key={sub.label}>
                      <Link
                        to={sub.to}
                        onClick={() => setMobileOpen(false)}
                        className="block py-2 pl-5 font-montserrat text-[15px] text-white/60 transition-colors hover:text-[#8CC63F]"
                      >
                        {sub.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          <div className="mt-3 flex items-center gap-3 border-t border-white/10 pt-5">
            {signedIn ? (
              <>
                <Link
                  to="/buyer-dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-[8px] border border-white/25 px-4 py-2.5 text-center font-montserrat text-[14px] text-white"
                >
                  My account
                </Link>
                <Link
                  to="/seller-dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-[8px] bg-[#1AC212] px-4 py-2.5 text-center font-montserrat text-[14px] font-semibold text-white"
                >
                  SELL
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/buyer-login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-[8px] border border-white/25 px-4 py-2.5 text-center font-montserrat text-[14px] text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/buyer-signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-[8px] bg-[#1AC212] px-4 py-2.5 text-center font-montserrat text-[14px] font-semibold text-white"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
