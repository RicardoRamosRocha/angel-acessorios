import type { Metadata } from "next";
import Link from "next/link";
import { InstitutionalPage } from "@/components/institutional-page";

export const metadata: Metadata = {
  title: "Envios e pagamentos | Angel Acessórios",
  description: "Informações sobre entregas, pagamentos e acompanhamento de pedidos da Angel Acessórios.",
};

export default function ShippingAndPaymentsPage() {
  return (
    <InstitutionalPage
      eyebrow="Informações de compra"
      title="Envios e pagamentos"
      intro="Tudo para você acompanhar sua compra com clareza, do checkout à entrega."
      sections={[
        {
          title: "Entrega para o seu CEP",
          children: <p>As entregas estão sujeitas à disponibilidade para o CEP informado. No checkout, você verá as opções disponíveis, o frete e o prazo estimado antes de concluir o pedido.</p>,
        },
        {
          title: "Pagamento",
          children: <p>Os pagamentos são processados pelo Mercado Pago. A confirmação do pagamento e as atualizações do pedido serão apresentadas na loja e no acompanhamento do pedido.</p>,
        },
        {
          title: "Acompanhe seu pedido",
          children: <p>Depois da compra, acesse <Link href="/pedidos">Meus pedidos</Link> para consultar o status. Se precisar retomar um pagamento pendente, siga as instruções exibidas nessa área.</p>,
        },
      ]}
    />
  );
}
