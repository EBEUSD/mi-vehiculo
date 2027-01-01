import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext";
import {
  LayoutDashboard, Users, Car, MessageCircle, LogOut,
  Search, Eye, Pause, Play, Trash2,
  UserCheck, UserX, CheckCircle, X, ShieldCheck, Phone, Mail, Calendar,
  DollarSign, TrendingUp, CreditCard, Award, Menu, Ban, AlertTriangle, BadgeCheck, XCircle,
} from "lucide-react";
import { api } from "../../../lib/api";
import { serviceTypeLabel } from "../../../lib/categories";
import { budgetText, conditionsText, wantedCategoryLabel } from "../../../lib/wanted";
import styles from "./AdminDashboard.module.css";

/* ── Badge helpers ──────────────────────────── */
const VEHICLE_STATUS = {
  ACTIVE:   { label: "Activo",     cls: "green"  },
  PENDING:  { label: "Pendiente",  cls: "yellow" },
  PAUSED:   { label: "Pausado",    cls: "yellow" },
  REJECTED: { label: "Rechazado",  cls: "red"    },
  SOLD:     { label: "Vendido",    cls: "gray"   },
  DELETED:  { label: "Eliminado",  cls: "gray"   },
  DRAFT:    { label: "Borrador",   cls: "gray"   },
  EXPIRED:  { label: "Vencido",    cls: "gray"   },
};

const DOC_LABEL = { DUI: "DUI", TARJETA_RESIDENCIA: "Tarjeta de residencia", PASAPORTE: "Pasaporte" };

// GET /admin/profiles trae los datos de identidad para verificar la cuenta
const mapProfile = (u) => ({
  ...u,
  fullName:  u.fullName ?? u.full_name ?? "",
  createdAt: u.createdAt ?? u.created_at,
  dui:       u.dui || (u.documentType === "DUI" ? u.documentNumber : "") || "",
  blocked:   !!u.blocked,
  verified:  !!u.verified,
});

const LEAD_STATUS = {
  NEW:         { label: "Nueva",      cls: "blue"   },
  CONTACTED:   { label: "Contactado", cls: "yellow" },
  NEGOTIATING: { label: "Negociando", cls: "yellow" },
  WON:         { label: "Ganada",     cls: "green"  },
  LOST:        { label: "Perdida",    cls: "gray"   },
};

const ROLE_MAP = {
  USER:   { label: "Usuario",  cls: "gray" },
  SELLER: { label: "Vendedor", cls: "blue" },
  ADMIN:  { label: "Admin",    cls: "red"  },
};

const vehicleBadge = (s) => VEHICLE_STATUS[s] || { label: s, cls: "gray" };
const leadBadge    = (s) => LEAD_STATUS[s]    || { label: s, cls: "gray" };
const roleBadge    = (r) => ROLE_MAP[r]        || { label: r, cls: "gray" };

const PAYMENT_STATUS = {
  APPROVED: { label: "Aprobado",  cls: "green"  },
  DECLINED: { label: "Rechazado", cls: "red"    },
  PENDING:  { label: "Sin completar", cls: "yellow" }, // checkout iniciado que no se terminó de pagar
  VOIDED:   { label: "Anulado",   cls: "gray"   },
  ERROR:    { label: "Error",     cls: "red"    },
};

const PLAN_LABEL = { GRATUITO: "Gratuito", BASICO: "Básico", PREMIUM: "Premium" };
const ITEM_LABEL = { vehicle: "Vehículo", product: "Producto", service: "Servicio", wanted: "Compro" };

// Un destaque viene con purpose "FEATURE", sin plan y con los días en featuredDays
const paymentPlanLabel = (p) =>
  p.purpose === "FEATURE"
    ? `Destacado${p.featuredDays ? ` ${p.featuredDays} ${p.featuredDays === 1 ? "día" : "días"}` : ""}`
    : PLAN_LABEL[p.plan] || p.plan || "—";
const paymentItem = (p) => ITEM_LABEL[String(p.itemType || "").toLowerCase()] || p.itemType || "—";

// Los períodos de facturación van en hora de El Salvador (UTC-6, sin horario de verano)
const SV_TZ = "America/El_Salvador";
const svDay = (d) => d.toLocaleDateString("en-CA", { timeZone: SV_TZ }); // "2026-12-31"

// La API solo trae los meses con pagos: se completan los últimos 12 (agrupa por mes en UTC)
const lastMonths = (rows) => {
  const byMonth = new Map(rows.map((m) => [m.month, Number(m.amountInCents) || 0]));
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7);
    return { month, amount: byMonth.get(month) || 0 };
  });
};

/* ── Nav ───────────────────────────────────── */
const NAV = [
  { id: "overview",      label: "Resumen",       icon: LayoutDashboard },
  { id: "usuarios",      label: "Usuarios",      icon: Users           },
  { id: "publicaciones", label: "Publicaciones", icon: Car             },
  { id: "leads",         label: "Consultas",     icon: MessageCircle   },
  { id: "facturacion",   label: "Facturación",   icon: DollarSign      },
];

/* ── User Drawer ────────────────────────────── */
function UserProfileDrawer({ user, onClose, onChangeRole, onBlock, onVerify, onDelete }) {
  const rb = roleBadge(user.role);
  const [saving, setSaving]               = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pubs, setPubs]                   = useState(null);
  const [actionError, setActionError]     = useState("");

  useEffect(() => {
    let ignore = false;
    api.get("/admin/vehicles?limit=200")
      .then((res) => {
        if (ignore) return;
        const list = (res.data || []).filter((v) => v.seller?.email === user.email);
        setPubs(list);
      })
      .catch(() => { if (!ignore) setPubs([]); });
    return () => { ignore = true; };
  }, [user.email]);

  // El rol se cambia por el backend, que valida en el servidor que quien llama es ADMIN
  const changeRole = async (role) => {
    if (saving) return;
    setSaving(true);
    setActionError("");
    try {
      await api.patch(`/admin/profiles/${user.id}/role`, { role });
      onChangeRole(user.id, role);
    } catch (err) {
      setActionError(err.message || "No se pudo cambiar el rol.");
    } finally { setSaving(false); }
  };

  // Al bloquear, el backend pausa las publicaciones activas del usuario
  const toggleBlock = async () => {
    if (saving) return;
    setSaving(true);
    setActionError("");
    try {
      const blocked = !user.blocked;
      await api.patch(`/admin/profiles/${user.id}/blocked`, { blocked });
      onBlock(user.id, blocked);
    } catch (err) {
      setActionError(err.message || "No se pudo actualizar el bloqueo.");
    } finally { setSaving(false); }
  };

  // Verificada: sus próximas publicaciones salen activas sin revisión y la identidad queda fija
  const toggleVerified = async () => {
    if (saving) return;
    setSaving(true);
    setActionError("");
    try {
      const verified = !user.verified;
      await api.patch(`/admin/profiles/${user.id}/verified`, { verified });
      onVerify(user.id, verified);
    } catch (err) {
      setActionError(err.message || "No se pudo actualizar la verificación.");
    } finally { setSaving(false); }
  };

  const deleteUser = async () => {
    if (saving) return;
    setSaving(true);
    setActionError("");
    try {
      await api.delete(`/admin/profiles/${user.id}`);
      onDelete(user.id);
      onClose();
    } catch (err) {
      setActionError(err.message || "No se pudo eliminar el usuario.");
    } finally { setSaving(false); }
  };

  return (
    <div className={styles.drawerOverlay} onClick={onClose}>
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>

        <div className={styles.drawerHead}>
          <h2 className={styles.drawerTitle}>Perfil de usuario</h2>
          <button className={styles.drawerClose} onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className={styles.drawerBody}>

          <div className={styles.drawerProfile}>
            <div className={styles.drawerAvatar} style={user.blocked ? { opacity: 0.5 } : {}}>
              {(user.fullName || user.email || "?").charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className={styles.drawerName}>{user.fullName || "—"}</h3>
              <div className={styles.drawerBadges}>
                <span className={styles.rolBadge}>{rb.label}</span>
                {user.role === "ADMIN" && (
                  <span className={`${styles.badge} ${styles.red}`}>
                    <ShieldCheck size={11} style={{ marginRight: 4 }} />Admin
                  </span>
                )}
                {user.blocked && (
                  <span className={`${styles.badge} ${styles.red}`}>
                    <Ban size={11} style={{ marginRight: 4 }} />Bloqueado
                  </span>
                )}
                {user.verified && (
                  <span className={`${styles.badge} ${styles.green}`}>
                    <BadgeCheck size={11} style={{ marginRight: 4 }} />Verificado
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className={styles.drawerSection}>
            <h4 className={styles.drawerSectionTitle}>Datos personales</h4>
            <div className={styles.drawerGrid}>
              <div className={styles.drawerField}>
                <span className={styles.drawerFieldLabel}><Mail size={11} /> Email</span>
                <span className={styles.drawerFieldValue}>{user.email}</span>
              </div>
              <div className={styles.drawerField}>
                <span className={styles.drawerFieldLabel}><Phone size={11} /> Teléfono</span>
                <span className={styles.drawerFieldValue}>{user.phone || "—"}</span>
              </div>
              <div className={styles.drawerField}>
                <span className={styles.drawerFieldLabel}><Calendar size={11} /> Registro</span>
                <span className={styles.drawerFieldValue}>
                  {new Date(user.createdAt).toLocaleDateString("es-SV")}
                </span>
              </div>
            </div>
          </div>

          {/* ── Identidad ── */}
          <div className={styles.drawerSection}>
            <h4 className={styles.drawerSectionTitle}>Identidad</h4>
            <div className={styles.drawerGrid}>
              <div className={styles.drawerField}>
                <span className={styles.drawerFieldLabel}>Tipo de cuenta</span>
                <span className={styles.drawerFieldValue}>
                  {user.accountType === "EMPRESA" ? "Empresa" : user.accountType === "PARTICULAR" ? "Particular" : "Sin completar"}
                </span>
              </div>
              {user.accountType === "EMPRESA" ? (
                <>
                  <div className={styles.drawerField}>
                    <span className={styles.drawerFieldLabel}>Razón social</span>
                    <span className={styles.drawerFieldValue}>{user.companyName || "—"}</span>
                  </div>
                  <div className={styles.drawerField}>
                    <span className={styles.drawerFieldLabel}>NRC</span>
                    <span className={styles.drawerFieldValue}>{user.nrc || "—"}</span>
                  </div>
                  <div className={styles.drawerField}>
                    <span className={styles.drawerFieldLabel}>Teléfono de la empresa</span>
                    <span className={styles.drawerFieldValue}>{user.companyPhone || "—"}</span>
                  </div>
                  <div className={styles.drawerField}>
                    <span className={styles.drawerFieldLabel}>Dirección</span>
                    <span className={styles.drawerFieldValue}>{user.companyAddress || "—"}</span>
                  </div>
                </>
              ) : (
                <div className={styles.drawerField}>
                  <span className={styles.drawerFieldLabel}>{DOC_LABEL[user.documentType] || "Documento"}</span>
                  <span className={styles.drawerFieldValue}>{user.documentNumber || user.dui || "—"}</span>
                </div>
              )}
              <div className={styles.drawerField}>
                <span className={styles.drawerFieldLabel}>NIT</span>
                <span className={styles.drawerFieldValue}>{user.nit || "—"}</span>
              </div>
              {user.verifiedAt && (
                <div className={styles.drawerField}>
                  <span className={styles.drawerFieldLabel}>Verificado el</span>
                  <span className={styles.drawerFieldValue}>{new Date(user.verifiedAt).toLocaleDateString("es-SV")}</span>
                </div>
              )}
            </div>
            <div className={styles.docActions} style={{ padding: "12px 16px 0" }}>
              <button
                className={`${styles.actionBtn} ${user.verified ? styles.danger : styles.success}`}
                onClick={toggleVerified}
                disabled={saving || (!user.verified && !user.accountType)}
                title={!user.verified && !user.accountType ? "El usuario todavía no cargó sus datos de identidad" : undefined}
              >
                {user.verified ? <><XCircle size={14} /> Quitar verificación</> : <><BadgeCheck size={14} /> Verificar identidad</>}
              </button>
            </div>
            <p style={{ margin: 0, padding: "8px 16px 14px", fontSize: "0.76rem", color: "#6b7280" }}>
              Con la cuenta verificada, sus publicaciones nuevas salen activas sin revisión y ya no puede cambiar sus datos de identidad.
            </p>
          </div>

          {/* ── Publicaciones ── */}
          <div className={styles.drawerSection}>
            <h4 className={styles.drawerSectionTitle}>
              Publicaciones {pubs !== null && <span style={{ fontWeight: 400, color: "#6b7280" }}>({pubs.length})</span>}
            </h4>
            {pubs === null && (
              <p style={{ color: "#9ca3af", fontSize: "0.82rem" }}>Cargando…</p>
            )}
            {pubs !== null && pubs.length === 0 && (
              <p style={{ color: "#9ca3af", fontSize: "0.82rem" }}>Sin publicaciones.</p>
            )}
            {pubs !== null && pubs.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {pubs.slice(0, 8).map((v) => {
                  const vs = VEHICLE_STATUS[v.status] || { label: v.status, cls: "grey" };
                  const titulo = v.title || `${v.brand?.name || ""} ${v.model?.name || ""} ${v.year || ""}`.trim();
                  const precio = v.price != null ? `$${Number(v.price).toLocaleString("en-US")}` : "—";
                  return (
                    <div key={v.id} style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: "0.5rem 0.625rem", background: "#f9fafb",
                      borderRadius: 8, gap: "0.5rem",
                    }}>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: "0.82rem", fontWeight: 600, color: "#111827",
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 200 }}>
                          {titulo || "Sin título"}
                        </p>
                        <p style={{ margin: 0, fontSize: "0.75rem", color: "#6b7280" }}>{precio}</p>
                      </div>
                      <span className={`${styles.badge} ${styles[vs.cls]}`} style={{ flexShrink: 0, fontSize: "0.72rem" }}>
                        {vs.label}
                      </span>
                    </div>
                  );
                })}
                {pubs.length > 8 && (
                  <p style={{ margin: 0, fontSize: "0.78rem", color: "#6b7280", textAlign: "center" }}>
                    +{pubs.length - 8} más
                  </p>
                )}
              </div>
            )}
          </div>

          {actionError && (
            <p role="alert" style={{ margin: "0 0 0.75rem", padding: "0.6rem 0.8rem", borderRadius: 8, background: "#fef2f2", color: "#b91c1c", fontSize: "0.82rem" }}>
              {actionError}
            </p>
          )}

          <div className={styles.drawerSection}>
            <h4 className={styles.drawerSectionTitle}>Cambiar rol</h4>
            <div className={styles.docActions}>
              {user.role !== "SELLER" && (
                <button className={`${styles.actionBtn} ${styles.success}`} onClick={() => changeRole("SELLER")} disabled={saving}>
                  <UserCheck size={14} /> Hacer vendedor
                </button>
              )}
              {user.role !== "USER" && user.role !== "ADMIN" && (
                <button className={`${styles.actionBtn} ${styles.danger}`} onClick={() => changeRole("USER")} disabled={saving}>
                  <UserX size={14} /> Degradar a usuario
                </button>
              )}
              {user.role === "ADMIN" && (
                <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>Los roles de admin no se modifican desde el panel.</p>
              )}
            </div>
          </div>

          {/* ── Zona de peligro ── */}
          <div style={{ margin: "1rem 0 0", border: "1.5px solid #fca5a5", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ background: "#fef2f2", padding: "0.6rem 1rem", display: "flex", alignItems: "center", gap: 6 }}>
              <AlertTriangle size={14} color="#dc2626" />
              <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#dc2626", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Zona de peligro
              </span>
            </div>
            <div style={{ padding: "0.875rem 1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>

              {/* Bloquear / Desbloquear */}
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.75rem" }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: "0.85rem", color: "#111827" }}>
                    {user.blocked ? "Desbloquear cuenta" : "Bloquear acceso"}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.78rem", color: "#6b7280" }}>
                    {user.blocked
                      ? "Restaura el acceso del usuario a la plataforma."
                      : "Impide que el usuario inicie sesión y pausa sus publicaciones activas. Reversible."}
                  </p>
                </div>
                <button
                  onClick={toggleBlock}
                  disabled={saving || user.role === "ADMIN"}
                  style={{
                    flexShrink: 0,
                    display: "flex", alignItems: "center", gap: 5,
                    padding: "0.4rem 0.875rem",
                    background: user.blocked ? "#f0fdf4" : "#fff7ed",
                    color: user.blocked ? "#16a34a" : "#c2410c",
                    border: `1.5px solid ${user.blocked ? "#86efac" : "#fed7aa"}`,
                    borderRadius: 7, fontWeight: 600, fontSize: "0.82rem",
                    cursor: "pointer", whiteSpace: "nowrap",
                    opacity: (saving || user.role === "ADMIN") ? 0.5 : 1,
                  }}
                >
                  <Ban size={13} />
                  {user.blocked ? "Desbloquear" : "Bloquear"}
                </button>
              </div>

              <div style={{ height: 1, background: "#fecaca" }} />

              {/* Eliminar */}
              {!confirmDelete ? (
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.75rem" }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: "0.85rem", color: "#111827" }}>Eliminar cuenta</p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.78rem", color: "#6b7280" }}>
                      Borra al usuario y todas sus publicaciones. No se puede deshacer.
                    </p>
                  </div>
                  <button
                    onClick={() => setConfirmDelete(true)}
                    disabled={saving || user.role === "ADMIN"}
                    style={{
                      flexShrink: 0,
                      display: "flex", alignItems: "center", gap: 5,
                      padding: "0.4rem 0.875rem",
                      background: "#fef2f2", color: "#dc2626",
                      border: "1.5px solid #fca5a5",
                      borderRadius: 7, fontWeight: 600, fontSize: "0.82rem",
                      cursor: "pointer", whiteSpace: "nowrap",
                      opacity: (saving || user.role === "ADMIN") ? 0.5 : 1,
                    }}
                  >
                    <Trash2 size={13} /> Eliminar
                  </button>
                </div>
              ) : (
                <div style={{ background: "#fff1f2", borderRadius: 8, padding: "0.875rem" }}>
                  <p style={{ margin: "0 0 0.625rem", fontSize: "0.85rem", color: "#991b1b", fontWeight: 600 }}>
                    ¿Eliminar a <em>{user.fullName || user.email}</em>?
                  </p>
                  <p style={{ margin: "0 0 0.75rem", fontSize: "0.8rem", color: "#b91c1c" }}>
                    Esta acción es permanente. El usuario perderá acceso inmediatamente y no podrá recuperar su cuenta.
                  </p>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button
                      onClick={deleteUser}
                      disabled={saving}
                      style={{
                        flex: 1, padding: "0.5rem", background: "#dc2626", color: "#fff",
                        border: "none", borderRadius: 7, fontWeight: 700, fontSize: "0.85rem",
                        cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                      }}
                    >
                      <Trash2 size={14} /> {saving ? "Eliminando…" : "Sí, eliminar definitivamente"}
                    </button>
                    <button
                      onClick={() => setConfirmDelete(false)}
                      style={{
                        padding: "0.5rem 0.875rem", background: "#fff", color: "#374151",
                        border: "1.5px solid #d1d5db", borderRadius: 7, fontWeight: 600,
                        fontSize: "0.85rem", cursor: "pointer",
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>

        <div className={styles.drawerFooter}>
          <button className={styles.drawerCancelBtn} onClick={onClose}>Cerrar</button>
        </div>

      </div>
    </div>
  );
}

/* ── Overview ───────────────────────────────── */
function Overview() {
  const [stats, setStats]       = useState(null);
  const [userCount, setUserCount] = useState(null);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    const fetchStats = api.get("/admin/stats").then((res) => setStats(res.data)).catch(() => {});
    const fetchUsers = api.get("/admin/profiles?limit=1")
      .then((res) => setUserCount(res.meta?.total ?? (res.data || []).length)).catch(() => {});
    Promise.allSettled([fetchStats, fetchUsers]).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <p style={{ padding: "2rem", color: "#6b7280", textAlign: "center" }}>
        Cargando métricas…
      </p>
    );
  }

  const cards = [
    { label: "Usuarios registrados",  value: userCount                 ?? 0, icon: Users,         color: "blue"   },
    { label: "Publicaciones activas", value: stats?.vehicles?.active   ?? 0, icon: Car,           color: "green"  },
    { label: "En revisión",           value: (stats?.vehicles?.pending ?? 0) + (stats?.products?.pending ?? 0) + (stats?.services?.pending ?? 0) + (stats?.wanted?.pending ?? 0), icon: CheckCircle, color: "yellow" },
    { label: "Consultas recibidas",   value: stats?.leads?.total       ?? 0, icon: MessageCircle, color: "purple" },
  ];

  return (
    <>
      <div className={styles.statsGrid}>
        {cards.map((s) => {
          const Icon = s.icon;
          return (
            <article key={s.label} className={`${styles.statCard} ${styles[s.color]}`}>
              <div className={styles.statIconWrap}><Icon size={22} /></div>
              <div>
                <strong>{s.value.toLocaleString("en-US")}</strong>
                <span>{s.label}</span>
              </div>
            </article>
          );
        })}
      </div>

      {stats && (
        <div className={styles.twoCol}>
          <div className={styles.panel}>
            <div className={styles.panelHead}><h2>Vistas de publicaciones</h2></div>
            <div style={{ padding: "1.5rem" }}>
              <strong style={{ fontSize: "2rem", display: "block" }}>
                {(stats.views?.total ?? 0).toLocaleString("en-US")}
              </strong>
              <p style={{ color: "#6b7280", marginTop: "0.25rem" }}>vistas acumuladas</p>
            </div>
          </div>
          <div className={styles.panel}>
            <div className={styles.panelHead}><h2>Clicks en WhatsApp</h2></div>
            <div style={{ padding: "1.5rem" }}>
              <strong style={{ fontSize: "2rem", display: "block" }}>
                {(stats.whatsappClicks?.total ?? 0).toLocaleString("en-US")}
              </strong>
              <p style={{ color: "#6b7280", marginTop: "0.25rem" }}>
                de {(stats.vehicles?.total ?? 0).toLocaleString("en-US")} publicaciones totales
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ── ViewUsuarios ───────────────────────────── */
function ViewUsuarios({ onViewProfile, refreshKey }) {
  const [profiles, setProfiles] = useState([]);
  const [search, setSearch]     = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  // "" | "unverified" | "verified" | "blocked"
  const [stateFilter, setStateFilter] = useState("");
  const [loadedKey, setLoadedKey] = useState(null);
  const [loadError, setLoadError] = useState("");
  const queryKey = `${roleFilter}|${stateFilter}|${refreshKey}`;
  const loading  = loadedKey !== queryKey;

  useEffect(() => {
    const params = new URLSearchParams({ limit: "200" });
    if (roleFilter) params.set("role", roleFilter);
    if (stateFilter === "unverified") params.set("verified", "false");
    if (stateFilter === "verified") params.set("verified", "true");
    if (stateFilter === "blocked") params.set("blocked", "true");
    let ignore = false;
    api.get(`/admin/profiles?${params}`)
      .then((res) => { if (!ignore) { setProfiles((res.data || []).map(mapProfile)); setLoadError(""); } })
      .catch((err) => { if (!ignore) setLoadError(err?.message || "No se pudieron cargar los usuarios."); })
      .finally(() => { if (!ignore) setLoadedKey(queryKey); });
    return () => { ignore = true; };
  }, [roleFilter, stateFilter, refreshKey, queryKey]);

  const filtered = profiles.filter((u) => {
    const q = search.toLowerCase();
    return !q || (u.fullName || "").toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h2>Usuarios <span className={styles.count}>{profiles.length}</span></h2>
        <div className={styles.controls}>
          <div className={styles.searchBox}>
            <Search size={15} />
            <input
              placeholder="Buscar por nombre o email…"
              aria-label="Buscar usuarios"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className={styles.select}
            value={roleFilter}
            aria-label="Filtrar por rol"
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="SELLER">Vendedores</option>
            <option value="USER">Usuarios</option>
            <option value="ADMIN">Admins</option>
          </select>
          <select
            className={styles.select}
            value={stateFilter}
            aria-label="Filtrar por estado"
            onChange={(e) => setStateFilter(e.target.value)}
          >
            <option value="">Cualquier estado</option>
            <option value="unverified">Sin verificar</option>
            <option value="verified">Verificados</option>
            <option value="blocked">Bloqueados</option>
          </select>
        </div>
      </div>

      {loading ? (
        <p style={{ padding: "2rem", color: "#6b7280", textAlign: "center" }}>Cargando usuarios…</p>
      ) : loadError ? (
        <p className={styles.empty} role="alert">{loadError}</p>
      ) : filtered.length === 0 ? (
        <p className={styles.empty}>Sin resultados</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 1, background: "#f3f4f6" }}>
          {filtered.map((u) => {
            const rb = roleBadge(u.role);
            const initials = (u.fullName || u.email || "?").charAt(0).toUpperCase();
            const fecha = u.createdAt ? new Date(u.createdAt).toLocaleDateString("es-SV", { day: "numeric", month: "short", year: "numeric" }) : "—";
            return (
              <div
                key={u.id}
                style={{
                  display: "flex", alignItems: "center", gap: "1rem",
                  background: u.blocked ? "#fef9f9" : "#fff",
                  padding: "0.875rem 1.25rem",
                  borderLeft: u.blocked ? "3px solid #fca5a5" : "3px solid transparent",
                  transition: "background 0.15s",
                }}
              >
                {/* Avatar */}
                <div style={{
                  flexShrink: 0, width: 40, height: 40, borderRadius: "50%",
                  background: u.blocked ? "#fee2e2" : "#dbeafe",
                  color: u.blocked ? "#dc2626" : "#1e40af",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 700, fontSize: "1rem",
                }}>
                  {initials}
                </div>

                {/* Nombre + email */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "0.9rem", color: "#111827" }}>{u.fullName || "Sin nombre"}</strong>
                    <span className={styles.rolBadge} style={{ fontSize: "0.72rem", padding: "2px 8px" }}>{rb.label}</span>
                    {u.blocked && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: "#fef2f2", color: "#dc2626", border: "1px solid #fca5a5", borderRadius: 20, padding: "2px 8px", fontSize: "0.72rem", fontWeight: 600 }}>
                        <Ban size={10} /> Bloqueado
                      </span>
                    )}
                    {u.verified && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", borderRadius: 20, padding: "2px 8px", fontSize: "0.72rem", fontWeight: 600 }}>
                        <BadgeCheck size={10} /> Verificado
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "1rem", marginTop: 3, flexWrap: "wrap" }}>
                    <span style={{ fontSize: "0.8rem", color: "#6b7280", overflowWrap: "anywhere", minWidth: 0 }}>{u.email}</span>
                    {u.dui && <span style={{ fontSize: "0.8rem", color: "#9ca3af" }}>DUI: {u.dui}</span>}
                    <span style={{ fontSize: "0.8rem", color: "#9ca3af" }}>Desde {fecha}</span>
                  </div>
                </div>

                {/* Acción */}
                <button
                  onClick={() => onViewProfile(u)}
                  style={{
                    flexShrink: 0, display: "flex", alignItems: "center", gap: 5,
                    padding: "0.4rem 0.875rem", background: "#f9fafb",
                    border: "1.5px solid #e5e7eb", borderRadius: 8,
                    fontWeight: 600, fontSize: "0.8rem", color: "#374151",
                    cursor: "pointer",
                  }}
                >
                  <Eye size={14} /> Ver perfil
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── ViewPublicaciones ──────────────────────── */
const PUB_KINDS = [
  { id: "vehicles", label: "Vehículos" },
  { id: "products", label: "Repuestos y accesorios" },
  { id: "services", label: "Servicios" },
  { id: "wanted", label: "Compro vehículo" },
];

const pubTitle = (kind, v) => kind === "vehicles"
  ? v.title || `${v.brand?.name || ""} ${v.model?.name || ""} ${v.year || ""}`.trim()
  : v.title || "Sin título";

function ViewPublicaciones() {
  const [kind, setKind]             = useState("vehicles");
  const [vehicles, setVehicles]     = useState([]);
  const [search, setSearch]         = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loadedKey, setLoadedKey]   = useState(null);
  const [actionError, setActionError] = useState("");
  const queryKey = `${kind}|${statusFilter}`;
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    const params = statusFilter ? `?status=${statusFilter}&limit=100` : "?limit=100";
    let ignore = false;
    api.get(`/admin/${kind}${params}`)
      .then((res) => { if (!ignore) { setVehicles(res.data || []); setActionError(""); } })
      .catch((err) => { if (!ignore) { setVehicles([]); setActionError(err?.message || "No se pudieron cargar las publicaciones."); } })
      .finally(() => { if (!ignore) setLoadedKey(queryKey); });
    return () => { ignore = true; };
  }, [kind, statusFilter, queryKey]);

  // ACTIVE sobre una pendiente la aprueba y arranca el vencimiento del plan
  const changeStatus = async (id, status, extra = {}) => {
    setActionError("");
    try {
      await api.patch(`/admin/${kind}/${id}/status`, { status, ...extra });
      setVehicles((prev) => prev.map((v) => v.id === id ? { ...v, status, ...extra } : v));
    } catch (err) {
      setActionError(err?.message || "No se pudo cambiar el estado.");
    }
  };

  // El motivo le llega al vendedor (moderationNotes)
  const reject = (id) => {
    const notes = window.prompt("Motivo del rechazo (lo ve el vendedor):");
    if (notes === null) return;
    if (!notes.trim()) { setActionError("Escribí un motivo para rechazar la publicación."); return; }
    changeStatus(id, "REJECTED", { notes: notes.trim() });
  };

  const filtered = vehicles.filter((v) => {
    const q = search.toLowerCase();
    return (
      !q ||
      pubTitle(kind, v).toLowerCase().includes(q) ||
      (v.seller?.fullName || "").toLowerCase().includes(q) ||
      (v.seller?.email || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h2>Publicaciones <span className={styles.count}>{vehicles.length}</span></h2>
        <div className={styles.controls}>
          <div className={styles.searchBox}>
            <Search size={15} />
            <input
              placeholder="Buscar publicación o vendedor…"
              aria-label="Buscar publicaciones"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className={styles.select}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            aria-label="Tipo de publicación"
          >
            {PUB_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <select
            className={styles.select}
            value={statusFilter}
            aria-label="Filtrar por estado de la publicación"
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="ACTIVE">Activos</option>
            <option value="PENDING">Pendientes</option>
            <option value="PAUSED">Pausados</option>
            <option value="REJECTED">Rechazados</option>
            <option value="EXPIRED">Vencidos</option>
            {(kind === "vehicles" || kind === "products") && <option value="SOLD">Vendidos</option>}
          </select>
        </div>
      </div>

      {actionError && <p role="alert" style={{ margin: "0 1.25rem 0.75rem", color: "#b91c1c", fontSize: "0.85rem" }}>{actionError}</p>}

      {loading ? (
        <p style={{ padding: "2rem", color: "#6b7280", textAlign: "center" }}>Cargando publicaciones…</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{kind === "vehicles" ? "Vehículo" : "Publicación"}</th><th>Vendedor</th><th>Precio</th><th>Vistas</th><th>Estado</th><th>Fecha</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => {
                const b     = vehicleBadge(v.status);
                const price = kind === "wanted"
                  ? budgetText(v.budgetMin, v.budgetMax)
                  : v.price ? `$${Number(v.price).toLocaleString("en-US")}` : "—";
                return (
                  <tr key={v.id}>
                    <td>
                      <span className={styles.vehicleCell}>{pubTitle(kind, v)}</span>
                      {kind === "services" && v.serviceType && <span className={styles.muted} style={{ display: "block", fontSize: "0.75rem" }}>{serviceTypeLabel(v.serviceType)}</span>}
                      {kind === "wanted" && <span className={styles.muted} style={{ display: "block", fontSize: "0.75rem" }}>{wantedCategoryLabel(v.vehicleCategory)} · {conditionsText(v.conditions)}</span>}
                      {kind === "products" && v.category?.name && <span className={styles.muted} style={{ display: "block", fontSize: "0.75rem" }}>{v.category.name}</span>}
                    </td>
                    <td className={styles.muted}>{v.seller?.fullName || v.seller?.email || "—"}</td>
                    <td className={styles.price}>{price}</td>
                    <td className={styles.muted}>
                      <Eye size={13} style={{ marginRight: 4 }} />{v._count?.vehicleViews ?? v.views ?? 0}
                    </td>
                    <td><span className={`${styles.badge} ${styles[b.cls]}`}>{b.label}</span></td>
                    <td className={styles.muted}>{new Date(v.createdAt).toLocaleDateString("es-SV")}</td>
                    <td>
                      <div className={styles.rowActions}>
                        {v.status === "PENDING" && (
                          <button
                            className={`${styles.actionBtn} ${styles.success}`}
                            onClick={() => changeStatus(v.id, "ACTIVE")}
                            title="Aprobar"
                          >
                            <CheckCircle size={14} /> Aprobar
                          </button>
                        )}
                        {v.status === "PENDING" && (
                          <button
                            className={`${styles.actionBtn} ${styles.danger}`}
                            onClick={() => reject(v.id)}
                            title="Rechazar"
                          >
                            <XCircle size={14} /> Rechazar
                          </button>
                        )}
                        {v.status === "ACTIVE" && (
                          <button
                            className={styles.iconAction}
                            onClick={() => changeStatus(v.id, "PAUSED")}
                            title="Pausar"
                          >
                            <Pause size={14} />
                          </button>
                        )}
                        {v.status === "PAUSED" && (
                          <button
                            className={styles.iconAction}
                            onClick={() => changeStatus(v.id, "ACTIVE")}
                            title="Reactivar"
                          >
                            <Play size={14} />
                          </button>
                        )}
                        {v.status !== "DELETED" && v.status !== "SOLD" && (
                          <button
                            className={`${styles.iconAction} ${styles.iconDanger}`}
                            onClick={() => {
                              if (window.confirm(`¿Eliminar "${pubTitle(kind, v)}"? Esta acción no se puede deshacer.`)) changeStatus(v.id, "DELETED");
                            }}
                            title="Eliminar"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className={styles.empty}>Sin resultados</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── ViewLeads ──────────────────────────────── */
function ViewLeads() {
  const [leads, setLeads]     = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/admin/leads?limit=100")
      .then((res) => setLeads(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/leads/${id}/status`, { status });
      setLeads((prev) => prev.map((l) => l.id === id ? { ...l, status } : l));
    } catch { /* ignore */ }
  };

  const newCount = leads.filter((l) => l.status === "NEW").length;

  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h2>Consultas <span className={styles.count}>{leads.length}</span></h2>
        {newCount > 0 && <span className={styles.unreadChip}>{newCount} nuevas</span>}
      </div>

      {loading ? (
        <p style={{ padding: "2rem", color: "#6b7280", textAlign: "center" }}>Cargando consultas…</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>De</th><th>Vehículo</th><th>Mensaje</th><th>Fecha</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {leads.map((l) => {
                const b = leadBadge(l.status);
                return (
                  <tr key={l.id} className={l.status === "NEW" ? styles.unreadRow : ""}>
                    <td>
                      <div className={styles.userCell}>
                        <span className={styles.avatar}>
                          {(l.name || l.email || "?").charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{l.name || "—"}</strong>
                          <small>{l.email}</small>
                        </div>
                      </div>
                    </td>
                    <td><span className={styles.vehicleCell}>{l.vehicle?.title || "—"}</span></td>
                    <td><span className={styles.msgCell} title={l.message}>{l.message}</span></td>
                    <td className={styles.muted}>{new Date(l.createdAt).toLocaleDateString("es-SV")}</td>
                    <td>
                      {l.status === "NEW" ? (
                        <button
                          className={`${styles.badge} ${styles.blue} ${styles.badgeBtn}`}
                          onClick={() => updateStatus(l.id, "CONTACTED")}
                        >
                          Marcar contactado
                        </button>
                      ) : (
                        <span className={`${styles.badge} ${styles[b.cls]}`}>{b.label}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {leads.length === 0 && (
                <tr><td colSpan={5} className={styles.empty}>Sin consultas</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── ViewFacturacion ────────────────────────── */
const PRESETS = [
  { id: "today", label: "Hoy"           },
  { id: "7d",    label: "7 días"        },
  { id: "30d",   label: "30 días"       },
  { id: "90d",   label: "90 días"       },
  { id: "custom", label: "Personalizado" },
];

function ViewFacturacion() {
  const [preset, setPreset]         = useState("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo]     = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [stats, setStats]           = useState(null);
  const [payments, setPayments]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [total, setTotal]           = useState(0);
  const [loadError, setLoadError]   = useState("");

  const getRange = () => {
    const today = svDay(new Date());
    // Días completos: con la fecha sola, el back corta a la medianoche UTC
    const range = (from, to) => ({
      from: new Date(`${from}T00:00:00-06:00`).toISOString(),
      to:   new Date(`${to}T23:59:59.999-06:00`).toISOString(),
    });
    if (preset === "custom") return range(customFrom || today, customTo || today);
    const offsets = { today: 0, "7d": 7, "30d": 30, "90d": 90 };
    return range(svDay(new Date(Date.now() - (offsets[preset] ?? 30) * 86400000)), today);
  };

  useEffect(() => {
    const { from, to } = getRange();
    setLoading(true);
    setLoadError("");

    const qs   = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const pqs  = `${qs}${planFilter ? `&plan=${planFilter}` : ""}${statusFilter ? `&status=${statusFilter}` : ""}&limit=50`;

    let ignore = false;
    Promise.all([
      api.get(`/admin/payments/stats?${qs}`),
      api.get(`/admin/payments?${pqs}`),
    ])
      .then(([s, p]) => {
        if (ignore) return;
        setStats(s.data || null);
        const rows = Array.isArray(p.data) ? p.data : [];
        setPayments(rows);
        setTotal(p.meta?.total ?? rows.length);
      })
      .catch((err) => { if (!ignore) setLoadError(err?.message || "Error de conexión."); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
    // getRange solo depende de estos mismos filtros
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customFrom, customTo, planFilter, statusFilter]);

  // La API devuelve los importes en centavos
  const fmtMoney = (cents) =>
    cents != null
      ? `$${(Number(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : "—";
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("es-SV", { timeZone: SV_TZ }) : "—");

  const statCards = [
    { label: "Ingresos del período",  value: fmtMoney(stats?.revenueInCents),   icon: DollarSign, color: "green", money: true },
    { label: "Pagos aprobados",       value: stats?.approvedCount ?? "—",       icon: CreditCard, color: "blue"   },
    { label: "Iniciados sin completar", value: stats?.pendingCount ?? "—",        icon: TrendingUp, color: "yellow" },
    { label: "Publicaciones gratis",  value: stats?.freePublications ?? "—",    icon: Award,      color: "purple" },
  ];

  const chartMonths = stats?.monthly?.length ? lastMonths(stats.monthly) : [];
  const chartMax = Math.max(...chartMonths.map((m) => m.amount), 1);
  // "2026-12" se arma con partes: new Date("2026-12") es UTC y mostraría el mes anterior
  const monthLabel = (month) => {
    const [y, m] = month.split("-").map(Number);
    return y && m ? new Date(y, m - 1, 1).toLocaleDateString("es-SV", { month: "short", year: "2-digit" }) : month;
  };

  return (
    <>
      {/* Filter bar */}
      <div className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Período</h2>
          <div className={styles.controls}>
            <div className={styles.presetBtns}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.presetBtn} ${preset === p.id ? styles.presetBtnActive : ""}`}
                  onClick={() => setPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {preset === "custom" && (
              <div className={styles.customDateRow}>
                <input
                  type="date"
                  className={styles.select}
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
                <span style={{ color: "#94a3b8" }}>—</span>
                <input
                  type="date"
                  className={styles.select}
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <p style={{ padding: "2rem", color: "#6b7280", textAlign: "center" }}>Cargando facturación…</p>
      ) : loadError ? (
        <p role="alert" style={{ padding: "2rem", color: "#b91c1c", textAlign: "center" }}>
          No se pudo cargar la facturación: {loadError}
        </p>
      ) : (
        <>
          {/* Stats */}
          <div className={styles.statsGrid}>
            {statCards.map((s) => {
              const Icon = s.icon;
              return (
                <article key={s.label} className={`${styles.statCard} ${styles[s.color]}`}>
                  <div className={styles.statIconWrap}><Icon size={22} /></div>
                  <div>
                    <strong className={s.money ? styles.statMoney : undefined}>
                      {typeof s.value === "number" ? s.value.toLocaleString("en-US") : s.value}
                    </strong>
                    <span>{s.label}</span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Revenue chart */}
          {chartMonths.length > 0 && (
            <div className={styles.panel}>
              <div className={styles.panelHead}><h2>Ingresos de los últimos 12 meses</h2></div>
              <div className={styles.chartWrap}>
                <div className={styles.chartBars}>
                  {chartMonths.map((d, i) => (
                    <div key={d.month || i} className={styles.chartBarCol} title={`${monthLabel(d.month)}: ${fmtMoney(d.amount)}`}>
                      <div
                        className={styles.chartBar}
                        style={{ height: `${Math.max(4, Math.round((d.amount / chartMax) * 110))}px` }}
                      />
                      {/* Todas las columnas llevan etiqueta (vacía si no se muestra) para que las barras queden alineadas */}
                      <span className={styles.chartXLabel}>
                        {i === 0 || i === Math.floor(chartMonths.length / 2) || i === chartMonths.length - 1
                          ? monthLabel(d.month) : "\u00A0"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Transactions table */}
          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Transacciones <span className={styles.count}>{total}</span></h2>
              <div className={styles.controls}>
                <select aria-label="Plan" className={styles.select} value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
                  <option value="">Todos los planes</option>
                  <option value="BASICO">Básico</option>
                  <option value="PREMIUM">Premium</option>
                </select>
                <select aria-label="Estado" className={styles.select} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">Todos los estados</option>
                  <option value="APPROVED">Aprobados</option>
                  <option value="DECLINED">Rechazados</option>
                  <option value="PENDING">Sin completar</option>
                </select>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Fecha</th><th>Usuario</th><th>Publicación</th><th>Plan</th>
                      <th>Monto</th><th>Estado</th><th>Referencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => {
                      const u = p.profile || {};
                      const b = PAYMENT_STATUS[p.status] || { label: p.status || "—", cls: "gray" };
                      return (
                        <tr key={p.id}>
                          <td className={styles.muted}>{fmtDate(p.createdAt)}</td>
                          <td>
                            <div className={styles.userCell}>
                              <span className={styles.avatar}>
                                {(u.fullName || u.email || "?").charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <strong>{u.fullName || "—"}</strong>
                                <small>{u.email || ""}</small>
                              </div>
                            </div>
                          </td>
                          <td className={styles.vehicleCell}>{paymentItem(p)}</td>
                          <td><span className={styles.rolBadge}>{paymentPlanLabel(p)}</span></td>
                          <td className={styles.price}>{fmtMoney(p.amountInCents)}</td>
                          <td><span className={`${styles.badge} ${styles[b.cls]}`}>{b.label}</span></td>
                          <td className={styles.muted} style={{ fontFamily: "monospace", fontSize: "0.78rem" }}>
                            {p.reference ? `${p.reference.substring(0, 20)}…` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                    {payments.length === 0 && (
                      <tr><td colSpan={7} className={styles.empty}>Sin transacciones en este período</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            {total > payments.length && (
              <p className={styles.muted} style={{ padding: "0.75rem 1.25rem", margin: 0 }}>
                Se muestran las últimas {payments.length} de {total}. Achicá el período para ver el resto.
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}

/* ── Main ───────────────────────────────────── */
const AdminDashboard = () => {
  const navigate    = useNavigate();
  const { signOut } = useAuth();
  const [view, setView]               = useState("overview");
  const [selectedUser, setSelectedUser] = useState(null);
  const [sideOpen, setSideOpen]       = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate("/admin/login", { replace: true });
  };

  const [refreshKey, setRefreshKey] = useState(0);

  const handleRoleChange = (id, role) => {
    setSelectedUser((prev) => (prev?.id === id ? { ...prev, role } : prev));
  };

  const handleBlock = (id, blocked) => {
    setSelectedUser((prev) => (prev?.id === id ? { ...prev, blocked } : prev));
    setRefreshKey((k) => k + 1);
  };

  const handleVerify = (id, verified) => {
    setSelectedUser((prev) => (prev?.id === id ? { ...prev, verified, verifiedAt: verified ? new Date().toISOString() : null } : prev));
    setRefreshKey((k) => k + 1);
  };

  const handleDelete = () => {
    setSelectedUser(null);
    setRefreshKey((k) => k + 1);
  };

  const goTo = (id) => { setView(id); setSideOpen(false); };

  return (
    <>
      <title>Administración | Mi Vehículo</title>
      <meta name="robots" content="noindex" />
      {/* Mobile-only topbar */}
      <header className={styles.mobileHeader}>
        <div className={styles.mobileLogo}>
          <span className={styles.sideLogoIcon}>A</span>
          <span className={styles.mobileLogoText}>Admin Panel</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className={styles.mobileViewLabel}>
            {NAV.find((n) => n.id === view)?.label}
          </span>
          <button className={styles.burgerBtn} aria-label="Abrir menú" onClick={() => setSideOpen(true)}>
            <Menu size={20} />
          </button>
        </div>
      </header>

      {/* Sidebar overlay (mobile) */}
      {sideOpen && (
        <div className={styles.sideOverlay} onClick={() => setSideOpen(false)} />
      )}

      <div className={styles.shell}>
        {/* Sidebar */}
        <aside className={`${styles.sidebar} ${sideOpen ? styles.sidebarOpen : ""}`}>
          <div className={styles.sideTop}>
            <div className={styles.sideLogo}>
              <span className={styles.sideLogoIcon}>A</span>
              <span className={styles.sideLogoText}>Admin Panel</span>
            </div>

            <nav className={styles.sideNav}>
              {NAV.map(({ id, label, icon: NavIcon }) => (
                <button
                  key={id}
                  title={label}
                  className={`${styles.sideItem} ${view === id ? styles.sideActive : ""}`}
                  onClick={() => goTo(id)}
                >
                  <NavIcon size={17} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </div>

          <button className={styles.logoutBtn} onClick={handleLogout}>
            <LogOut size={16} /> <span>Cerrar sesión</span>
          </button>
        </aside>

        {/* Main content */}
        <div className={styles.main}>
          <header className={styles.topBar}>
            <div>
              <h1 className={styles.viewTitle}>
                {NAV.find((n) => n.id === view)?.label}
              </h1>
              <p className={styles.viewSub}>Mi Vehículo · Backoffice</p>
            </div>
          </header>

          <div className={styles.content}>
            {view === "overview"      && <Overview />}
            {view === "usuarios"      && <ViewUsuarios onViewProfile={setSelectedUser} refreshKey={refreshKey} />}
            {view === "publicaciones" && <ViewPublicaciones />}
            {view === "leads"         && <ViewLeads />}
            {view === "facturacion"   && <ViewFacturacion />}
          </div>
        </div>

        {selectedUser && (
          <UserProfileDrawer
            user={selectedUser}
            onClose={() => setSelectedUser(null)}
            onChangeRole={handleRoleChange}
            onBlock={handleBlock}
            onVerify={handleVerify}
            onDelete={handleDelete}
          />
        )}
      </div>
    </>
  );
};

export default AdminDashboard;
