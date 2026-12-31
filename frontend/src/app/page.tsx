import DashboardPreview from "@/components/DashboardPreview";
import Features from "@/components/Features";
import Hero from "@/components/Hero";
import Navbar from "@/components/Navbar";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Features />
        <section id="preview" className="scroll-mt-24 px-4 pb-24 sm:px-8 lg:px-16 lg:pb-32">
          <DashboardPreview />
        </section>
      </main>
      <footer className="border-t border-stone-200 px-6 py-8 sm:px-8 lg:px-16">
        <p className="text-sm text-stone-600">© {new Date().getFullYear()} Satya KYC. Results are a screening aid, not legal proof.</p>
      </footer>
    </>
  );
}
