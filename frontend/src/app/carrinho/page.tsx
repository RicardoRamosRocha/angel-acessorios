import { CartView } from "@/components/cart-view";
import { HomeHeader } from "@/components/home-header";

export default function CartPage() {
  return (
    <>
      <HomeHeader currentPath="/carrinho" />
      <main className="product-page cart-page">
        <div className="product-page__inner">
          <CartView />
        </div>
      </main>
    </>
  );
}
