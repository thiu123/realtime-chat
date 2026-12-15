import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "NexusChat",
  description:
    "Direct messages for your team, delivered in real time, with read receipts and typing status.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap"
          rel="stylesheet"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- app router: this layout wraps every page */}
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
