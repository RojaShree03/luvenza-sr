import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Ruler, Scissors, Shirt } from "lucide-react";
import "./Home.css";

const studioSteps = [
  { title: "Find your silhouette", text: "Explore the collection and save the styles you love.", icon: Shirt },
  { title: "Make it your own", text: "Choose your fabric, colours and details, then add your measurements.", icon: Ruler },
  { title: "Follow every stitch", text: "Track your piece from studio approval through tailoring and delivery.", icon: Scissors }
];

function Wordmark() {
  return <Link to="/" aria-label="LUVENZA home" className="atelier-wordmark">LUVENZA</Link>;
}

export default function Home() {
  return (
    <div className="atelier-home">
      <header className="atelier-header">
        <div className="atelier-header-inner">
          <Wordmark />
          <nav aria-label="Main navigation" className="atelier-navigation">
            <Link className="atelier-nav-item" to="/app/shop">Collection</Link>
            <a className="atelier-nav-item" href="#studio">The studio</a>
            <Link className="atelier-signin" to="/login">Sign in</Link>
            <Link className="btn-primary atelier-account" to="/register">Create account</Link>
          </nav>
        </div>
      </header>
      <main>
        <section className="atelier-hero" aria-labelledby="hero-title">
          <div className="atelier-hero-copy">
            <p className="atelier-kicker">The LUVENZA atelier</p>
            <h1 id="hero-title">Made to<br /><em>measure.</em></h1>
            <p className="atelier-intro">Discover your silhouette. Choose the details. Let our studio tailor a piece to your measurements.</p>
            <div className="atelier-actions">
              <Link to="/register" className="atelier-start">Start your design <ArrowRight size={17} aria-hidden="true" /></Link>
              <Link to="/app/shop" className="atelier-collection">Explore the collection <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="atelier-photo">
            <img src="/images/atelier-hero.jpg" alt="Tailored garments hanging on a studio clothing rail" fetchPriority="high" />
          </div>
        </section>
        <section id="studio" className="atelier-studio" aria-labelledby="studio-title">
          <div className="atelier-section-title">
            <p className="atelier-kicker">The studio</p>
            <h2 id="studio-title">From sketch to stitch.</h2>
          </div>
          <div className="atelier-steps">
            {studioSteps.map(({ title, text, icon: Icon }) => (
              <article key={title} className="atelier-step">
                <Icon size={26} strokeWidth={1.4} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="atelier-footer">
        <div className="atelier-footer-inner">
          <Wordmark />
          <nav aria-label="Footer navigation">
            <Link to="/app/shop">Collection</Link>
            <a href="#studio">The studio</a>
            <Link to="/login">Sign in</Link>
          </nav>
          <small>© {new Date().getFullYear()} LUVENZA Studio</small>
        </div>
      </footer>
    </div>
  );
}
