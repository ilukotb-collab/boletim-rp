import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { LogIn, Shield } from "lucide-react";
import { apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import { errorMessage, type LoginRequest, type Usuario } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => apiPost<Usuario>("/auth/login", { username, password } satisfies LoginRequest),
    onSuccess: () => { beginSession(); nav("/", { replace: true }); },
  });

  return (
    <div className="min-h-screen grid place-items-center px-4">
      <form
        onSubmit={(e) => { e.preventDefault(); login.mutate(); }}
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/70 backdrop-blur-xl p-8 space-y-5 shadow-2xl shadow-blue-950/50 animate-rise"
        data-testid="login-form"
      >
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-md bg-gradient-to-br from-blue-600 to-blue-900 grid place-items-center ring-1 ring-amber-500/40">
            <Shield className="size-6 text-amber-400" />
          </div>
          <div>
            <h1 className="font-heading font-black uppercase tracking-tight text-2xl">BO Polícia</h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Acesso restrito</p>
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">Usuário</Label>
          <Input data-testid="login-username-input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">Senha</Label>
          <Input data-testid="login-password-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {login.isError && (
          <p className="text-sm text-red-400" data-testid="login-error">{errorMessage(login.error, "Não foi possível entrar.")}</p>
        )}
        <Button type="submit" className="w-full" disabled={!username || !password || login.isPending} data-testid="login-submit-button">
          <LogIn className="size-4" /> {login.isPending ? "Entrando…" : "Entrar"}
        </Button>
        <p className="text-xs text-slate-500 text-center">Não tem acesso? Peça um usuário ao administrador.</p>
      </form>
    </div>
  );
}
