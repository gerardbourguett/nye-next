"use client";

// The root layout itself failed, so nothing of it is here: no global CSS, fonts or theme. Plain
// inline styles that read in either colour scheme, and the broadcast as the way out.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en" style={{ colorScheme: "light dark" }}>
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", padding: "1.5rem" }}>
        <title>Something went wrong</title>
        <main style={{ maxWidth: "36rem" }}>
          <h1 style={{ fontSize: "2rem", margin: "0 0 0.75rem" }}>Missed a beat</h1>
          <p style={{ lineHeight: 1.6 }}>The site could not be shown. Midnight keeps crossing either way: try again, or watch the broadcast on Twitch.</p>
          <p style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" onClick={() => retry()} style={{ minHeight: "2.75rem", padding: "0 1.25rem", font: "inherit", cursor: "pointer" }}>Try again</button>
            <a href="https://www.twitch.tv/vanderfondi" style={{ color: "inherit" }}>vanderfondi on Twitch</a>
          </p>
          {error.digest && <p style={{ fontSize: "0.75rem", opacity: 0.7 }}>Reference: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
