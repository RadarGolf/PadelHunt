import { Scanner } from "./scanner";

export const metadata = { title: "Scan a club", robots: { index: false } };

export default function ScanPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-8">
      <h1 className="text-center text-3xl">Scan a club</h1>
      <p className="text-center text-cream/70">Point your camera at the PadelHunt QR stand at reception.</p>
      <Scanner />
    </main>
  );
}
