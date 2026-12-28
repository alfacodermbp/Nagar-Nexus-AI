import PressFeedback from "./press-feedback";
import "./style.css";
import "./nexus.css";
import "./civic.css";
import "./field.css";
export const metadata = {
  title: "Nagar Nexus AI · Kanpur",
  description: "Civic intelligence for Kanpur",
  icons: { icon: "/mark.svg" },
  manifest: "/manifest.webmanifest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <PressFeedback />
      </body>
    </html>
  );
}
