import { CheckoutView } from "@/components/checkout-view";
import { HomeHeader } from "@/components/home-header";

export default function CheckoutPage() {
  return (
    <>
      <HomeHeader currentPath="/checkout" />
      <main className="product-page checkout-page">
        <div className="product-page__inner">
          <CheckoutView />
        </div>
      </main>
    </>
  );
}
