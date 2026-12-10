"use client";

import Link from "next/link";
import { TicketPercent } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { fetchCart } from "@/lib/cart-client";
import { clearStoredCart } from "@/lib/cart-storage";
import { resolveMediaUrl } from "@/lib/api";
import type { CartResponse } from "@/lib/cart-types";
import { emptyCart } from "@/lib/cart-types";
import { getOrderQuote, OrderApiError, OrderSubmissionUncertainError, prepareOrder, validateCombinedDelivery } from "@/lib/order-client";
import { fetchAuthorizedOrders } from "@/lib/order-tracking-client";
import type { CreateOrderRequest, OrderQuoteResponse, OrderResponse, ShippingMethod, ShippingOption } from "@/lib/order-types";
import { formatCep, lookupCep } from "@/lib/cep";
import { validateCheckout, type CheckoutValidationErrors } from "@/lib/checkout-validation";
import { formatOrderAddress, maxProviderAddressLength } from "@/lib/checkout-address";
import { maskBrazilianDocument, normalizeBrazilianDocument } from "@/lib/brazilian-document";
import { buildCartParams, getCartTrackingKey, hasMarketingConsent, trackMetaEvent } from "@/lib/meta-pixel";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const checkoutStorageKey = "angel-checkout-order-v1";

type CheckoutForm = {
  customerName: string;
  email: string;
  phone: string;
  recipientDocument: string;
  zipCode: string;
  address: string;
  number: string;
  withoutNumber: boolean;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  shippingMethod: ShippingMethod;
};

const initialForm: CheckoutForm = {
  customerName: "", email: "", phone: "", recipientDocument: "", zipCode: "", address: "", number: "",
  complement: "", neighborhood: "", city: "", state: "", shippingMethod: "PAC", withoutNumber: false,
};

function createIdempotencyKey() {
  if (typeof crypto.randomUUID === "function") {
    return `web-checkout-${crypto.randomUUID()}`;
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `web-checkout-${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function maskBrazilianPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  const prefixLength = digits.length > 10 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, prefixLength + 2)}-${digits.slice(prefixLength + 2)}`;
}

function formatOrderError(error: unknown) {
  if (error instanceof OrderSubmissionUncertainError) {
    return "A resposta não chegou. O pedido pode ter sido criado; verifique Meus pedidos ou tente novamente usando o mesmo envio.";
  }
  if (!(error instanceof OrderApiError)) return "Não foi possível concluir agora. Confira sua conexão e tente novamente.";
  if (error.status === 400) {
    if (error.code === "empty_cart") return "Seu carrinho está vazio.";
    if (error.code === "missing_delivery_address") return "Preencha o endereço e o CEP para continuar.";
    if (error.code === "invalid_zip_code") return "Informe um CEP brasileiro válido com 8 dígitos.";
    if (error.code === "real_shipping_disabled") return "O frete real ainda não está habilitado para entregas.";
    if (error.code === "shipping_quote_expired" || error.code === "shipping_quote_invalid") return "A cotação expirou ou mudou. Calcule o frete novamente.";
    if (error.code === "invalid_shipping_method") return "Escolha uma modalidade de entrega válida.";
    return error.message;
  }
  if (error.status === 401 || error.status === 403) return "Sua sessão expirou. Recarregue a página e tente novamente.";
  if (error.status === 409) {
    if (error.code === "real_shipping_disabled") return "O frete real ainda não está habilitado neste ambiente. Configure o Melhor Envio para calcular cotações.";
    if (error.code === "idempotency_conflict") return "Este envio já foi associado a outro conteúdo. Recarregue o checkout.";
    if (error.code === "invalid_cart") return "Algum produto deixou de estar disponível. Revise o carrinho.";
    return "A disponibilidade comercial mudou enquanto preparávamos o pedido. Revise o carrinho e tente novamente.";
  }
  if (error.code === "payment_unavailable") return "O pedido foi registrado, mas o pagamento está temporariamente indisponível. Tente novamente mais tarde.";
  if (error.status >= 500) return "O servidor não conseguiu preparar o pedido. Tente novamente em instantes.";
  return error.message;
}

function readStoredOrder(): { key: string; order?: OrderResponse } | null {
  try {
    const value = sessionStorage.getItem(checkoutStorageKey);
    return value ? JSON.parse(value) as { key: string; order?: OrderResponse } : null;
  } catch {
    return null;
  }
}

export function CheckoutView() {
  const [cart, setCart] = useState<CartResponse>(emptyCart);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [quote, setQuote] = useState<OrderQuoteResponse | null>(null);
  const [quoteRequested, setQuoteRequested] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteRetryable, setQuoteRetryable] = useState(false);
  const [order, setOrder] = useState<OrderResponse | null>(() => readStoredOrder()?.order ?? null);
  const [form, setForm] = useState<CheckoutForm>(initialForm);
  const [fieldErrors, setFieldErrors] = useState<CheckoutValidationErrors>({});
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [idempotencyKey, setIdempotencyKey] = useState(() => readStoredOrder()?.key ?? "");
  const [cartLoadAttempt, setCartLoadAttempt] = useState(0);
  const [combinedCodeInput, setCombinedCodeInput] = useState("");
  const [showCombinedCode, setShowCombinedCode] = useState(false);
  const [combinedCodeStatus, setCombinedCodeStatus] = useState<"idle" | "loading" | "valid" | "error">("idle");
  const [combinedCodeMessage, setCombinedCodeMessage] = useState<string | null>(null);
  const cepRequest = useRef(0);
  const quoteRequest = useRef(0);
  const combinedDeliveryRef = useRef(false);
  const numberInputRef = useRef<HTMLInputElement>(null);
  const requiresAddress = true;
  const combinedDeliveryActive = combinedCodeStatus === "valid";
  combinedDeliveryRef.current = combinedDeliveryActive;

  useEffect(() => {
    if (loading || cartError || order || cart.items.length === 0) return;
    const trackingKey = `angel-initiate-checkout:${getCartTrackingKey(cart.items, cart.subtotal)}`;
    const send = () => {
      try {
        if (sessionStorage.getItem(trackingKey) === "sent") return;
        if (trackMetaEvent("InitiateCheckout", buildCartParams(cart.items, cart.subtotal))) sessionStorage.setItem(trackingKey, "sent");
      } catch {
        // Tracking must never block checkout.
      }
    };
    send();
    window.addEventListener("angel:marketing-consent-granted", send);
    return () => window.removeEventListener("angel:marketing-consent-granted", send);
  }, [cart, cartError, loading, order]);

  useEffect(() => {
    fetchCart()
      .then((result) => {
        setCart(result.cart);
        setCsrfToken(result.csrfToken);
        setCartError(null);
      })
      .catch((caughtError) => setCartError(caughtError instanceof Error ? caughtError.message : "Não foi possível carregar o resumo."))
      .finally(() => setLoading(false));
  }, [cartLoadAttempt]);

  useEffect(() => {
    const orderId = new URLSearchParams(window.location.search).get("orderId");
    if (!orderId) return;
    fetchAuthorizedOrders().then((orders) => {
      const returnedOrder = orders.find((candidate) => String(candidate.id) === orderId);
      if (returnedOrder) setOrder(returnedOrder);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const refreshCart = () => {
      quoteRequest.current += 1;
      setQuote(null);
      setQuoteError(null);
      setQuoteRetryable(false);
      setQuoteRequested(false);
      fetchCart().then((result) => {
        setCart(result.cart);
        setCsrfToken(result.csrfToken);
      }).catch(() => undefined);
    };
    window.addEventListener("angel:cart-updated", refreshCart);
    return () => window.removeEventListener("angel:cart-updated", refreshCart);
  }, []);

  /* Shipping quotes are requested explicitly by the customer. */
  /*

    if (combinedDeliveryActive) {
      return;
    }

    if (requiresAddress && !/^\d{5}-?\d{3}$/.test(form.zipCode.trim())) {
      return;
    }

    const requestId = ++quoteRequest.current;
    getOrderQuote(requiresAddress ? "ALL" : "RETIRADA", requiresAddress ? form.zipCode : undefined)
      .then((result) => {
        if (requestId !== quoteRequest.current) return;
        setQuote(result);
        setQuoteError(null);
        if (requiresAddress && result.options.length > 0) {
          setForm((current) => result.options.some((option) => option.serviceId === current.shippingMethod)
            ? current
            : { ...current, shippingMethod: result.options[0].serviceId });
        }
      })
      .catch((caughtError) => {
        if (requestId !== quoteRequest.current) return;
        setQuote(null);
        setQuoteError(caughtError instanceof Error ? caughtError.message : "Não foi possível calcular o frete.");
      });
  */

  useEffect(() => {
    const digits = form.zipCode.replace(/\D/g, "");
    if (loading || cartError || cart.items.length === 0 || combinedDeliveryActive || digits.length !== 8) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void calculateShipping(controller.signal);
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  // calculateShipping is a stable local action; the effect inputs above control when it runs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.items.length, cart.subtotal, cartError, form.zipCode, loading, combinedDeliveryActive]);

  useEffect(() => {
    const digits = form.zipCode.replace(/\D/g, "");
    const requestId = ++cepRequest.current;
    const controller = new AbortController();

    if (!requiresAddress || digits.length !== 8) {
      return () => controller.abort();
    }

    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setCepStatus("loading");
      lookupCep(digits, controller.signal)
        .then((address) => {
          if (requestId !== cepRequest.current) return;
          setForm((current) => ({
            ...current,
            address: address.street || current.address,
            neighborhood: address.neighborhood || current.neighborhood,
            city: address.city || current.city,
            state: address.state || current.state,
          }));
          setFieldErrors((current) => {
            const next = { ...current };
            delete next.cep;
            delete next.address;
            delete next.neighborhood;
            delete next.city;
            delete next.state;
            return next;
          });
          setCepStatus("success");
          const activeElement = document.activeElement;
          if (activeElement instanceof HTMLElement && activeElement.closest(".checkout-form")) {
            window.requestAnimationFrame(() => numberInputRef.current?.focus());
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || requestId !== cepRequest.current) return;
          setCepStatus("error");
          setFieldErrors((current) => ({
            ...current,
            cep: error instanceof Error ? error.message : "Não foi possível consultar o CEP. Preencha o endereço manualmente.",
          }));
        });
    });

    return () => controller.abort();
  }, [form.zipCode, requiresAddress]);

  function updateField(field: keyof CheckoutForm, value: string) {
    if (field === "zipCode" || field === "shippingMethod") {
      quoteRequest.current += 1;
      setQuote(null);
      setQuoteError(null);
      setQuoteRetryable(false);
      setQuoteRequested(false);
    }
    if (field === "zipCode") {
      setCepStatus("idle");
    }
    if (field === "email") {
      setCombinedCodeStatus("idle");
      setCombinedCodeMessage(null);
    }
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (field === "zipCode") value = formatCep(value);
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function calculateShipping(signal?: AbortSignal) {
    if (loading || cartError || cart.items.length === 0) return;
    if (!/^\d{5}-?\d{3}$/.test(form.zipCode.trim())) {
      setFieldErrors((current) => ({ ...current, cep: "Informe um CEP vÃ¡lido com 8 dÃ­gitos." }));
      return;
    }
    const requestId = ++quoteRequest.current;
    setQuoteRequested(true);
    setQuote(null);
    setQuoteError(null);
    setQuoteRetryable(false);
    try {
      const result = await getOrderQuote("ALL", form.zipCode, signal);
      if (signal?.aborted || requestId !== quoteRequest.current || combinedDeliveryRef.current) return;
      setQuote(result);
      if (result.options.length > 0) {
        setForm((current) => result.options.some((option) => option.serviceId === current.shippingMethod)
          ? current
          : { ...current, shippingMethod: result.options[0].serviceId });
      }
    } catch (caughtError) {
      if (signal?.aborted || requestId !== quoteRequest.current) return;
      setQuoteError(caughtError instanceof Error ? caughtError.message : "NÃ£o foi possÃ­vel calcular o frete.");
      setQuoteRetryable(caughtError instanceof OrderApiError
        ? caughtError.status >= 500 || ["shipping_timeout", "shipping_unavailable"].includes(caughtError.code ?? "")
        : true);
    }
  }

  async function checkCombinedDeliveryCode() {
    if (!combinedCodeInput.trim() || !form.email.trim()) {
      setCombinedCodeStatus("error");
      setCombinedCodeMessage("Informe seu e-mail e o código de entrega combinada.");
      return;
    }
    setCombinedCodeStatus("loading");
    setCombinedCodeMessage(null);
    try {
      const valid = await validateCombinedDelivery(combinedCodeInput, form.email);
      if (!valid) throw new Error("Código indisponível");
      setCombinedCodeStatus("valid");
      setCombinedCodeMessage("Entrega combinada com a Angel Acessórios. Frete R$ 0,00.");
    } catch (error) {
      setCombinedCodeStatus("error");
      setCombinedCodeMessage(error instanceof OrderApiError && error.code === "combined_delivery_email_mismatch"
        ? "Este código não está vinculado a este e-mail."
        : "Não foi possível validar o código. Confira os dados e tente novamente.");
    }
  }

  function removeCombinedDeliveryCode() {
    setCombinedCodeInput("");
    setShowCombinedCode(false);
    setCombinedCodeStatus("idle");
    setCombinedCodeMessage(null);
  }

  function validateForm() {
    const errors = validateCheckout({ ...form, requiresAddress });
    if (Object.keys(errors).some((field) =>
      ["address", "number", "neighborhood", "city", "state"].includes(field))) {
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  const selectedShippingOption: ShippingOption | undefined = quote?.options.find(
    (option) => option.serviceId === form.shippingMethod,
  );
  const selectedShippingCost = combinedDeliveryActive
    ? 0
    : requiresAddress
    ? selectedShippingOption?.price ?? 0
    : 0;
  const canCreateOrder = combinedDeliveryActive || Boolean(quote?.canCreateOrder && quote.quoteId && selectedShippingOption);

  function retryCartLoad() {
    setCartError(null);
    setLoading(true);
    setCartLoadAttempt((attempt) => attempt + 1);
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || order) return;
    if (!validateForm()) {
      setOrderError("Confira os campos destacados antes de continuar.");
      return;
    }
    if (!csrfToken) { setOrderError("Não foi possível validar sua sessão. Recarregue a página e tente novamente."); return; }
    if ((!combinedDeliveryActive && !quote) || (requiresAddress && !combinedDeliveryActive && !selectedShippingOption)) {
      if (requiresAddress && !combinedDeliveryActive && !quote?.canCreateOrder) {
        setOrderError("O frete real ainda não está disponível. Escolha Retirada ou tente novamente mais tarde.");
      } else {
        setOrderError("Aguarde o cálculo do frete antes de finalizar o pedido.");
      }
      return;
    }

    if (!canCreateOrder) {
      setOrderError("Escolha uma opção de frete válida antes de continuar.");
      return;
    }

    setSubmitting(true);
    setOrderError(null);

    try {
      const key = idempotencyKey || createIdempotencyKey();
      setIdempotencyKey(key);
      sessionStorage.setItem(checkoutStorageKey, JSON.stringify({ key }));

      const formattedAddress = requiresAddress ? formatOrderAddress(form.address) : "";
      if (requiresAddress && formattedAddress.length > maxProviderAddressLength) {
        setOrderError("O logradouro deve ter no máximo 64 caracteres. Reduza apenas o nome da rua e tente novamente.");
        return;
      }
      const request: CreateOrderRequest = {
        customerName: form.customerName.trim(), email: form.email.trim(), phone: form.phone.trim(),
        recipientDocument: normalizeBrazilianDocument(form.recipientDocument),
        zipCode: form.zipCode.trim(), address: formattedAddress,
        addressNumber: requiresAddress ? form.number.trim() : undefined,
        addressComplement: requiresAddress ? form.complement.trim() : undefined,
        neighborhood: requiresAddress ? form.neighborhood.trim() : undefined,
        city: requiresAddress ? form.city.trim() : undefined,
        state: requiresAddress ? form.state.trim().toUpperCase() : undefined,
        shippingQuoteId: combinedDeliveryActive ? undefined : quote?.quoteId,
        shippingServiceId: combinedDeliveryActive ? "ENTREGA_COMBINADA" : selectedShippingOption?.serviceId,
        shippingMethod: combinedDeliveryActive ? "ENTREGA_COMBINADA" : form.shippingMethod,
        combinedDeliveryCode: combinedDeliveryActive ? combinedCodeInput.trim() : undefined,
        marketingConsentGranted: hasMarketingConsent(),
      };

      const created = await prepareOrder(request, csrfToken, key);
      if (!created.checkoutUrl) throw new Error("O Mercado Pago não retornou uma URL de checkout.");
      sessionStorage.setItem(checkoutStorageKey, JSON.stringify({ key, order: created }));
      setOrder(created);
      setCart(emptyCart);
      clearStoredCart();
      window.dispatchEvent(new Event("angel:cart-updated"));
      window.location.assign(created.checkoutUrl);
    } catch (caughtError) {
      setOrderError(formatOrderError(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="checkout-shell">
      <div className="checkout-heading">
        {!order && <Link className="back-link" href="/carrinho">← Voltar ao carrinho</Link>}
        <h1>{order ? "Pedido recebido" : "Finalizar pedido"}</h1>
      </div>
      {loading && <div className="cart-message">Carregando seu resumo...</div>}
      {cartError && (
        <div className="cart-message cart-message--error" role="alert">
          <p>Não foi possível carregar o resumo do carrinho. {cartError}</p>
          <button className="cart-button cart-button--retry" type="button" onClick={retryCartLoad}>Tentar novamente</button>
        </div>
      )}
      {orderError && (
        <div className="cart-message cart-message--error" role="alert">
          <p>{orderError}</p>
          {orderError.startsWith("A resposta não chegou") && <Link className="back-link" href="/pedidos">Ver meus pedidos</Link>}
        </div>
      )}
      {!loading && order && (
        <div className="checkout-confirmation" role="status">
          <p className="eyebrow">Pedido #{order.id}</p>
          <h2>{order.paymentStatus === "Aprovado" ? "Pagamento recebido" : "Pedido preparado"}</h2>
          <p>{order.paymentStatus === "Aprovado" ? "Pagamento confirmado pelo Mercado Pago." : "Seu pedido está aguardando a confirmação do Mercado Pago."}</p>
          <div className="checkout-confirmation__total"><span>Total do pedido</span><strong>{currency.format(order.total)}</strong></div>
          <Link className="cart-button cart-button--link" href={`/pedidos/${order.id}`}>Acompanhar pedido</Link>
          <Link className="hero-cta" href="/">Voltar à coleção <span>↗</span></Link>
        </div>
      )}
      {!loading && !order && !cartError && cart.items.length === 0 && (
        <div className="cart-message"><span className="catalog-message__eyebrow">Nada para finalizar</span><h2>Seu carrinho está vazio.</h2><p>Volte à coleção para escolher suas peças.</p><Link className="hero-cta" href="/#colecao">Ver coleção <span>↗</span></Link></div>
      )}
      {!loading && !order && cart.items.length > 0 && (
        <div className="checkout-layout">
          <form className="checkout-form" onSubmit={submitOrder}>
            <div className="checkout-section-heading"><h2>1. Seus dados</h2></div>
            <div className="checkout-fields" aria-live="polite">
              <label htmlFor="checkout-name">Nome completo<input id="checkout-name" required minLength={2} maxLength={120} value={form.customerName} onChange={(event) => updateField("customerName", event.target.value)} autoComplete="name" aria-invalid={Boolean(fieldErrors.customerName)} aria-describedby={fieldErrors.customerName ? "checkout-name-error" : undefined} />{fieldErrors.customerName && <span id="checkout-name-error" className="checkout-field-error" role="alert">{fieldErrors.customerName}</span>}</label>
              <label htmlFor="checkout-email">E-mail<input id="checkout-email" required type="email" maxLength={180} value={form.email} onChange={(event) => updateField("email", event.target.value)} autoComplete="email" inputMode="email" aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "checkout-email-error" : undefined} />{fieldErrors.email && <span id="checkout-email-error" className="checkout-field-error" role="alert">{fieldErrors.email}</span>}</label>
              <label htmlFor="checkout-phone">Telefone<input id="checkout-phone" required type="tel" minLength={14} maxLength={16} value={form.phone} onChange={(event) => updateField("phone", maskBrazilianPhone(event.target.value))} autoComplete="tel" inputMode="tel" aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? "checkout-phone-error" : undefined} />{fieldErrors.phone && <span id="checkout-phone-error" className="checkout-field-error" role="alert">{fieldErrors.phone}</span>}</label>
              <label htmlFor="checkout-recipient-document">CPF ou CNPJ<input id="checkout-recipient-document" required maxLength={18} value={form.recipientDocument} onChange={(event) => updateField("recipientDocument", maskBrazilianDocument(event.target.value))} autoComplete="off" inputMode="numeric" aria-invalid={Boolean(fieldErrors.recipientDocument)} aria-describedby={fieldErrors.recipientDocument ? "checkout-recipient-document-error" : undefined} />{fieldErrors.recipientDocument && <span id="checkout-recipient-document-error" className="checkout-field-error" role="alert">{fieldErrors.recipientDocument}</span>}</label>
              <div className="checkout-delivery-heading"><h2>2. Entrega</h2></div>
              <label htmlFor="checkout-cep">CEP<input id="checkout-cep" required={requiresAddress} maxLength={9} value={form.zipCode} onChange={(event) => updateField("zipCode", event.target.value)} autoComplete="postal-code" inputMode="numeric" aria-invalid={Boolean(fieldErrors.cep)} aria-describedby={fieldErrors.cep ? "checkout-cep-error" : "checkout-cep-status"} />{cepStatus === "loading" && <span id="checkout-cep-status" className="checkout-field-note" role="status">Consultando endereço…</span>}{cepStatus === "success" && <span id="checkout-cep-status" className="checkout-field-note" role="status">Endereço preenchido. Confira e corrija se necessário.</span>}{fieldErrors.cep && <span id="checkout-cep-error" className="checkout-field-error" role="alert">{fieldErrors.cep}</span>}</label>
              <div className={`checkout-combined-delivery ${combinedDeliveryActive ? "is-active" : ""}`}>
                {combinedDeliveryActive ? (
                  <div className="checkout-combined-delivery__active"><span>{combinedCodeMessage}</span><button type="button" onClick={removeCombinedDeliveryCode}>Remover código</button></div>
                ) : (
                  <>
                    <button className="checkout-combined-delivery__link" type="button" onClick={() => setShowCombinedCode(true)}>Possui um código de entrega combinada?</button>
                    {showCombinedCode && <div className="checkout-combined-delivery__form">
                      <label htmlFor="checkout-combined-code">Código<input id="checkout-combined-code" value={combinedCodeInput} onChange={(event) => { setCombinedCodeInput(event.target.value.toUpperCase()); setCombinedCodeStatus("idle"); }} autoComplete="off" inputMode="text" /></label>
                      <button className="cart-button" type="button" onClick={checkCombinedDeliveryCode} disabled={combinedCodeStatus === "loading"}>{combinedCodeStatus === "loading" ? "Validando…" : "Validar código"}</button>
                    </div>}
                    {combinedCodeMessage && <p className="checkout-field-error" role="alert">{combinedCodeMessage}</p>}
                  </>
                )}
              </div>
              <div className="checkout-address-fields">
              <label htmlFor="checkout-address">Endereço<input id="checkout-address" required={requiresAddress} maxLength={120} value={form.address} onChange={(event) => updateField("address", event.target.value)} autoComplete="address-line1" aria-invalid={Boolean(fieldErrors.address)} aria-describedby={fieldErrors.address ? "checkout-address-error" : undefined} />{fieldErrors.address && <span id="checkout-address-error" className="checkout-field-error" role="alert">{fieldErrors.address}</span>}</label>
              <label htmlFor="checkout-number" className="checkout-number-field">Número <span className="checkout-label-note">(obrigatório)</span><input ref={numberInputRef} id="checkout-number" required={requiresAddress && !form.withoutNumber} disabled={form.withoutNumber} maxLength={20} value={form.number} onChange={(event) => updateField("number", event.target.value)} inputMode="numeric" autoComplete="address-line1" aria-invalid={Boolean(fieldErrors.number)} aria-describedby={fieldErrors.number ? "checkout-number-error" : "checkout-number-help"} />{fieldErrors.number && <span id="checkout-number-error" className="checkout-field-error" role="alert">{fieldErrors.number}</span>}<span id="checkout-number-help" className="checkout-field-note">Informe o número da residência.</span><span className="checkout-number-toggle"><input type="checkbox" checked={form.withoutNumber} onChange={(event) => { const withoutNumber = event.target.checked; setForm((current) => ({ ...current, withoutNumber, number: withoutNumber ? "S/N" : "" })); setFieldErrors((current) => { const next = { ...current }; delete next.number; return next; }); }} /> Este endereço não possui número</span></label>
              <label htmlFor="checkout-complement">Complemento <span className="checkout-label-note">(opcional)</span><input id="checkout-complement" maxLength={80} value={form.complement} onChange={(event) => updateField("complement", event.target.value)} autoComplete="address-line2" /></label>
              <label htmlFor="checkout-neighborhood">Bairro<input id="checkout-neighborhood" required={requiresAddress} maxLength={80} value={form.neighborhood} onChange={(event) => updateField("neighborhood", event.target.value)} autoComplete="address-level3" aria-invalid={Boolean(fieldErrors.neighborhood)} aria-describedby={fieldErrors.neighborhood ? "checkout-neighborhood-error" : undefined} />{fieldErrors.neighborhood && <span id="checkout-neighborhood-error" className="checkout-field-error" role="alert">{fieldErrors.neighborhood}</span>}</label>
              <label htmlFor="checkout-city">Cidade<input id="checkout-city" required={requiresAddress} maxLength={80} value={form.city} onChange={(event) => updateField("city", event.target.value)} autoComplete="address-level2" aria-invalid={Boolean(fieldErrors.city)} aria-describedby={fieldErrors.city ? "checkout-city-error" : undefined} />{fieldErrors.city && <span id="checkout-city-error" className="checkout-field-error" role="alert">{fieldErrors.city}</span>}</label>
              <label htmlFor="checkout-state">Estado<input id="checkout-state" required={requiresAddress} maxLength={2} value={form.state} onChange={(event) => updateField("state", event.target.value.toUpperCase())} autoComplete="address-level1" aria-invalid={Boolean(fieldErrors.state)} aria-describedby={fieldErrors.state ? "checkout-state-error" : undefined} />{fieldErrors.state && <span id="checkout-state-error" className="checkout-field-error" role="alert">{fieldErrors.state}</span>}</label>
              </div>
            </div>
            <div className="checkout-shipping-calculator">
              <button className="cart-button" type="button" onClick={() => void calculateShipping()} disabled={loading || !/^\d{5}-?\d{3}$/.test(form.zipCode.trim()) || (quoteRequested && !quote && !quoteError)}>
                {quoteRequested && !quote && !quoteError ? "Calculando frete..." : "Calcular frete"}
              </button>
              {!quoteRequested && <span className="checkout-field-note">Informe o CEP e calcule para ver transportadoras, valores e prazos.</span>}
            </div>
            <div className="checkout-shipping-status" aria-live="polite">
              {quoteRequested && !quote && !quoteError && <span>Calculando frete...</span>}
              {quoteError && <>
                <span>{quoteError}</span>
                {quoteRetryable && <button type="button" onClick={() => void calculateShipping()}>Tentar novamente</button>}
              </>}
            </div>
            <section className={`checkout-combined-card ${combinedDeliveryActive ? "is-active" : ""}`} aria-label="Entrega combinada">
              {combinedDeliveryActive ? (
                <div className="checkout-combined-card__active" role="status">
                  <TicketPercent aria-hidden="true" size={19} strokeWidth={1.8} />
                  <span>{combinedCodeMessage}</span>
                  <button type="button" onClick={removeCombinedDeliveryCode}>Remover código</button>
                </div>
              ) : (
                <>
                  <button className="checkout-combined-card__toggle" type="button" onClick={() => setShowCombinedCode((current) => !current)} aria-expanded={showCombinedCode} aria-controls="checkout-combined-code-panel">
                    <TicketPercent aria-hidden="true" size={19} strokeWidth={1.8} />
                    <span>Tenho um código de entrega combinada</span>
                    <span className="checkout-combined-card__chevron" aria-hidden="true">{showCombinedCode ? "−" : "+"}</span>
                  </button>
                  {showCombinedCode && <div id="checkout-combined-code-panel" className="checkout-combined-card__form">
                    <label htmlFor="checkout-combined-code">Código<input id="checkout-combined-code" value={combinedCodeInput} onChange={(event) => { setCombinedCodeInput(event.target.value.toUpperCase()); setCombinedCodeStatus("idle"); setCombinedCodeMessage(null); }} autoComplete="off" inputMode="text" /></label>
                    <button className="checkout-combined-card__apply" type="button" onClick={checkCombinedDeliveryCode} disabled={combinedCodeStatus === "loading"}>{combinedCodeStatus === "loading" ? "Aplicando…" : "Aplicar"}</button>
                  </div>}
                  {combinedCodeMessage && <p className="checkout-combined-card__message is-error" role="alert">{combinedCodeMessage}</p>}
                </>
              )}
            </section>
            {requiresAddress && quote?.options.filter((option) => option.serviceId !== "RETIRADA").length ? (
              <fieldset className="checkout-shipping-options">
                <legend>Opções de frete</legend>
                {quote.options.filter((option) => option.serviceId !== "RETIRADA").map((option) => (
                  <label key={option.serviceId} className={option.serviceId === form.shippingMethod ? "is-selected" : ""}>
                    <input type="radio" name="shipping-option" value={option.serviceId} checked={option.serviceId === form.shippingMethod} onChange={() => setForm((current) => ({ ...current, shippingMethod: option.serviceId }))} />
                    <span><strong>{option.providerName ? `${option.providerName} · ` : ""}{option.serviceName}</strong><small>{option.deliveryTimeDays ? `${option.deliveryTimeDays} dias úteis` : "Prazo conforme disponibilidade"}</small></span>
                    <b>{option.price === 0 ? "Grátis" : currency.format(option.price)}</b>
                  </label>
                ))}
              </fieldset>
            ) : null}
            {quote && !quote.canCreateOrder && !combinedDeliveryActive && (
              <p className="checkout-hint" role="alert">O frete real está indisponível no ambiente local. Não é possível criar o pedido com uma cotação provisória.</p>
            )}
            <button className="cart-button" type="submit" disabled={submitting}>{submitting ? "Abrindo Mercado Pago..." : "Continuar para pagamento"}</button>
            {submitting && <p className="cart-note">Não feche esta página. O mesmo envio será reutilizado se for necessário tentar novamente.</p>}
          </form>
          <aside className="checkout-summary">
            <h2>3. Resumo e pagamento</h2>
            <div className="checkout-summary__items">
              {cart.items.map((item) => {
                const image = resolveMediaUrl(item.imageUrl);
                return <div className="checkout-summary__item" key={item.productId}><div className="checkout-summary__image">{image ? (// eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt="" />) : <span>Angel</span>}</div><div><strong>{item.name}</strong><span>{item.quantity} × {currency.format(item.unitPrice)}</span></div><b>{currency.format(item.subtotal)}</b></div>;
              })}
            </div>
            <div className="checkout-summary__line"><span>Subtotal</span><strong>{currency.format(quote?.subtotal ?? cart.subtotal)}</strong></div>
            <div className="checkout-summary__line"><span>Frete</span><strong>{combinedDeliveryActive ? "R$ 0,00" : quote ? (selectedShippingCost === 0 ? "Grátis" : currency.format(selectedShippingCost)) : (quoteError ?? "Informe o CEP")}</strong></div>
            <div className="checkout-summary__total"><span>Total</span><strong>{combinedDeliveryActive ? currency.format(cart.subtotal) : quote ? currency.format(quote.subtotal + selectedShippingCost) : "Indisponível"}</strong></div>
          </aside>
        </div>
      )}
    </section>
  );
}
