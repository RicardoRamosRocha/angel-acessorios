import { CartView } from "@/components/cart-view";

export default function CartPage() {
  return (
    <>
      <main className="product-page cart-page">
        <div className="product-page__inner">
          <CartView />
        </div>
      </main>
    </>
  );
}
