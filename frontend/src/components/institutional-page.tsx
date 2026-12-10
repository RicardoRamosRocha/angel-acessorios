import Link from "next/link";

type InstitutionalSection = {
  title: string;
  children: React.ReactNode;
};

type InstitutionalPageProps = {
  eyebrow: string;
  title: string;
  intro: string;
  sections: InstitutionalSection[];
};

export function InstitutionalPage({ eyebrow, title, intro, sections }: InstitutionalPageProps) {
  return (
    <main className="institutional-page">
      <div className="institutional-page__inner">
        <header className="institutional-page__header">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{intro}</p>
        </header>

        <div className="institutional-page__content">
          {sections.map((section) => (
            <section className="institutional-page__section" key={section.title}>
              <h2>{section.title}</h2>
              <div className="institutional-page__copy">{section.children}</div>
            </section>
          ))}
        </div>

        <Link className="institutional-page__back" href="/">Voltar para a loja <span aria-hidden="true">↗</span></Link>
      </div>
    </main>
  );
}
