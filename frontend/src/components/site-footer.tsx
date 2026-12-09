import { Headphones, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import { CookiePreferences } from "@/components/meta-pixel";
import { getProducts } from "@/lib/api";
import { groupProductsByCategory } from "@/lib/product-groups";

function InstagramIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".7" fill="currentColor" stroke="none" /></svg>;
}

function FacebookIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M13.6 20v-7h2.35l.35-2.7H13.6V8.58c0-.78.22-1.31 1.34-1.31h1.43V4.86c-.25-.03-1.1-.1-2.08-.1-2.06 0-3.47 1.25-3.47 3.54v2H8.5V13h2.32v7h2.78Z" /></svg>;
}

function categorySlug(name: string) {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function SiteFooter() {
  const result = await getProducts();
  const categories = result.unavailable
    ? []
    : groupProductsByCategory(result.products).map((group) => ({ name: group.name, slug: categorySlug(group.name) }));

  return (
    <footer className="site-footer" id="contato">
      <div className="site-footer__trust" aria-label="Benefícios da loja">
        <div><ShieldCheck aria-hidden="true" size={20} strokeWidth={1.5} /><span><strong>Compra segura</strong><small>Checkout protegido pelo Mercado Pago</small></span></div>
        <div><Truck aria-hidden="true" size={20} strokeWidth={1.5} /><span><strong>Entrega</strong><small>Opções de envio no checkout</small></span></div>
        <div><Headphones aria-hidden="true" size={20} strokeWidth={1.5} /><span><strong>Atendimento</strong><small>Acompanhe seus pedidos online</small></span></div>
      </div>

      <div className="site-footer__main">
        <div className="site-footer__brand">
          <Link className="site-footer__wordmark" href="/" aria-label="Angel Acessórios, início"><strong>Angel</strong><span aria-hidden="true" /><small>ACESSÓRIOS</small></Link>
          <p>Beleza e elegância em cada detalhe.</p>
          <div className="site-footer__social" aria-label="Redes sociais">
            <a href="https://www.instagram.com/angel.acessoriosofisticado/" target="_blank" rel="noreferrer" aria-label="Instagram da Angel Acessórios"><InstagramIcon /></a>
            <span className="site-footer__social-placeholder" title="Facebook não confirmado no cadastro da loja" aria-label="Facebook não confirmado"><FacebookIcon /></span>
          </div>
        </div>

        <nav className="site-footer__column" aria-label="Explore">
          <h2>Explore</h2>
          <Link href="/">Início</Link>
          <Link href="/colecao">Todos os produtos</Link>
          {categories.map((category) => <Link href={`/colecao#category-${category.slug}`} key={category.slug}>{category.name}</Link>)}
        </nav>

        <nav className="site-footer__column" aria-label="Atendimento">
          <h2>Atendimento</h2>
          <Link href="/checkout">Fale conosco</Link>
          <Link href="/checkout">Envios e pagamentos</Link>
          <Link href="/pedidos">Acompanhar pedido</Link>
        </nav>

        <nav className="site-footer__column" aria-label="Institucional">
          <h2>Institucional</h2>
          <span>Sobre a Angel</span>
          <span>Políticas em elaboração</span>
          <CookiePreferences />
        </nav>
      </div>

      <div className="site-footer__payment"><span>Pagamento seguro via</span><strong>Mercado Pago</strong></div>
      <div className="site-footer__bottom"><span>© {new Date().getFullYear()} Angel Acessórios</span><span>Feito para iluminar você.</span></div>
    </footer>
  );
}
