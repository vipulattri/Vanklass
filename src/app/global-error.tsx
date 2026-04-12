"use client";

import Link from "next/link";

export default function GlobalError() {
  return (
    <html>
      <body>
        <div
          style={{
            display: "flex",
            minHeight: "100vh",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1.5rem",
            textAlign: "center",
            padding: "1rem",
            fontFamily: "sans-serif",
          }}
        >
          <h1 style={{ fontSize: "5rem", fontWeight: "bold", margin: 0 }}>500</h1>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 600, margin: 0 }}>
            Something went wrong
          </h2>
          <p style={{ color: "#6b7280", maxWidth: "28rem", margin: 0 }}>
            An unexpected error occurred. Please try again later.
          </p>
          <Link
            href="/"
            style={{
              marginTop: "0.5rem",
              borderRadius: "0.375rem",
              backgroundColor: "#111827",
              padding: "0.75rem 1.5rem",
              fontSize: "0.875rem",
              fontWeight: 500,
              color: "#fff",
              textDecoration: "none",
            }}
          >
            Go home
          </Link>
        </div>
      </body>
    </html>
  );
}
