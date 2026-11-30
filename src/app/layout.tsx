import type { Metadata } from "next";

import "@/app/globals.css";

export const metadata: Metadata = {
  title: "Open Road Dealership | Certified pre-owned cars in Bengaluru",
  description:
    "Open Road Dealership in Bengaluru, India — certified pre-owned vehicles, transparent pricing, and test drives.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}