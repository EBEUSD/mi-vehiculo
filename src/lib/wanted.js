// "Compro vehículo": avisos de quien busca comprar (recurso /wanted del backend).

import { formatUSD, parseMoney } from "./money";
import { labelForApiCategory } from "./categories";
import { normalizeSvPhone } from "./phone";

export const WANTED_CONDITIONS = [
  { value: "NEW",     label: "Nuevo" },
  { value: "USED",    label: "Usado" },
  { value: "DAMAGED", label: "Chocado" },
];

export const conditionLabel = (v) => WANTED_CONDITIONS.find((c) => c.value === v)?.label || v;
export const conditionsText = (list) => (list || []).map(conditionLabel).join(" · ");

// budgetMin/budgetMax llegan como string. budgetMin 0 = "hasta X"
export const budgetText = (min, max) => {
  const lo = parseMoney(min) || 0;
  const hi = parseMoney(max) || 0;
  if (!hi) return "A convenir";
  if (lo <= 0) return `Hasta ${formatUSD(hi)}`;
  if (lo === hi) return formatUSD(hi);
  return `${formatUSD(lo)} – ${formatUSD(hi)}`;
};

export const yearsText = (yearMin, yearMax) => {
  if (yearMin && yearMax) return yearMin === yearMax ? String(yearMin) : `${yearMin} – ${yearMax}`;
  if (yearMin) return `Desde ${yearMin}`;
  if (yearMax) return `Hasta ${yearMax}`;
  return "";
};

// "Toyota Hilux" / "Toyota" / "" según lo que haya pedido
export const brandModelText = (w) => [w?.brand?.name, w?.model?.name].filter(Boolean).join(" ");

export const wantedCategoryLabel = (api) => labelForApiCategory(api);

export const wantedPath = (w) => `/compro/${w.id}`;

const CURRENT_YEAR = new Date().getFullYear();
const validYear = (y) => {
  const n = Number(y);
  return Number.isInteger(n) && n >= 1900 && n <= CURRENT_YEAR + 1;
};

/**
 * Valida los campos del aviso (formulario con nombres en español).
 * Devuelve { campo: mensaje } con los errores encontrados.
 */
export const validateWanted = (f, { only } = {}) => {
  const errs = {};
  const check = (group) => !only || only.includes(group);

  if (check("busqueda")) {
    if (!f.vehicleCategory) errs.vehicleCategory = "Elegí el tipo de vehículo.";
    if (!f.conditions?.length) errs.conditions = "Elegí al menos una condición (nuevo, usado o chocado).";
    const max = parseMoney(f.budgetMax);
    const min = f.budgetMode === "rango" ? parseMoney(f.budgetMin) : 0;
    if (!max || max <= 0) errs.budgetMax = "Ingresá cuánto querés pagar como máximo.";
    else if (f.budgetMode === "rango" && (min === null || min < 0)) errs.budgetMin = "Ingresá el monto mínimo.";
    else if (min > max) errs.budgetMin = "El mínimo no puede ser mayor al máximo.";
    if (f.yearMin && !validYear(f.yearMin)) errs.yearMin = "El año desde no es válido.";
    if (f.yearMax && !validYear(f.yearMax)) errs.yearMax = "El año hasta no es válido.";
    if (!errs.yearMin && !errs.yearMax && f.yearMin && f.yearMax && Number(f.yearMin) > Number(f.yearMax)) {
      errs.yearMin = "El año desde no puede ser mayor al año hasta.";
    }
  }
  if (check("aviso")) {
    if (!f.titulo?.trim()) errs.titulo = "Ingresá el título del aviso.";
    if (!f.descripcion?.trim()) errs.descripcion = "Escribí una descripción.";
  }
  if (check("contacto")) {
    if (!f.cityId) errs.cityId = "Seleccioná el municipio.";
  }
  return errs;
};

const numOrNull = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

// Formulario → body de POST/PATCH /wanted. `forPatch` manda null para borrar opcionales.
export const wantedPayload = (f, { forPatch = false } = {}) => {
  const empty = forPatch ? null : undefined;
  const brandId = numOrNull(f.brandId);
  return {
    title:           f.titulo.trim(),
    description:     f.descripcion.trim(),
    vehicleCategory: f.vehicleCategory,
    conditions:      f.conditions,
    budgetMin:       f.budgetMode === "rango" ? parseMoney(f.budgetMin) ?? 0 : 0,
    budgetMax:       parseMoney(f.budgetMax),
    cityId:          Number(f.cityId),
    brandId:         brandId ?? empty,
    // El modelo tiene que ser de la marca: sin marca, sin modelo
    modelId:         brandId ? (numOrNull(f.modelId) ?? empty) : empty,
    yearMin:         numOrNull(f.yearMin) ?? empty,
    yearMax:         numOrNull(f.yearMax) ?? empty,
    // Vacío: el backend usa el teléfono del perfil
    contactPhone:    f.whatsapp?.trim() ? normalizeSvPhone(f.whatsapp) : undefined,
    showWhatsapp:    f.mostrarWhatsapp !== "No",
  };
};
