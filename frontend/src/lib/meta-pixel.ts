export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";
export const MARKETING_CONSENT_STORAGE_KEY = "angel-marketing-consent-v1";
export const MARKETING_CONSENT_GRANTED = "granted";
export const MARKETING_CONSENT_DENIED = "denied";
let initializedPixelId: string | null = null;

export type MetaPixelContent = {
  id: string;
  quantity: number;
  item_price?: number;
};

export type MetaPixelParams = {
  content_ids?: string[];
  content_name?: string;
  content_type?: "product" | "product_group";
  contents?: MetaPixelContent[];
  value?: number;
  currency?: "BRL";
  num_items?: number;
};

type Fbq = ((...args: unknown[]) => void) & {
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
  push?: Fbq;
  callMethod?: (...args: unknown[]) => void;
};

const isDevelopment = process.env.NODE_ENV === "development";

/**
 * Creates the same queue-backed stub used by Meta's official snippet. This is
 * intentionally available before fbevents.js finishes loading so commerce
 * events are not lost during consent changes, hydration, or navigation.
 */
export function ensureMetaPixelStub() {
  if (typeof window === "undefined") return null;
  if (typeof window.fbq === "function") return window.fbq;

  const fbq = ((...args: unknown[]) => {
    if (typeof fbq.callMethod === "function") {
      fbq.callMethod(...args);
      return;
    }
    (fbq.queue ??= []).push(args);
  }) as Fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  fbq.push = fbq;
  window.fbq = fbq;
  window._fbq = fbq;
  return fbq;
}

export function diagnoseMetaPixel(stage: string) {
  if (!isDevelopment || typeof window === "undefined") return;
  const fbq = window.fbq;
  console.debug(`[Meta Pixel] diagnóstico: ${stage}`, {
    fbqType: typeof fbq,
    sameReference: Boolean(fbq && window._fbq && fbq === window._fbq),
    loaded: fbq?.loaded ?? false,
    version: fbq?.version ?? null,
    hasCallMethod: typeof fbq?.callMethod === "function",
    queueLength: fbq?.queue?.length ?? 0,
  });
}

function removeMarketingCookies() {
  if (typeof document === "undefined") return;
  for (const name of ["_fbp", "_fbc"]) {
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
  }
}

function clearPendingMetaEvents() {
  if (typeof window === "undefined") return;
  const queue = window.fbq?.queue;
  if (!queue) return;
  window.fbq!.queue = queue.filter((args) => args[0] !== "track");
}

export function setMarketingConsent(value: typeof MARKETING_CONSENT_GRANTED | typeof MARKETING_CONSENT_DENIED) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MARKETING_CONSENT_STORAGE_KEY, value);
  } catch {
    // Consent controls must never break the storefront.
  }

  const fbq = value === MARKETING_CONSENT_GRANTED ? initializeMetaPixel() && window.fbq : window.fbq;
  if (typeof fbq === "function") fbq("consent", value === MARKETING_CONSENT_GRANTED ? "grant" : "revoke");
  if (value === MARKETING_CONSENT_DENIED) {
    clearPendingMetaEvents();
    removeMarketingCookies();
  }

  window.dispatchEvent(new Event("angel:marketing-consent-changed"));
  if (value === MARKETING_CONSENT_GRANTED) window.dispatchEvent(new Event("angel:marketing-consent-granted"));
}

export function initializeMetaPixel() {
  if (!META_PIXEL_ID || typeof window === "undefined") return false;
  if (initializedPixelId === META_PIXEL_ID) return true;

  const fbq = ensureMetaPixelStub();
  if (!fbq) return false;
  fbq("init", META_PIXEL_ID);
  initializedPixelId = META_PIXEL_ID;
  if (isDevelopment) console.debug("[Meta Pixel] inicializado", META_PIXEL_ID);
  return true;
}

export function buildProductParams(product: { id: number; name: string; price: number }): MetaPixelParams {
  return {
    content_ids: [String(product.id)],
    content_name: product.name,
    content_type: "product",
    contents: [{ id: String(product.id), quantity: 1, item_price: product.price }],
    value: product.price,
    currency: "BRL",
    num_items: 1,
  };
}

export function buildCartParams(items: Array<{ productId: number; name: string; quantity: number; unitPrice: number; subtotal: number }>, value: number): MetaPixelParams {
  return {
    content_ids: items.map((item) => String(item.productId)),
    content_name: items.map((item) => item.name).join(", "),
    content_type: "product",
    contents: items.map((item) => ({ id: String(item.productId), quantity: item.quantity, item_price: item.unitPrice })),
    value,
    currency: "BRL",
    num_items: items.reduce((total, item) => total + item.quantity, 0),
  };
}

export function getCartTrackingKey(items: Array<{ productId: number; quantity: number; unitPrice: number }>, value: number) {
  return JSON.stringify({ items: items.map((item) => [item.productId, item.quantity, item.unitPrice]), value });
}

export function hasMarketingConsent() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MARKETING_CONSENT_STORAGE_KEY) === MARKETING_CONSENT_GRANTED;
  } catch {
    return false;
  }
}

export function trackMetaEvent(eventName: string, params: MetaPixelParams = {}) {
  if (!hasMarketingConsent() || typeof window === "undefined") {
    if (isDevelopment) console.debug("[Meta Pixel] evento ignorado: consentimento ausente", eventName);
    return false;
  }

  const fbq = ensureMetaPixelStub();
  if (!fbq) return false;
  initializeMetaPixel();

  try {
    fbq("track", eventName, params);
    if (isDevelopment) {
      console.debug("[Meta Pixel] evento encaminhado", {
        eventName,
        params,
        dispatchMode: typeof fbq.callMethod === "function" ? "callMethod" : "queue",
      });
      diagnoseMetaPixel(`após ${eventName}`);
    }
    return true;
  } catch (error) {
    if (isDevelopment) console.debug("[Meta Pixel] falha ao enfileirar evento", eventName, error);
    return false;
  }
}

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Window["fbq"];
  }
}
