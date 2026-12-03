import { Routes, Route } from "react-router-dom";
import AppShell from "@/components/AppShell";
import BoBuilder from "@/pages/BoBuilder";
import Cadastros from "@/pages/Cadastros";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<BoBuilder />} />
        <Route path="/cadastros" element={<Cadastros />} />
        <Route path="*" element={<BoBuilder />} />
      </Route>
    </Routes>
  );
}
