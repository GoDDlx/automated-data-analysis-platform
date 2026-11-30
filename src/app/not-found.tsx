import Link from "next/link";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-ink-900 px-6 text-center">
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-30" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-signal/10 blur-[120px]" aria-hidden="true" />
      <div className="relative">
        <p className="num text-6xl font-bold text-signal">404</p>
        <h1 className="heading mt-4 text-2xl font-bold text-mist-50">This page does not exist</h1>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-mist-400">
          The resource may have been deleted, or you may not have permission to view it. Head back to the dashboard to continue.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard"><Button icon="gauge">Dashboard</Button></Link>
          <Link href="/datasets"><Button variant="outline" icon="layers">Datasets</Button></Link>
        </div>
      </div>
    </div>
  );
}
