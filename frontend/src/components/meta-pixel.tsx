"use client";

import Script from "next/script";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  MARKETING_CONSENT_DENIED,
  MARKETING_CONSENT_GRANTED,
  MARKETING_CONSENT_STORAGE_KEY,
  META_PIXEL_ID,
  diagnoseMetaPixel,
  initializeMetaPixel,
  setMarketingConsent,
  trackMetaEvent,
} from "@/lib/meta-pixel";

function initializePixel() {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  initializeMetaPixel();
  diagnoseMetaPixel("inicialização");
}

function handlePixelError() {
  diagnoseMetaPixel("erro ao carregar fbevents.js");
  if (process.env.NODE_ENV === "development") console.debug("[Meta Pixel] fbevents.js não carregou");
}

function MarketingConsentBanner({ onDecision }: { onDecision: (value: string) => void }) {
  return (
    <aside className="marketing-consent" role="dialog" aria-label="Preferências de cookies">
      <div>
        <strong>Uma experiência mais relevante</strong>
        <p>Usamos cookies de marketing para entender campanhas e melhorar sua jornada. Você escolhe.</p>
      </div>
      <div className="marketing-consent__actions">
        <button type="button" onClick={() => onDecision(MARKETING_CONSENT_DENIED)}>Agora não</button>
        <button type="button" className="marketing-consent__accept" onClick={() => onDecision(MARKETING_CONSENT_GRANTED)}>Aceitar</button>
      </div>
    </aside>
  );
}

export function CookiePreferences() {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setConsent(window.localStorage.getItem(MARKETING_CONSENT_STORAGE_KEY));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("angel:marketing-consent-changed", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("angel:marketing-consent-changed", sync);
    };
  }, []);

  function decide(value: typeof MARKETING_CONSENT_GRANTED | typeof MARKETING_CONSENT_DENIED) {
    setMarketingConsent(value);
    setConsent(value);
    setOpen(false);
  }

  return (
    <>
      <button className="footer-link footer-link--button" type="button" onClick={() => setOpen(true)}>Preferências de cookies</button>
      {open && (
        <div className="cookie-preferences-backdrop" role="presentation" onClick={() => setOpen(false)}>
          <section className="cookie-preferences" role="dialog" aria-modal="true" aria-labelledby="cookie-preferences-title" onClick={(event) => event.stopPropagation()}>
            <p className="eyebrow">Privacidade</p>
            <h2 id="cookie-preferences-title">Preferências de cookies</h2>
            <p>Escolha se a Angel pode usar cookies e eventos de marketing para medir campanhas e melhorar sua experiência.</p>
            <p className="cookie-preferences__status">Preferência atual: <strong>{consent === MARKETING_CONSENT_GRANTED ? "aceita" : consent === MARKETING_CONSENT_DENIED ? "recusada" : "ainda não definida"}</strong></p>
            <div className="cookie-preferences__actions">
              <button type="button" onClick={() => decide(MARKETING_CONSENT_DENIED)}>Recusar marketing</button>
              <button className="cookie-preferences__accept" type="button" onClick={() => decide(MARKETING_CONSENT_GRANTED)}>Aceitar marketing</button>
            </div>
            <button className="cookie-preferences__close" type="button" onClick={() => setOpen(false)}>Fechar</button>
          </section>
        </div>
      )}
    </>
  );
}

export function MetaPixel() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      window.addEventListener("angel:marketing-consent-changed", onStoreChange);
      return () => {
        window.removeEventListener("storage", onStoreChange);
        window.removeEventListener("angel:marketing-consent-changed", onStoreChange);
      };
    },
    () => window.localStorage.getItem(MARKETING_CONSENT_STORAGE_KEY),
    () => null,
  );
  const lastPageView = useRef<string | null>(null);

  useEffect(() => {
    if (consent !== MARKETING_CONSENT_GRANTED || !META_PIXEL_ID) return;
    initializePixel();
    const pageKey = pathname || "/";
    if (lastPageView.current === pageKey) return;
    lastPageView.current = pageKey;
    trackMetaEvent("PageView");
  }, [consent, pathname]);

  function decide(value: string) {
    if (value === MARKETING_CONSENT_GRANTED || value === MARKETING_CONSENT_DENIED) setMarketingConsent(value);
  }

  if (!META_PIXEL_ID) return null;
  if (consent === MARKETING_CONSENT_DENIED) return null;

  return (
    <>
      {consent === null && <MarketingConsentBanner onDecision={decide} />}
      {consent === MARKETING_CONSENT_GRANTED && (
        <Script id="meta-pixel" src="https://connect.facebook.net/en_US/fbevents.js" strategy="afterInteractive" onLoad={initializePixel} onError={handlePixelError} />
      )}
    </>
  );
}

export function MetaPixelProductView({ product }: { product: { id: number; name: string; price: number } }) {
  const lastSentProduct = useRef<string | null>(null);

  useEffect(() => {
    const trackingKey = JSON.stringify([product.id, product.name, product.price]);
    const send = () => {
      if (lastSentProduct.current === trackingKey) return;
      const sent = trackMetaEvent("ViewContent", {
        content_ids: [String(product.id)],
        content_name: product.name,
        content_type: "product",
        contents: [{ id: String(product.id), quantity: 1, item_price: product.price }],
        value: product.price,
        currency: "BRL",
        num_items: 1,
      });
      if (sent) lastSentProduct.current = trackingKey;
    };
    send();
    window.addEventListener("angel:marketing-consent-granted", send);
    return () => window.removeEventListener("angel:marketing-consent-granted", send);
  }, [product.id, product.name, product.price]);

  return null;
}
