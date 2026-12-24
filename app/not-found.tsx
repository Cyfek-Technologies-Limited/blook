import Link from "next/link";

export default function NotFound() {
  return (
    <main className="auth-page">
      <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
      <section className="auth-card">
        <p className="eyebrow">404</p>
        <h1>We couldn&apos;t find that page</h1>
        <p className="auth-intro">The link may be outdated, or the profile or page may have moved.</p>
        <Link className="book-button auth-submit" style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }} href="/">
          Back to Blook
        </Link>
      </section>
    </main>
  );
}
