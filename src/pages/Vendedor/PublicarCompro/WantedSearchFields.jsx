import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { catalogCache } from "../../../lib/catalogCache";
import { VEHICLE_CATEGORIES } from "../../../lib/categories";
import { WANTED_CONDITIONS } from "../../../lib/wanted";
import fieldStyles from "../PublicarRepuesto/steps/DatosRepuesto/DatosRepuestoStep.module.css";
import own from "./PublicarCompro.module.css";

const CONDITION_HINTS = { NEW: "0 km, de agencia", USED: "Con uso, en buen estado", DAMAGED: "Para reparar o repuestos" };

/**
 * Campos de "qué busca": condiciones, marca/modelo opcionales, años y presupuesto.
 * `form` usa: vehicleCategory, conditions[], brandId, modelId, yearMin, yearMax,
 * budgetMode ("hasta" | "rango"), budgetMin, budgetMax. `set(name, value)` cambia un campo.
 */
const WantedSearchFields = ({ form, set, errors = {}, showCategory = false }) => {
  const [brands, setBrands] = useState([]);
  const [modelsState, setModelsState] = useState({ brandId: null, list: [] });

  useEffect(() => {
    let ignore = false;
    catalogCache.get("/catalog/brands")
      .then((data) => { if (!ignore) setBrands(data || []); })
      .catch(() => { if (!ignore) setBrands([]); });
    return () => { ignore = true; };
  }, []);

  const brandId = form.brandId ? String(form.brandId) : "";
  useEffect(() => {
    if (!brandId) return;
    let ignore = false;
    catalogCache.get(`/catalog/brands/${brandId}/models`)
      .then((data) => { if (!ignore) setModelsState({ brandId, list: data || [] }); })
      .catch(() => { if (!ignore) setModelsState({ brandId, list: [] }); });
    return () => { ignore = true; };
  }, [brandId]);

  // Solo marcas del catálogo (el backend valida brandId/modelId) de la categoría elegida
  const brandOptions = useMemo(() => brands
    .filter((b) => !b.category || b.category === form.vehicleCategory || String(b.id) === brandId)
    .sort((a, b) => a.name.localeCompare(b.name)), [brands, form.vehicleCategory, brandId]);
  const modelsReady = !!brandId && modelsState.brandId === brandId;
  const models = modelsReady ? modelsState.list : [];

  const toggleCondition = (value) => {
    const list = form.conditions || [];
    set("conditions", list.includes(value) ? list.filter((c) => c !== value) : [...list, value]);
  };

  const onChange = (e) => set(e.target.name, e.target.value);

  return (
    <div className={fieldStyles.formGrid}>
      {showCategory && (
        <div className={`${fieldStyles.field} ${fieldStyles.fullWidth}`}>
          <label htmlFor="wanted-cat">Tipo de vehículo <span>*</span></label>
          <select
            id="wanted-cat"
            name="vehicleCategory"
            value={form.vehicleCategory}
            onChange={(e) => { set("vehicleCategory", e.target.value); set("brandId", ""); set("modelId", ""); set("brandName", ""); set("modelName", ""); }}
          >
            {VEHICLE_CATEGORIES.map((c) => <option key={c.api} value={c.api}>{c.label}</option>)}
          </select>
        </div>
      )}

      <fieldset className={`${fieldStyles.field} ${fieldStyles.fullWidth} ${own.fieldset}`}>
        <legend className={own.legend}>¿En qué condición lo buscás? <span>*</span></legend>
        <p className={own.hint}>Podés elegir más de una.</p>
        <div className={fieldStyles.conditionGrid}>
          {WANTED_CONDITIONS.map((c) => {
            const active = (form.conditions || []).includes(c.value);
            return (
              <button
                key={c.value}
                type="button"
                role="checkbox"
                aria-checked={active}
                className={`${fieldStyles.conditionCard} ${active ? fieldStyles.conditionActive : ""}`}
                onClick={() => toggleCondition(c.value)}
              >
                <span className={fieldStyles.conditionIcon}><Check size={18} /></span>
                <span className={fieldStyles.conditionContent}>
                  <strong>{c.label}</strong>
                  <small>{CONDITION_HINTS[c.value]}</small>
                </span>
              </button>
            );
          })}
        </div>
        {errors.conditions && <p className={own.fieldError}>{errors.conditions}</p>}
      </fieldset>

      <div className={fieldStyles.field}>
        <label htmlFor="wanted-brand">Marca <small className={own.optional}>· opcional</small></label>
        <select
          id="wanted-brand"
          value={brandId}
          onChange={(e) => {
            const b = brandOptions.find((o) => String(o.id) === e.target.value);
            set("brandId", e.target.value); set("brandName", b?.name || "");
            set("modelId", ""); set("modelName", "");
          }}
        >
          <option value="">Cualquier marca</option>
          {brandOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <div className={fieldStyles.field}>
        <label htmlFor="wanted-model">Modelo <small className={own.optional}>· opcional</small></label>
        <select
          id="wanted-model"
          name="modelId"
          value={form.modelId ? String(form.modelId) : ""}
          onChange={(e) => {
            const m = models.find((o) => String(o.id) === e.target.value);
            set("modelId", e.target.value); set("modelName", m?.name || "");
          }}
          disabled={!brandId || !modelsReady}
        >
          <option value="">
            {!brandId ? "Elegí primero la marca" : !modelsReady ? "Cargando modelos…" : "Cualquier modelo"}
          </option>
          {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>

      <div className={fieldStyles.field}>
        <label htmlFor="wanted-ymin">Año desde <small className={own.optional}>· opcional</small></label>
        <input id="wanted-ymin" name="yearMin" inputMode="numeric" maxLength={4} value={form.yearMin} onChange={onChange} placeholder="Ej: 2015" />
        {errors.yearMin && <p className={own.fieldError}>{errors.yearMin}</p>}
      </div>

      <div className={fieldStyles.field}>
        <label htmlFor="wanted-ymax">Año hasta <small className={own.optional}>· opcional</small></label>
        <input id="wanted-ymax" name="yearMax" inputMode="numeric" maxLength={4} value={form.yearMax} onChange={onChange} placeholder="Ej: 2022" />
        {errors.yearMax && <p className={own.fieldError}>{errors.yearMax}</p>}
      </div>

      <fieldset className={`${fieldStyles.field} ${fieldStyles.fullWidth} ${own.fieldset}`}>
        <legend className={own.legend}>¿Cuánto querés pagar? <span>*</span></legend>
        <div className={own.segmented} role="radiogroup" aria-label="Tipo de presupuesto">
          {[["hasta", "Hasta un monto"], ["rango", "Entre dos montos"]].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={form.budgetMode === value}
              className={`${own.segment} ${form.budgetMode === value ? own.segmentActive : ""}`}
              onClick={() => set("budgetMode", value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={own.budgetRow}>
          {form.budgetMode === "rango" && (
            <div className={own.money}>
              <span>$</span>
              <input name="budgetMin" inputMode="decimal" aria-label="Monto mínimo (USD)" value={form.budgetMin} onChange={onChange} placeholder="Mínimo, ej: 5,000" />
            </div>
          )}
          <div className={own.money}>
            <span>$</span>
            <input name="budgetMax" inputMode="decimal" aria-label="Monto máximo (USD)" value={form.budgetMax} onChange={onChange} placeholder={form.budgetMode === "rango" ? "Máximo, ej: 9,000" : "Ej: 8,000"} />
          </div>
        </div>
        {(errors.budgetMin || errors.budgetMax) && (
          <p className={own.fieldError}>{errors.budgetMax || errors.budgetMin}</p>
        )}
      </fieldset>
    </div>
  );
};

export default WantedSearchFields;
