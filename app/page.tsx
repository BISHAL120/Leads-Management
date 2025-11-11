"use client";
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-black">
      <div className="w-full max-w-xl p-6 rounded-xl border bg-white dark:bg-zinc-900">
        <h1 className="text-2xl font-semibold mb-4">Lead Management Prototype</h1>
        <p className="text-sm text-zinc-600 mb-4">No authentication — pick a view:</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Link href="/admin" className="border rounded p-4 text-center hover:bg-zinc-50">Admin</Link>
          <Link href="/manager" className="border rounded p-4 text-center hover:bg-zinc-50">Manager</Link>
          <Link href="/team-leader" className="border rounded p-4 text-center hover:bg-zinc-50">Team Leader</Link>
          <Link href="/worker" className="border rounded p-4 text-center hover:bg-zinc-50">Worker</Link>
        </div>
      </div>
    </div>
  );
}
