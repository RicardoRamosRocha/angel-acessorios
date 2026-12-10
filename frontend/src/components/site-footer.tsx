import Link from "next/link";
import { CookiePreferences } from "@/components/meta-pixel";
import { getProducts } from "@/lib/api";
import { groupProductsByCategory } from "@/lib/product-groups";

function InstagramIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".7" fill="currentColor" stroke="none" /></svg>;
}

function categorySlug(name: string) {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function SiteFooter() {
  const result = await getProducts();
  const categories = result.unavailable
    ? []
    : groupProductsByCategory(result.products)
      .filter((group) => group.name !== "Sem categoria")
      .map((group) => ({ name: group.name, slug: categorySlug(group.name) }));

  return (
    <footer className="site-footer" id="contato">
      <div className="site-footer__inner">
        <div className="site-footer__layout">
          <div className="site-footer__brand">
            <Link className="site-footer__wordmark" href="/" aria-label="Angel Acessórios, início"><strong>Angel</strong><span aria-hidden="true" /><small>Acessórios</small></Link>
            <p>Beleza e elegância em cada detalhe.</p>
            <div className="site-footer__social" aria-label="Redes sociais">
              <a href="https://www.instagram.com/angel.acessoriosofisticado/" target="_blank" rel="noreferrer" aria-label="Instagram da Angel Acessórios"><InstagramIcon /></a>
            </div>
          </div>

          <nav className="site-footer__column" aria-label="Explore a Angel">
            <details><summary>Explore a Angel</summary><div className="site-footer__links"><Link href="/">Início</Link><Link href="/colecao">Todos os produtos</Link>{categories.map((category) => <Link href={`/colecao#category-${category.slug}`} key={category.slug}>{category.name}</Link>)}</div></details>
          </nav>
          <nav className="site-footer__column" aria-label="Atendimento">
            <details><summary>Atendimento</summary><div className="site-footer__links"><Link href="/pedidos">Acompanhar pedido</Link><Link href="/institucional/envios-e-pagamentos">Envios e pagamentos</Link><Link href="/institucional/trocas-e-devolucoes">Trocas e devoluções</Link></div></details>
          </nav>
          <nav className="site-footer__column" aria-label="Informações e políticas">
            <details><summary>Informações e políticas</summary><div className="site-footer__links"><Link href="/institucional/privacidade-e-termos">Privacidade e termos</Link></div></details>
          </nav>
        </div>

        <div className="site-footer__payment" aria-label="Pagamento seguro"><span>Pagamento seguro via</span><strong>Mercado Pago</strong></div>
        <div className="site-footer__cookies"><CookiePreferences /></div>
        <div className="site-footer__bottom"><span>Feito para iluminar você.</span><span>© {new Date().getFullYear()} Angel Acessórios</span></div>
      </div>
    </footer>
  );
}
