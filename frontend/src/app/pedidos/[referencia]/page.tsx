import { Suspense } from "react";
import { OrderDetailView } from "@/components/order-detail-view";

type OrderDetailPageProps = { params: Promise<{ referencia: string }> };

async function OrderDetailContent({ params }: OrderDetailPageProps) {
  const { referencia } = await params;
  return <OrderDetailView reference={referencia} />;
}

export default function OrderDetailPage(props: OrderDetailPageProps) {
  return <div className="orders-page"><main className="orders-page__main"><Suspense fallback={<div className="cart-message" role="status">Carregando detalhes do pedido...</div>}><OrderDetailContent {...props} /></Suspense></main></div>;
}
