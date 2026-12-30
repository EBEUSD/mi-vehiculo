import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle, ArrowLeft, Camera, CheckCircle, Edit3, Loader2, Pause, Play, Save, Trash2,
} from "lucide-react";
import Navbar from "../../../components/Navbar/Navbar";
import { api } from "../../../lib/api";
import { formatSvPhone, isValidSvPhone } from "../../../lib/phone";
import { IMAGE_ACCEPT, validateImageFiles } from "../../../lib/images";
import { publishItem, apiErrorMessage } from "../../../lib/publishing";
import {
  budgetText, conditionsText, validateWanted, wantedCategoryLabel, wantedPayload,
} from "../../../lib/wanted";
import useSafeTimeout from "../../../hooks/useSafeTimeout";
import LocationSelect from "../shared/LocationSelect/LocationSelect";
import WantedSearchFields from "../PublicarCompro/WantedSearchFields";
import styles from "../EditarVehiculo/EditarVehiculo.module.css";
import own from "../PublicarCompro/PublicarCompro.module.css";

const STATUS_LABELS = {
  DRAFT:    { label: "Borrador",    color: "#6b7280" },
  PENDING:  { label: "En revisión", color: "#d97706" },
  ACTIVE:   { label: "Activo",      color: "#059669" },
  PAUSED:   { label: "Pausado",     color: "#d97706" },
  REJECTED: { label: "Rechazado",   color: "#dc2626" },
  EXPIRED:  { label: "Vencido",     color: "#6b7280" },
};

const str = (v) => (v === null || v === undefined ? "" : String(v));

const fromApi = (w) => {
  const min = Number(w.budgetMin) || 0;
  return {
    id:              w.id,
    vehicleCategory: w.vehicleCategory || "AUTO",
    conditions:      w.conditions || [],
    brandId:         str(w.brandId ?? w.brand?.id),
    brandName:       w.brand?.name || "",
    modelId:         str(w.modelId ?? w.model?.id),
    modelName:       w.model?.name || "",
    yearMin:         str(w.yearMin),
    yearMax:         str(w.yearMax),
    budgetMode:      min > 0 ? "rango" : "hasta",
    budgetMin:       min > 0 ? str(w.budgetMin) : "",
    budgetMax:       str(w.budgetMax),
    titulo:          w.title || "",
    descripcion:     w.description || "",
    provinceId:      str(w.city?.province?.id ?? w.city?.provinceId),
    cityId:          str(w.city?.id ?? w.cityId),
    whatsapp:        w.contactPhone ? formatSvPhone(w.contactPhone) : "",
    mostrarWhatsapp: w.showWhatsapp === false ? "No" : "Si",
    status:          w.status || "DRAFT",
    moderationNotes: w.moderationNotes || "",
    imageUrl:        w.imageUrl || null,
  };
};

const EditarCompro = () => {
  const { id }   = useParams();
  const navigate = useNavigate();
  const fileRef  = useRef(null);
  const later    = useSafeTimeout();

  const [loading, setLoading]       = useState(true);
  const [notFound, setNotFound]     = useState(false);
  const [form, setForm]             = useState(null);
  const [saving, setSaving]         = useState(false);
  const [saved, setSaved]           = useState(false);
  const [saveError, setSaveError]   = useState("");
  const [errors, setErrors]         = useState({});
  const [statusBusy, setStatusBusy] = useState(false);
  const [photoBusy, setPhotoBusy]   = useState(false);

  // El dueño ve también borradores y rechazados: se busca en /wanted/me
  useEffect(() => {
    let ignore = false;
    api.get("/wanted/me?limit=100")
      .then((res) => {
        if (ignore) return;
        const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
        const found = list.find((w) => String(w.id) === String(id) && w.status !== "DELETED");
        if (found) setForm(fromApi(found)); else setNotFound(true);
      })
      .catch(() => { if (!ignore) setNotFound(true); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id]);

  const set = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => { const n = { ...p }; delete n[name]; return n; });
    setSaved(false);
    setSaveError("");
  };
  const handleChange = (e) => set(e.target.name, e.target.value);

  const validate = () => {
    const errs = validateWanted(form);
    if (form.whatsapp.trim() && !isValidSvPhone(form.whatsapp)) errs.whatsapp = "El WhatsApp debe tener 8 dígitos o quedar vacío.";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true); setSaveError(""); setSaved(false);
    try {
      const res = await api.patch(`/wanted/${form.id}`, wantedPayload(form, { forPatch: true }));
      // Un aviso rechazado vuelve solo a revisión al editarlo
      const status = res?.data?.status || (form.status === "REJECTED" ? "PENDING" : form.status);
      setForm((p) => ({ ...p, status }));
      setSaved(true);
      later(() => setSaved(false), 3000);
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo guardar. Intentá de nuevo."));
    } finally {
      setSaving(false);
    }
  };

  const handlePause = async () => {
    setStatusBusy(true); setSaveError("");
    try {
      await api.patch(`/wanted/${form.id}/status`, { status: "PAUSED" });
      setForm((p) => ({ ...p, status: "PAUSED" }));
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo pausar el aviso."));
    } finally {
      setStatusBusy(false);
    }
  };

  // Pausado → activo: /publish sin datos de pago
  const handleReactivate = async () => {
    setStatusBusy(true); setSaveError("");
    try {
      const res = await publishItem({ itemType: "wanted", itemId: form.id });
      setForm((p) => ({ ...p, status: res.status || "ACTIVE" }));
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo reactivar el aviso."));
    } finally {
      setStatusBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("¿Eliminar este aviso? No se puede deshacer.")) return;
    try {
      await api.patch(`/wanted/${form.id}/status`, { status: "DELETED" });
      navigate("/vendedor?tab=publicaciones");
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo eliminar."));
    }
  };

  const handlePhoto = async (e) => {
    const picked = Array.from(e.target.files || []).slice(0, 1);
    e.target.value = "";
    if (!picked.length) return;
    const { valid, error } = validateImageFiles(picked);
    if (error) setSaveError(error);
    if (!valid.length) return;
    setPhotoBusy(true);
    try {
      const fd = new FormData();
      fd.append("image", valid[0]);
      const res = await api.upload(`/wanted/${form.id}/image`, fd);
      const url = res?.data?.imageUrl || res?.data?.url || res?.imageUrl;
      setForm((p) => ({ ...p, imageUrl: url || p.imageUrl }));
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo subir la foto."));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!window.confirm("¿Quitar la foto del aviso?")) return;
    setPhotoBusy(true);
    try {
      await api.delete(`/wanted/${form.id}/image`);
      setForm((p) => ({ ...p, imageUrl: null }));
    } catch (err) {
      setSaveError(apiErrorMessage(err, "No se pudo quitar la foto."));
    } finally {
      setPhotoBusy(false);
    }
  };

  if (loading) return (
    <div className={styles.page}>
      <title>Editar aviso de compra | Mi Vehículo</title>
      <Navbar />
      <div className={styles.center}><Loader2 size={28} className={styles.spin} /> Cargando…</div>
    </div>
  );

  if (notFound || !form) return (
    <div className={styles.page}>
      <Navbar />
      <div className={styles.center}>
        <p>No se encontró el aviso.</p>
        <Link to="/vendedor?tab=publicaciones" className={styles.backLink}>Volver al panel</Link>
      </div>
    </div>
  );

  const errorList     = Object.values(errors);
  const currentStatus = STATUS_LABELS[form.status] || STATUS_LABELS.DRAFT;

  return (
    <div className={styles.page}>
      <title>{`Editar ${form.titulo || "aviso de compra"} | Mi Vehículo`}</title>
      <Navbar />

      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <button className={styles.backBtn} onClick={() => navigate("/vendedor?tab=publicaciones")} aria-label="Mis publicaciones">
            <ArrowLeft size={16} /> <span>Mis publicaciones</span>
          </button>
          <div className={styles.topBarTitle}>
            <Edit3 size={18} />
            <h1>Editar aviso de compra</h1>
            <span className={styles.topBarVehicle}>{form.titulo}</span>
          </div>
          <div className={styles.topBarActions}>
            {form.status === "ACTIVE" && (
              <Link to={`/compro/${form.id}`} target="_blank" rel="noreferrer" className={styles.viewBtn}>
                Ver publicación
              </Link>
            )}
            <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
              {saving
                ? <><Loader2 size={15} className={styles.spin} /> Guardando…</>
                : saved
                  ? <><CheckCircle size={15} /> Guardado</>
                  : <><Save size={15} /> Guardar cambios</>}
            </button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.layout}>
          <div className={styles.formCol}>
            {form.status === "REJECTED" && (
              <div className={styles.errorBanner}>
                <AlertCircle size={18} />
                <div>
                  <strong>El equipo rechazó este aviso.</strong>
                  <p>{form.moderationNotes || "Revisá los datos y la foto, o contactate con soporte."}</p>
                  <p>Al guardar los cambios vuelve a revisión, sin costo.</p>
                </div>
              </div>
            )}
            {errorList.length > 0 && (
              <div className={styles.errorBanner}>
                <AlertCircle size={18} />
                <div>
                  <strong>Revisá estos campos:</strong>
                  <ul>{errorList.map((e) => <li key={e}>{e}</li>)}</ul>
                </div>
              </div>
            )}
            {saveError && (
              <div className={styles.errorBanner} role="alert">
                <AlertCircle size={18} />
                <span>{saveError}</span>
              </div>
            )}

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Qué buscás</h2>
              <WantedSearchFields form={form} set={set} errors={errors} showCategory />
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Aviso</h2>
              <div className={styles.field}>
                <label htmlFor="edit-wanted-title">Título<span className={styles.req}>*</span></label>
                <input id="edit-wanted-title" type="text" name="titulo" value={form.titulo} onChange={handleChange} maxLength={120} />
              </div>
              <textarea
                name="descripcion"
                aria-label="Descripción"
                value={form.descripcion}
                onChange={handleChange}
                className={styles.textarea}
                rows={5}
                maxLength={2000}
                style={{ marginTop: 14 }}
              />
              <p className={styles.charCount}>{form.descripcion.length}/2000</p>
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Contacto y ubicación</h2>
              <div className={styles.grid2}>
                <LocationSelect
                  provinceId={form.provinceId}
                  cityId={form.cityId}
                  onChange={(patch) => { setForm((p) => ({ ...p, ...patch })); setSaved(false); }}
                  fieldClassName={styles.field}
                />
                <div className={styles.field}>
                  <label htmlFor="edit-wanted-phone">WhatsApp (opcional)</label>
                  <input id="edit-wanted-phone" type="tel" inputMode="tel" name="whatsapp" value={form.whatsapp} onChange={handleChange} placeholder="Vacío: el de tu perfil" />
                  {errors.whatsapp && <p className={styles.fieldError}>{errors.whatsapp}</p>}
                </div>
              </div>
              <div className={styles.toggleRow}>
                <button
                  type="button"
                  className={`${styles.toggle} ${form.mostrarWhatsapp !== "No" ? styles.toggleOn : ""}`}
                  onClick={() => set("mostrarWhatsapp", form.mostrarWhatsapp === "No" ? "Si" : "No")}
                >
                  <span className={styles.toggleKnob} />
                  <span className={styles.toggleLabel}>{form.mostrarWhatsapp !== "No" ? "Sí" : "No"} — Mostrar WhatsApp a usuarios registrados</span>
                </button>
              </div>
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Foto de referencia (opcional)</h2>
              <div className={own.photoBox}>
                {form.imageUrl && <img src={form.imageUrl} alt="Foto del aviso" className={own.photoPreview} />}
                <div className={own.photoActions}>
                  <button type="button" className={own.photoBtn} onClick={() => fileRef.current?.click()} disabled={photoBusy}>
                    {photoBusy ? <Loader2 size={15} className={styles.spin} /> : <Camera size={15} />}
                    {form.imageUrl ? "Cambiar foto" : "Agregar foto"}
                  </button>
                  {form.imageUrl && (
                    <button type="button" className={`${own.photoBtn} ${own.photoBtnDanger}`} onClick={handleDeletePhoto} disabled={photoBusy}>
                      <Trash2 size={15} /> Quitar
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className={own.hiddenInput} onChange={handlePhoto} />
              </div>
            </section>
          </div>

          <aside className={styles.sidebar}>
            <div className={styles.sideCard}>
              <h3>Estado del aviso</h3>
              <p className={styles.statusHint}>
                Estado actual: <strong style={{ color: currentStatus.color }}>{currentStatus.label}</strong>
              </p>
              {form.status === "ACTIVE" && (
                <button type="button" className={styles.statusBtn} onClick={handlePause} disabled={statusBusy}>
                  <Pause size={14} /> Pausar
                </button>
              )}
              {form.status === "PAUSED" && (
                <button type="button" className={styles.statusBtn} onClick={handleReactivate} disabled={statusBusy}>
                  <Play size={14} /> Reactivar
                </button>
              )}
              {form.status === "PENDING" && (
                <p className={styles.statusHint}>El equipo lo está revisando. Te avisamos cuando se apruebe.</p>
              )}
              {(form.status === "DRAFT" || form.status === "EXPIRED") && (
                <p className={styles.statusHint}>No está publicado. Para publicarlo elegí un plan desde Mis publicaciones.</p>
              )}
            </div>

            <div className={styles.sideCard}>
              <h3>Información</h3>
              <ul className={styles.infoList}>
                <li><span>Tipo</span><strong>{wantedCategoryLabel(form.vehicleCategory)}</strong></li>
                <li><span>Condición</span><strong>{conditionsText(form.conditions) || "—"}</strong></li>
                <li><span>Presupuesto</span><strong>{budgetText(form.budgetMode === "rango" ? form.budgetMin : 0, form.budgetMax)}</strong></li>
              </ul>
            </div>

            <div className={styles.sideCard}>
              {saved && (
                <div className={styles.savedMsg}><CheckCircle size={16} /> Cambios guardados correctamente</div>
              )}
              <button className={styles.saveBtnFull} onClick={handleSave} disabled={saving}>
                {saving ? <><Loader2 size={15} className={styles.spin} /> Guardando…</> : <><Save size={15} /> Guardar cambios</>}
              </button>
              <button className={styles.deletePubBtn} onClick={handleDelete}>
                <Trash2 size={14} /> Eliminar aviso
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default EditarCompro;
