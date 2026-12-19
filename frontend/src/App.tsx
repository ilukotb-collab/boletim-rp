import { Routes, Route } from "react-router-dom";
import AppShell from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import BoBuilder from "@/pages/BoBuilder";
import Cadastros from "@/pages/Cadastros";
import Login from "@/pages/Login";
import Usuarios from "@/pages/Usuarios";
import Logs from "@/pages/Logs";
import Settings from "@/pages/Settings";
import Dashboard from "@/pages/Dashboard";
import Historico from "@/pages/Historico";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<BoBuilder />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/historico" element={<Historico />} />
          <Route path="/cadastros" element={<Cadastros />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="*" element={<BoBuilder />} />
        </Route>
      </Routes>
      <Toaster richColors theme="dark" />
    </>
  );
}
