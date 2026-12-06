import React from "react"
import { Cormorant_Garamond, Inter } from "next/font/google"
import Script from "next/script"
import { BodyCustomCode, renderHeadCustomCode } from "@/lib/make-custom-code"
import {
  makeSiteSettings,
  sanitizeHtmlAttribute,
} from "@/lib/make-site-settings"
import "./styles.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  weight: ["500", "600"],
})

const defaultTitle = "KLEF Academic Registration Portal"
const title = makeSiteSettings.title ?? defaultTitle
// Shown in link previews (WhatsApp, Telegram, search results).
const description =
  makeSiteSettings.description ??
  "Planning portal for KL University Y23 CSE-2 students (Fourth Year, Semester 8, 2026-27 Even). Choose your electives and rank your preferred faculty before ERP registration."
const favicon = "/favicon.png"
const socialImage = makeSiteSettings.openGraph?.image ?? "/icon-512.png"
const googleAnalyticsId = sanitizeHtmlAttribute(
  makeSiteSettings.analytics?.googleAnalyticsId,
)

export const metadata = {
  metadataBase: new URL("https://y23cse2registrations.klef.me"),
  title,
  description,
  robots:
    makeSiteSettings.robots?.index === false
      ? { follow: false, index: false }
      : undefined,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  appleWebApp: { capable: true, title: "KLEF Portal", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    siteName: "KL University",
    url: "/",
    title,
    description,
    images: [{ url: socialImage, width: 512, height: 512, alt: "KL University logo" }],
  },
  twitter: {
    card: "summary",
    title,
    description,
    images: [socialImage],
  },
}

export const viewport = { themeColor: "#26364A" }

export default function RootLayout({ children }) {
  const { customScripts, accessibility } = makeSiteSettings

  return (
    <html
      lang={makeSiteSettings.language ?? "en"}
      className={`${inter.variable} ${cormorant.variable}`}
    >
      <head>
        {renderHeadCustomCode(customScripts?.headStart, "head-start")}
        {googleAnalyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${googleAnalyticsId}');
              `}
            </Script>
          </>
        )}
        {renderHeadCustomCode(customScripts?.headEnd, "head-end")}
      </head>
      <body className="antialiased">
        {accessibility?.addBypassLinks && (
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-black focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-black"
          >
            Skip to content
          </a>
        )}
        <BodyCustomCode
          html={customScripts?.bodyStart}
          position="start"
        />
        {children}
        <BodyCustomCode html={customScripts?.bodyEnd} position="end" />
      </body>
    </html>
  )
}
