// Definiciones de atributos dinámicos (GET /catalog/attribute-definitions).
// El back tiene una definición por categoría (ej. "Combustible" de AUTO id 1,
// de CAMIONETA id 11), así que hay que elegir la de la categoría del vehículo.
// Si el catálogo no trae `category` (versión vieja), se usa la primera que coincide.
export const findAttrDef = (defs, match, category) => {
  const byName = (defs || []).filter((d) => d.name?.toLowerCase().includes(match));
  if (!byName.some((d) => d.category)) return byName[0] || null;
  return byName.find((d) => d.category === category) || null;
};
