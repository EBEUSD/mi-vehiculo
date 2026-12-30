import { useEffect, useState } from "react";

// Proveedores de login activados en Supabase (endpoint público). Si Google no está
// activado, el botón llevaba a una página con un error en JSON: así no se muestra,
// y aparece solo cuando se activa en el panel de Supabase.
let promise = null;
const getProviders = () => {
  promise ||= fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
  })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((s) => s.external || {})
    .catch(() => { promise = null; return {}; });
  return promise;
};

export const useAuthProviders = () => {
  const [providers, setProviders] = useState({});
  useEffect(() => {
    let ignore = false;
    getProviders().then((p) => { if (!ignore) setProviders(p); });
    return () => { ignore = true; };
  }, []);
  return providers;
};
