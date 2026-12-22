"use client";

import DashboardError from "./(app)/error";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center">
      <DashboardError retry={retry} />
    </main>
  );
}
