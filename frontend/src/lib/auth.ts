import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet } from "@/lib/api";

// Mirrors backend/models/auth.py
export interface Usuario {
  id: string;
  username: string;
  nome: string;
  role: "admin" | "policial";
  ativo: boolean;
}

export interface LoginRequest { username: string; password: string }
export interface CadastroSolicitacao { id: string; username: string; nome: string; created_at: string }
export interface UsuarioCreate { username: string; password: string; nome: string; role: "admin" | "policial" }
export interface UsuarioUpdate { nome: string; role: "admin" | "policial"; ativo: boolean; password: string }
export interface SenhaChange { atual: string; nova: string }

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => apiGet<Usuario>("/auth/me"), retry: false, staleTime: 60_000 });
}

/** Mensagem legível a partir de um erro da API (FastAPI 422 manda uma lista). */
export function errorMessage(e: unknown, fallback = "Algo deu errado. Tente novamente."): string {
  if (e instanceof ApiError) {
    const d = (e.body as { detail?: unknown } | null)?.detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) return d.map((x) => (x && typeof x.msg === "string" ? x.msg : JSON.stringify(x))).join(" ");
  }
  return e instanceof Error && !(e instanceof ApiError) ? e.message : fallback;
}
