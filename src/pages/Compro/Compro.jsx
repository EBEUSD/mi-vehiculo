import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, PlusCircle, Sparkles } from "lucide-react";
import Navbar from "../../components/Navbar/Navbar";
import Pagination from "../../components/Pagination/Pagination";
import { api } from "../../lib/api";
import { parseMoney } from "../../lib/money";
import { VEHICLE_CATEGORIES } from "../../lib/categories";
import { NO_PHOTO } from "../../lib/vehicleImage";
import {
  WANTED_CONDITIONS, brandModelText, budgetText, conditionsText, wantedCategoryLabel, wantedPath,
} from "../../lib/wanted";
import list from "../Productos/Productos.module.css";
import styles from "./Compro.module.css";

const PAGE_SIZE    = 24;
const SEARCH_DELAY = 350;
const MIN_SEARCH   = 2;

const CATEGORY_APIS = VEHICLE_CATEGORIES.map((c) => c.api);
const CONDITION_VALUES = WANTED_CONDITIONS.map((c) => c.value);

const isFeatured = (w) => Boolean(w.featuredUntil) && new Date(w.featuredUntil) > new Date();

const fetchWanted = async ({ q, category, condition, provinceId, budget, page }) => {
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (q) params.set("q", q);
  if (category) params.set("vehicleCategory", category);
  if (condition) params.set("condition", condition);
  if (provinceId) params.set("provinceId", provinceId);
  // "¿Quién compraría mi vehículo de $X?": avisos cuyo rango incluye X
  if (budget) { params.set("budgetMin", String(budget)); params.set("budgetMax", String(budget)); }
  const res = await api.get(`/wanted?${params}`);
  return {
    rows:       res.data || [],
    total:      res.meta?.total ?? (res.data || []).length,
    totalPages: res.meta?.totalPages || 1,
  };
};

const Compro = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [result, setResult] = useState({ key: null, items: [], total: 0, totalPages: 1, error: null });
  const [reloadTick, setReloadTick] = useState(0);
  const [provinces, setProvinces] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [debounced, setDebounced] = useState(search);
  const [budgetInput, setBudgetInput] = useState(() => searchParams.get("precio") || "");

  const pick = (name, allowed) => {
    const v = searchParams.get(name) || "";
    return allowed.includes(v) ? v : "";
  };
  const category   = pick("tipo", CATEGORY_APIS);
  const condition  = pick("condicion", CONDITION_VALUES);
  const provinceId = /^\d+$/.test(searchParams.get("departamento") || "") ? searchParams.get("departamento") : "";
  const budget     = parseMoney(searchParams.get("precio")) || 0;
  const pageRaw    = parseInt(searchParams.get("page") || "1", 10);
  const page       = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const setParam = (name, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value); else next.delete(name);
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const setPage = (p) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(p));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    let ignore = false;
    api.get("/location/provinces")
      .then((res) => { if (!ignore) setProvinces(res.data || []); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), SEARCH_DELAY);
    return () => clearTimeout(t);
  }, [search]);
  const q = debounced.length >= MIN_SEARCH ? debounced : "";

  // El monto del vehículo se aplica al dejar de tipear
  useEffect(() => {
    const t = setTimeout(() => {
      const n = parseMoney(budgetInput);
      const value = n && n > 0 ? String(n) : "";
      if (value !== (searchParams.get("precio") || "")) setParam("precio", value);
    }, SEARCH_DELAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo reacciona al input
  }, [budgetInput]);

  const reqKey = `${reloadTick}#${q}#${category}#${condition}#${provinceId}#${budget}#${page}`;

  useEffect(() => {
    let ignore = false;
    fetchWanted({ q, category, condition, provinceId, budget, page })
      .then(({ rows, total, totalPages }) => {
        if (!ignore) setResult({ key: reqKey, items: rows, total, totalPages, error: null });
      })
      .catch((error) => { if (!ignore) setResult({ key: reqKey, items: [], total: 0, totalPages: 1, error }); });
    return () => { ignore = true; };
  }, [reqKey, q, category, condition, provinceId, budget, page]);

  const loading = result.key !== reqKey;
  const hasFilters = Boolean(q || category || condition || provinceId || budget);
  const count = result.total;

  const clearFilters = () => {
    setSearch(""); setBudgetInput("");
    setSearchParams({}, { replace: true });
  };

  return (
    <div className={list.page}>
      <title>Compro vehículo: avisos de compradores en El Salvador | Mi Vehículo</title>
      <meta
        name="description"
        content="Personas que buscan comprar carros, motos y otros vehículos en El Salvador. Si tenés uno para vender, contactalas en Mi Vehículo."
      />
      <Navbar />
      <main className={list.main}>
        <div className={list.container}>
          <div className={list.header}>
            <div>
              <h1>Compro vehículo</h1>
              <p>Personas que buscan comprar. Si tenés lo que piden, escribiles.</p>
              {!loading && !result.error && (
                <p aria-live="polite">
                  {count.toLocaleString("es-SV")} aviso{count !== 1 ? "s" : ""} de compra
                </p>
              )}
            </div>
            <Link to="/publicar/compro" className={styles.cta}>
              <PlusCircle size={16} /> Publicar lo que busco
            </Link>
          </div>

          <div className={styles.filters} role="search">
            <input
              type="search"
              placeholder="Buscar avisos…"
              aria-label="Buscar avisos de compra"
              value={search}
              onChange={(e) => { setSearch(e.target.value); if (searchParams.has("page")) setParam("page", ""); }}
              className={list.searchInput}
            />
            <select aria-label="Tipo de vehículo" value={category} onChange={(e) => setParam("tipo", e.target.value)} className={list.searchInput}>
              <option value="">Todos los vehículos</option>
              {VEHICLE_CATEGORIES.map((c) => <option key={c.api} value={c.api}>{c.label}</option>)}
            </select>
            <select aria-label="Condición" value={condition} onChange={(e) => setParam("condicion", e.target.value)} className={list.searchInput}>
              <option value="">Cualquier condición</option>
              {WANTED_CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <select aria-label="Departamento" value={provinceId} onChange={(e) => setParam("departamento", e.target.value)} className={list.searchInput}>
              <option value="">Todo el país</option>
              {provinces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <div className={styles.money}>
              <span>$</span>
              <input
                inputMode="decimal"
                aria-label="Precio de tu vehículo (USD)"
                placeholder="Precio de tu vehículo"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className={list.searchInput}
              />
            </div>
            {hasFilters && (
              <button type="button" className={styles.clearBtn} onClick={clearFilters}>Limpiar filtros</button>
            )}
          </div>
          {budget > 0 && (
            <p className={styles.budgetHint}>Avisos de quienes pagarían ${budget.toLocaleString("en-US")} por un vehículo.</p>
          )}

          {loading ? (
            <p className={list.msg} role="status">Cargando avisos…</p>
          ) : result.error ? (
            <div className={list.msg} role="alert">
              <p>No pudimos cargar los avisos.</p>
              <button type="button" className={list.retryBtn} onClick={() => setReloadTick((t) => t + 1)}>Reintentar</button>
            </div>
          ) : result.items.length === 0 ? (
            <div className={list.msg}>
              <p>{hasFilters ? "No hay avisos con esos filtros." : "Todavía no hay avisos de compra."}</p>
              <Link to="/publicar/compro" className={styles.ctaInline}>Publicá lo que buscás</Link>
            </div>
          ) : (
            <>
              <div className={list.grid}>
                {result.items.map((w) => {
                  const wantedText = brandModelText(w);
                  return (
                    <article key={w.id} className={list.card}>
                      <Link to={wantedPath(w)} className={list.cardLink}>
                        <div className={list.imageWrap}>
                          <img src={w.imageUrl || NO_PHOTO} alt={w.title} loading="lazy" decoding="async" />
                          {isFeatured(w) && (
                            <span className={`${list.badge} ${styles.featured}`}><Sparkles size={12} /> Destacado</span>
                          )}
                        </div>
                        <div className={list.info}>
                          <span className={list.category}>Compra · {wantedCategoryLabel(w.vehicleCategory)}</span>
                          <h2 className={list.title}>{w.title}</h2>
                          <strong className={list.price}>{budgetText(w.budgetMin, w.budgetMax)}</strong>
                          <span className={list.seller}>
                            {[wantedText, conditionsText(w.conditions)].filter(Boolean).join(" · ")}
                          </span>
                          {w.city?.name && (
                            <span className={styles.place}><MapPin size={12} aria-hidden="true" /> {w.city.name}</span>
                          )}
                        </div>
                      </Link>
                    </article>
                  );
                })}
              </div>
              <Pagination currentPage={Math.min(page, result.totalPages)} totalPages={result.totalPages} onPageChange={setPage} />
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Compro;
