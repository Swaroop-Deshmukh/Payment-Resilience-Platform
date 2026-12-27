import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Admin Operations | Payment Resilience Platform",
  description: "Distributed Payment Processing Admin Operations Portal",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
