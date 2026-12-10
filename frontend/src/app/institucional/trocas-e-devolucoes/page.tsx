import type { Metadata } from "next";
import { InstitutionalPage } from "@/components/institutional-page";

export const metadata: Metadata = {
  title: "Trocas e devoluções | Angel Acessórios",
  description: "Orientações sobre arrependimento, devoluções e garantia legal na Angel Acessórios.",
};

export default function ExchangesAndReturnsPage() {
  return (
    <InstitutionalPage
      eyebrow="Compra com tranquilidade"
      title="Trocas e devoluções"
      intro="Orientações simples para exercer seus direitos e solicitar atendimento."
      sections={[
        {
          title: "Arrependimento",
          children: <p>Você pode desistir da compra em até 7 dias corridos após o recebimento do produto, conforme o direito de arrependimento previsto em lei.</p>,
        },
        {
          title: "Devolução e reembolso",
          children: <p>Nos casos previstos em lei, a devolução não terá custo para o consumidor. Quando o arrependimento for exercido dentro do prazo legal, o reembolso será integral, observados os procedimentos aplicáveis ao pedido.</p>,
        },
        {
          title: "Garantia legal",
          children: <p>A garantia legal é assegurada conforme o Código de Defesa do Consumidor.</p>,
        },
        {
          title: "Como solicitar atendimento",
          children: <p>Para iniciar uma solicitação, procure a Angel pelo <a href="https://www.instagram.com/angel.acessoriosofisticado/" target="_blank" rel="noreferrer">Instagram oficial</a> e informe o número do pedido. Não publique dados pessoais ou informações do pedido nos comentários.</p>,
        },
      ]}
    />
  );
}
