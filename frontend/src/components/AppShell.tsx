import { useState } from "react";
import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, LogOut, Settings as SettingsIcon, Shield, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiPost } from "@/lib/api";
import { errorMessage, useMe, type SenhaChange } from "@/lib/auth";
import { endSession } from "@/lib/session";
import Login from "@/pages/Login";
import { cn } from "@/lib/utils";

function SenhaDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const m = useMutation({
    mutationFn: () => apiPost("/auth/senha", { atual, nova } satisfies SenhaChange),
    onSuccess: () => { toast.success("Senha alterada!"); setAtual(""); setNova(""); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="font-heading uppercase tracking-tight">Alterar minha senha</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div>
            <Label className="text-xs uppercase tracking-wider text-slate-400 mb-1.5 block">Senha atual</Label>
            <Input data-testid="senha-atual-input" type="password" value={atual} onChange={(e) => setAtual(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-slate-400 mb-1.5 block">Nova senha (mín. 6)</Label>
            <Input data-testid="senha-nova-input" type="password" value={nova} onChange={(e) => setNova(e.target.value)} />
          </div>
          <Button type="submit" disabled={!atual || nova.length < 6 || m.isPending} data-testid="senha-save-button">Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AppShell() {
  const me = useMe();
  const [senhaOpen, setSenhaOpen] = useState(false);

  // After sign-out the requested landing URL is /. Show the login screen there,
  // avoiding a hard navigation to a Vercel path that may not have a physical file.
  if (me.isError) {
    return window.location.pathname === "/" ? <Login /> : <Navigate to="/" replace />;
  }
  if (me.isLoading || !me.data) {
    return <div className="min-h-screen grid place-items-center text-slate-500 text-sm" data-testid="auth-loading">Verificando acesso…</div>;
  }

  const links = [
    { to: "/", label: "Gerar B.O", testid: "nav-bo-link" },
    { to: "/cadastros", label: "Cadastros", testid: "nav-cadastros-link" },
    ...(me.data.role === "admin" ? [
      { to: "/settings", label: "Settings", testid: "nav-settings-link" },
    ] : []),
  ];

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-16 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3" data-testid="app-brand">
            <div className="size-9 rounded-md bg-gradient-to-br from-blue-600 to-blue-900 grid place-items-center ring-1 ring-amber-500/40">
              <Shield className="size-5 text-amber-400" />
            </div>
            <div className="leading-tight hidden sm:block">
              <p className="font-heading font-black uppercase tracking-tight text-base">BO Polícia</p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">PM · PC · GCM</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav className="flex gap-1">
              {links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end
                  data-testid={l.testid}
                  className={({ isActive }) =>
                    cn(
                      "px-3 py-2 rounded-md text-xs sm:text-sm font-semibold uppercase tracking-wider transition-colors duration-150",
                      isActive ? "bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/40" : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60",
                    )
                  }
                >
                  {l.to === "/settings" && <SettingsIcon className="mr-1 inline size-4" />}
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="sm" data-testid="user-menu-button" />}>
                <UserCircle className="size-5" /> <span className="hidden md:inline">{me.data.nome || me.data.username}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs text-slate-400" data-testid="user-menu-username">
                    {me.data.username} · {me.data.role === "admin" ? "Administrador" : "Policial"}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setSenhaOpen(true)} data-testid="user-menu-senha">
                  <KeyRound className="size-4" /> Alterar senha
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => void endSession("/")} data-testid="user-menu-logout">
                  <LogOut className="size-4" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto min-h-screen">
        <Outlet />
      </main>
      <SenhaDialog open={senhaOpen} onOpenChange={setSenhaOpen} />
    </>
  );
}
