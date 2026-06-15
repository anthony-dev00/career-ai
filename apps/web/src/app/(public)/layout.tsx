import { Footer } from "@/components/Footer";
import AccessibilityWidget from "@/components/accessibility/AccessibilityWidget";

export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      {/* Sticky Accessibility Widget Container */}
      <div
        className="sticky z-9999 float-right"
        style={{ right: "-15px", top: "1vh" }}
      >
        <div className="absolute right-0 md:right-6">
          <AccessibilityWidget />
        </div>
      </div>
      {children}
      <Footer />
    </>
  );
}
