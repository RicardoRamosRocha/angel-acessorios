import { HomeHeader } from "@/components/home-header";
import { OrderTrackingView } from "@/components/order-tracking-view";

export default function OrdersPage() {
  return <div className="orders-page"><HomeHeader currentPath="/pedidos" /><main className="orders-page__main"><OrderTrackingView /></main></div>;
}
