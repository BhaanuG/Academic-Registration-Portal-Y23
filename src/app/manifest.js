// Web app manifest: lets students and admins install the portal on a phone or desktop.
export default function manifest() {
  return {
    name: "KLEF Academic Registration Portal",
    short_name: "KLEF Portal",
    description: "Y23 CSE-2 course and faculty registration, KL University.",
    id: "/4-2/GBS.php",
    start_url: "/4-2/GBS.php",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#26364A",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  }
}
