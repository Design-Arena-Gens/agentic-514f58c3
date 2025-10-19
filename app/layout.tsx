export const metadata = {
  title: "Watchlist Organizer",
  description: "Movies and TV shows watchlist organizer",
};

import "../styles/globals.css";
import React from "react";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {children}
      </body>
    </html>
  );
}
