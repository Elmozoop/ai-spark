import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Features from "@/components/Features";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#fafafa] text-stone-900 flex flex-col items-center">
      <Navbar />
      <div className="w-full flex flex-col items-center justify-center flex-1">
        <Hero />
        <Features />
      </div>

      {/* Footer */}
      <footer className="w-full border-t border-stone-200 py-12 bg-white">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between">
          <p className="text-stone-500 text-sm">© {new Date().getFullYear()} Satya KYC. Results are a screening aid, not legal proof.</p>
        </div>
      </footer>
    </main>
  );
}
