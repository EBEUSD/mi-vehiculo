// Videos de vehículos: mismos límites que valida el backend (POST /vehicles/:id/videos).
// El tope por plan viene de GET /payments/pricing (maxVideos); plans.js es el respaldo.

export const MAX_VIDEO_MB = 50;
export const MAX_VIDEO_SECONDS = 60;
export const VALID_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
export const VIDEO_ACCEPT = [...VALID_VIDEO_TYPES, ".mp4", ".mov", ".webm"].join(",");

// Algunos navegadores no informan el tipo de los .mov: se acepta por extensión
const hasValidType = (file) =>
  VALID_VIDEO_TYPES.includes(file.type) || /\.(mp4|mov|webm)$/i.test(file.name || "");

// Duración leída del propio archivo; null si el navegador no la puede leer (la valida el backend)
const readDuration = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  const done = (value) => { URL.revokeObjectURL(url); resolve(value); };
  const timer = setTimeout(() => done(null), 8000);
  video.preload = "metadata";
  video.onloadedmetadata = () => { clearTimeout(timer); done(Number.isFinite(video.duration) ? video.duration : null); };
  video.onerror = () => { clearTimeout(timer); done(null); };
  video.src = url;
});

/** Devuelve "" si el archivo sirve, o el motivo por el que no. */
export const validateVideoFile = async (file) => {
  if (!hasValidType(file)) return "Solo se permiten videos MP4, MOV o WEBM.";
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `Cada video debe pesar menos de ${MAX_VIDEO_MB} MB.`;
  const seconds = await readDuration(file);
  if (seconds != null && seconds > MAX_VIDEO_SECONDS + 0.5) return `Cada video puede durar hasta ${MAX_VIDEO_SECONDS} segundos.`;
  return "";
};

// Respuesta del backend → { id, url }; tolera nombres de campo distintos
export const normalizeVideo = (v) => ({
  id:  v?.id ?? v?.publicId ?? null,
  url: v?.url || v?.secureUrl || v?.videoUrl || "",
});

export const normalizeVideoList = (res) => {
  const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.data?.videos || res?.videos || [];
  return list.map(normalizeVideo).filter((v) => v.url);
};

export const revokeVideoPreviews = (videos) => {
  (videos || []).forEach((v) => { if (v?.preview?.startsWith("blob:")) URL.revokeObjectURL(v.preview); });
};
