// Publicar, reactivar y destacar: mismas reglas para vehículos, productos y servicios.

import { api } from "./api";
import { ITEM_RESOURCE } from "./wompi";
import { PLAN_API } from "./pricing";

export const errorCode = (err) => err?.body?.code || null;

const MESSAGES = {
  PAYMENT_REQUIRED:           "Este plan requiere un pago. Elegí el plan y completá el pago con Wompi.",
  PAYMENT_NOT_APPROVED:       "Wompi todavía no aprobó el pago.",
  PAYMENT_AMOUNT_MISMATCH:    "El monto pagado no coincide con el precio vigente. Contactate con soporte.",
  PAYMENT_CURRENCY_MISMATCH:  "El pago no se hizo en dólares. Contactate con soporte.",
  PAYMENT_REFERENCE_MISMATCH: "La referencia del pago no coincide. Contactate con soporte.",
  PAYMENT_ITEM_MISMATCH:      "El pago corresponde a otra publicación o a otro usuario.",
  PAYMENT_ALREADY_USED:       "Ese pago ya se usó.",
  FREE_QUOTA_EXCEEDED:        "Ya usaste tu publicación gratuita de este año. Elegí el plan Básico o Premium.",
  PENDING_REVIEW:             "La publicación está en revisión. Te avisamos cuando el equipo la apruebe.",
  ALREADY_ACTIVE:             "La publicación ya está activa.",
  NO_PAYMENT_NEEDED:          "Esta publicación no necesita un pago nuevo: ya tiene un plan vigente.",
  WOMPI_ERROR:                "No pudimos conectarnos con Wompi. Intentá de nuevo en unos minutos.",
  PAYMENT_NOT_FOUND:          "No encontramos el pago. Si ya pagaste, contactate con soporte.",
  IDENTITY_LOCKED:            "Tu cuenta ya está verificada: para cambiar tus datos de identidad contactate con soporte.",
  INVALID_PLAN:               "El plan elegido no es válido.",
  INVALID_FEATURED_DAYS:      "La duración del destaque no es válida.",
  ACCOUNT_BLOCKED:            "Tu cuenta está bloqueada. Contactate con soporte.",
  VIDEO_LIMIT_EXCEEDED:       "El plan elegido no incluye videos (o tiene más de los permitidos). Borrá los videos o elegí el plan Premium.",
  VIDEO_TOO_LONG:             "Cada video puede durar hasta 60 segundos.",
  INVALID_VIDEO:              "El archivo no es un video válido (MP4, MOV o WEBM, hasta 50 MB).",
  INVALID_IMAGE:              "Una de las fotos está dañada o no tiene un formato válido. Cambiala por otra (JPG, PNG o WEBP).",
  UPLOAD_FAILED:              "No se pudieron subir las fotos. Intentá de nuevo en unos segundos.",
  VIDEO_UPLOAD_FAILED:        "No se pudo subir el video. Intentá de nuevo.",
};

export const apiErrorMessage = (err, fallback = "Ocurrió un error. Intentá de nuevo.") =>
  MESSAGES[errorCode(err)] || err?.message || fallback;

/**
 * POST /{recurso}/:id/publish.
 * - Publicación nueva (borrador o vencida): `plan` obligatorio y `transactionId` en los pagos.
 * - Pausada vigente o rechazada con plan pago: sin `plan`, no se vuelve a cobrar.
 * - `hash` y `monto` van tal cual vinieron en la URL de redirect de Wompi: con eso el
 *   backend ata la transacción al enlace de pago.
 * Devuelve `{ id, status, plan, expiresAt, … }`.
 */
export const publishItem = async ({ itemType, itemId, plan, transactionId, reference, hash, monto }) => {
  const body = {};
  if (plan) body.plan = PLAN_API[plan] || plan;
  if (transactionId) body.transactionId = transactionId;
  if (reference) body.reference = reference;
  if (hash) body.hash = hash;
  if (monto) body.monto = monto;
  const res = await api.post(`/${ITEM_RESOURCE[itemType]}/${itemId}/publish`, body);
  return res?.data || {};
};

export const featureItem = async ({ itemType, itemId, days, transactionId, reference, hash, monto }) => {
  const body = { days, transactionId, reference };
  if (hash) body.hash = hash;
  if (monto) body.monto = monto;
  const res = await api.post(`/${ITEM_RESOURCE[itemType]}/${itemId}/feature`, body);
  return res?.data || {};
};

// Repuesto o accesorio según la raíz del árbol de categorías: Repuestos (id 1) o Accesorios (id 2)
const ACCESORIOS_ROOT_ID = 2;
export const productItemType = (product) => {
  const cat = product?.category;
  const rootId = cat?.parentId ?? cat?.parent?.id ?? (cat?.id <= ACCESORIOS_ROOT_ID ? cat?.id : null);
  if (rootId != null) return Number(rootId) === ACCESORIOS_ROOT_ID ? "accesorio" : "repuesto";
  const names = [product?.category?.name, product?.category?.slug, product?.category?.parent?.name, product?.category?.parent?.slug]
    .filter(Boolean).join(" ").toLowerCase();
  return names.includes("accesorio") ? "accesorio" : "repuesto";
};
