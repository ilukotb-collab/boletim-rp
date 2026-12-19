import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, LogIn, Shield, UserPlus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import { errorMessage, type LoginRequest, type Usuario } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CadastroSolicitacaoRequest {
  username: string;
  nome: string;
  password: string;
}

export default function Login() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "request">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [requestSent, setRequestSent] = useState(false);

  const login = useMutation({
    mutationFn: async () => {
      await apiPost<Usuario>("/auth/login", { username: username.trim(), password } satisfies LoginRequest);
      // Confirma a sessão já com o cookie gravado antes de trocar de página.
      return apiGet<Usuario>("/auth/me");
    },
    onSuccess: (user) => {
      beginSession(user);
      nav("/", { replace: true });
    },
  });
  const request = useMutation({
    mutationFn: () => apiPost<{ ok: boolean; message: string }>("/auth/solicitar-cadastro", {
      username: username.trim(), nome: nome.trim(), password,
    } satisfies CadastroSolicitacaoRequest),
    onSuccess: () => setRequestSent(true),
  });

  const switchMode = (next: "login" | "request") => {
    setMode(next);
    setPassword("");
    setRequestSent(false);
    login.reset();
    request.reset();
  };

  return (
    <div className="login-screen min-h-screen flex items-center justify-center px-4 py-8">
      <div className="login-layout">
        <section className="login-visual" aria-label="Apresentação do sistema BO Polícia">
          <img src="/images/patrol-hero.webp" alt="Viatura policial em patrulhamento noturno em uma avenida urbana" />
          <div className="login-visual-content">
            <p className="login-visual-eyebrow"><span /> CENTRAL DE OPERAÇÕES · ACESSO RESTRITO</p>
            <h2>Registro preciso. <span>Operação organizada.</span></h2>
            <p className="login-visual-description">Uma plataforma de apoio para organizar equipes, ocorrências e documentos operacionais.</p>
            <div className="login-visual-footer"><span>BO POLÍCIA</span><span>AMBIENTE CONTROLADO</span></div>
          </div>
        </section>
        <div className="login-card w-full rounded-2xl border border-slate-800 bg-slate-900/70 backdrop-blur-xl p-8 space-y-5 shadow-2xl shadow-blue-950/50 animate-rise">
        <div className="login-brand flex items-center gap-3">
          <div className="brand-mark size-12 rounded-xl bg-gradient-to-br from-blue-600 to-blue-900 grid place-items-center ring-1 ring-amber-500/40">
            <Shield className="size-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-heading font-black uppercase tracking-tight text-2xl">BO Polícia</h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Acesso restrito</p>
          </div>
        </div>

        {mode === "login" ? (
          <form
            onSubmit={(e) => { e.preventDefault(); login.mutate(); }}
            className="space-y-5"
            data-testid="login-form"
          >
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
            <div className="border-t border-slate-800 pt-4 text-center space-y-2">
              <p className="text-xs text-slate-400">Ainda não tem acesso ao sistema?</p>
              <Button type="button" variant="outline" className="w-full" onClick={() => switchMode("request")} data-testid="login-request-access-button">
                <UserPlus className="size-4" /> Solicitar cadastro
              </Button>
            </div>
          </form>
        ) : requestSent ? (
          <div className="space-y-4" data-testid="signup-request-success">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="font-semibold text-emerald-300">Solicitação enviada!</p>
              <p className="text-sm text-slate-300 mt-1">Seu pedido de acesso foi encaminhado. Um administrador precisa aprovar o cadastro antes de você entrar no sistema.</p>
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={() => switchMode("login")}>
              <ArrowLeft className="size-4" /> Voltar para o login
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => { e.preventDefault(); request.mutate(); }}
            className="space-y-4"
            data-testid="signup-request-form"
          >
            <div>
              <h2 className="font-heading font-bold uppercase tracking-tight text-lg">Solicitar acesso</h2>
              <p className="text-xs text-slate-400 mt-1">Preencha seus dados. O acesso só será liberado após aprovação de um administrador.</p>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">Nome completo</Label>
              <Input data-testid="signup-name-input" autoComplete="name" placeholder="Seu nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">Usuário desejado</Label>
              <Input data-testid="signup-username-input" autoComplete="username" placeholder="sd.silva" value={username} onChange={(e) => setUsername(e.target.value)} />
              <p className="text-[11px] text-slate-500 mt-1">Mín. 3 caracteres: letras, números, ponto, hífen ou sublinhado.</p>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5 block">Senha</Label>
              <Input data-testid="signup-password-input" type="password" autoComplete="new-password" placeholder="Mínimo de 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {request.isError && <p className="text-sm text-red-400" data-testid="signup-request-error">{errorMessage(request.error, "Não foi possível enviar a solicitação.")}</p>}
            <Button type="submit" className="w-full" disabled={nome.trim().length < 2 || username.trim().length < 3 || password.length < 6 || request.isPending} data-testid="signup-request-submit-button">
              <UserPlus className="size-4" /> {request.isPending ? "Enviando…" : "Enviar solicitação"}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => switchMode("login")}>
              <ArrowLeft className="size-4" /> Voltar para o login
            </Button>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
