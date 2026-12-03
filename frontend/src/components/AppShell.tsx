import { NavLink, Outlet } from "react-router-dom";
import { Shield } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Gerar B.O", testid: "nav-bo-link" },
  { to: "/cadastros", label: "Cadastros", testid: "nav-cadastros-link" },
];

export default function AppShell() {
  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-16 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3" data-testid="app-brand">
            <div className="size-9 rounded-md bg-gradient-to-br from-blue-600 to-blue-900 grid place-items-center ring-1 ring-amber-500/40">
              <Shield className="size-5 text-amber-400" />
            </div>
            <div className="leading-tight">
              <p className="font-heading font-black uppercase tracking-tight text-base">BOPM Humaitá</p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">3° BPChq · Terminal</p>
            </div>
          </div>
          <nav className="flex gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end
                data-testid={l.testid}
                className={({ isActive }) =>
                  cn(
                    "px-3 py-2 rounded-md text-sm font-semibold uppercase tracking-wider transition-colors duration-150",
                    isActive ? "bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/40" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60",
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto min-h-screen">
        <Outlet />
      </main>
      <Toaster richColors theme="dark" />
    </>
  );
}
