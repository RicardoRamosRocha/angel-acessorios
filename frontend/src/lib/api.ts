import type { Product, ProductResult, ProductsResult } from "@/lib/types";
export { resolveMediaUrl } from "@/lib/media-url";

export type AnnouncementBanner = { isActive: boolean; message: string };

const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:5268").replace(
  /\/$/,
  "",
);

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== "object") return false;

  const product = value as Partial<Product>;
  return (
    typeof product.id === "number" &&
    typeof product.name === "string" &&
    typeof product.price === "number" &&
    typeof product.isAvailable === "boolean"
  );
}

export async function getProducts(): Promise<ProductsResult> {
  try {
    const response = await fetch(`${apiUrl}/api/products`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) {
      return { products: [], unavailable: true };
    }

    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
      return { products: [], unavailable: true };
    }

    return {
      products: data.filter(isProduct),
      unavailable: false,
    };
  } catch {
    return { products: [], unavailable: true };
  }
}

export async function getProduct(id: string | number): Promise<ProductResult> {
  try {
    const response = await fetch(`${apiUrl}/api/products/${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (response.status === 404) {
      return { product: null, unavailable: false, notFound: true };
    }

    if (!response.ok) {
      return { product: null, unavailable: true, notFound: false };
    }

    const data: unknown = await response.json();
    if (!isProduct(data)) {
      return { product: null, unavailable: true, notFound: false };
    }

    return { product: data, unavailable: false, notFound: false };
  } catch {
    return { product: null, unavailable: true, notFound: false };
  }
}

export async function getAnnouncementBanner(): Promise<AnnouncementBanner> {
  try {
    const response = await fetch("/api/announcement-banner", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) return { isActive: false, message: "" };
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return { isActive: false, message: "" };

    const banner = data as { isActive?: unknown; message?: unknown };
    return {
      isActive: banner.isActive === true,
      message: typeof banner.message === "string" ? banner.message.trim() : "",
    };
  } catch {
    return { isActive: false, message: "" };
  }
}
