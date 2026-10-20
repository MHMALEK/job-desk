"use client";

export function PrintBar() {
  return (
    <div className="mb-6 print:hidden">
      <button onClick={() => window.print()} className="rounded-md bg-[#1f4d3a] px-3 py-2 text-sm font-medium text-white">
        Print or save PDF
      </button>
    </div>
  );
}
