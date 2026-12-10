import type { Metadata } from "next";
import Link from "next/link";
import { InstitutionalPage } from "@/components/institutional-page";

export const metadata: Metadata = {
  title: "Privacidade e termos | Angel Acessórios",
  description: "Informações sobre privacidade, cookies e condições gerais de compra da Angel Acessórios.",
};

export default function PrivacyAndTermsPage() {
  return (
    <InstitutionalPage
      eyebrow="Transparência"
      title="Privacidade e termos"
      intro="Como cuidamos dos seus dados e quais são as condições gerais para comprar na Angel Acessórios."
      sections={[
        {
          title: "Privacidade e LGPD",
          children: <p>Tratamos dados pessoais conforme a Lei Geral de Proteção de Dados (LGPD). Usamos as informações necessárias para processar pedidos, pagamentos, entregas, segurança e atendimento.</p>,
        },
        {
          title: "Compartilhamento necessário",
          children: <p>Compartilhamos os dados necessários com os serviços efetivamente utilizados pela aplicação para executar a compra, especialmente o Mercado Pago, responsável pelo processamento do pagamento. Não comercializamos dados pessoais.</p>,
        },
        {
          title: "Cookies e Meta Pixel",
          children: <p>O Meta Pixel é usado somente mediante consentimento para medir campanhas e melhorar a experiência. Você pode recusar ou revogar esse consentimento a qualquer momento em <Link href="/#contato">Preferências de cookies</Link>.</p>,
        },
        {
          title: "Direitos dos titulares",
          children: <p>Você pode solicitar confirmação de tratamento, acesso, correção, atualização, eliminação quando aplicável e informações sobre o uso dos seus dados. Para atendimento, use o <a href="https://www.instagram.com/angel.acessoriosofisticado/" target="_blank" rel="noreferrer">Instagram oficial</a>, sem enviar dados sensíveis em público.</p>,
        },
        {
          title: "Condições gerais de compra",
          children: <p>Ao comprar, você confirma os dados informados, escolhe uma opção de entrega disponível para o CEP e conclui o pagamento pelo Mercado Pago. O pedido e seu status podem ser consultados em <Link href="/pedidos">Meus pedidos</Link>. As regras de envio, pagamento, trocas e devoluções desta loja complementam estas condições.</p>,
        },
      ]}
    />
  );
}
