// Estados que no se cambian con los botones Activo / Pausado / Vendido
export const OTHER_STATUS = {
  PENDING:  { label: "Pendiente de aprobación", color: "#d97706", hint: "El equipo la revisa antes de publicarla. Podés seguir editando los datos." },
  DRAFT:    { label: "Borrador",  color: "#6b7280", hint: "Para publicarla, elegí un plan desde tu panel." },
  REJECTED: { label: "Rechazada", color: "#dc2626", hint: "Revisá el motivo en tu panel y corregí los datos." },
  EXPIRED:  { label: "Vencida",   color: "#6b7280", hint: "Volvé a publicarla desde tu panel eligiendo un plan." },
};
