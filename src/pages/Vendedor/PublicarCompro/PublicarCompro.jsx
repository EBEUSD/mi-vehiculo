import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowLeft, ArrowRight, Camera, Check, CheckCircle, ChevronRight, Trash2,
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";
import { redirectToWompiCheckout } from "../../../lib/wompi";
import { publishItem, errorCode, apiErrorMessage } from "../../../lib/publishing";
import { publishLabelFor } from "../../../lib/plans";
import { isValidSvPhone } from "../../../lib/phone";
import { IMAGE_ACCEPT, validateImageFiles } from "../../../lib/images";
import { VEHICLE_CATEGORIES } from "../../../lib/categories";
import { conditionLabel, validateWanted, wantedCategoryLabel, wantedPayload } from "../../../lib/wanted";
import { DRAFT_KEYS, clearDraft, readDraft, revokePreviews, writeDraft } from "../../../lib/publishDrafts";
import { needsIdentity } from "../../../lib/identity";
import useSafeTimeout from "../../../hooks/useSafeTimeout";
import useScrollTopOn from "../../../hooks/useScrollTopOn";
import PublicarTopbar from "../PublicarVehiculo/components/PublicarTopbar";
import PublicarStepper from "../PublicarVehiculo/components/PublicarStepper";
import PublicarSidebar from "../PublicarVehiculo/components/PublicarSidebar";
import PlanPublicacionStep from "../PublicarVehiculo/steps/PlanPublicacion/PlanPublicacionStep";
import IdentityCard from "../shared/IdentityCard/IdentityCard";
import LocationSelect from "../shared/LocationSelect/LocationSelect";
import EmailVerificationGate from "../../../components/EmailVerificationGate/EmailVerificationGate";
import WantedSearchFields from "./WantedSearchFields";
import styles from "../PublicarVehiculo/PublicarVehiculo.module.css";
import fieldStyles from "../PublicarRepuesto/steps/DatosRepuesto/DatosRepuestoStep.module.css";
import own from "./PublicarCompro.module.css";

const DRAFT_KEY = DRAFT_KEYS.wanted;

const steps = [
  {
    id: 1, label: "Qué buscás",
    title: "Qué buscás", formTitle: "¿Qué vehículo querés comprar?",
    description: "Condición, marca, años y cuánto querés pagar.",
    sideText: "Cuanto más claro el pedido, más fácil que te ofrezcan el vehículo justo.",
    helpTitle: "Consejos",
    helpItems: ["Elegí todas las condiciones que te sirvan", "Si no tenés marca preferida, dejala vacía", "Un presupuesto realista atrae más ofertas"],
  },
  {
    id: 2, label: "Aviso",
    title: "Tu aviso", formTitle: "Tu aviso",
    description: "Título y detalles de lo que buscás.",
    sideText: "Contá para qué lo querés y qué es indispensable.",
    helpTitle: "Consejos",
    helpItems: ["Título corto: qué buscás y hasta cuánto", "Aclarás si aceptás permuta o financiamiento", "La foto es opcional"],
  },
  {
    id: 3, label: "Publicar",
    title: "Contacto y publicación", formTitle: "Contacto y publicación",
    description: "Dónde estás, cómo te contactan y cómo querés publicar.",
    sideText: "Los vendedores te van a escribir a tu WhatsApp.",
    helpTitle: "Planes",
    helpItems: ["Gratuito: visible por 45 días", "Básico $9: posicionamiento destacado", "Premium $19: máxima visibilidad"],
  },
];

const initialForm = {
  vehicleCategory: "",
  conditions: ["USED"],
  brandId: "", modelId: "", brandName: "", modelName: "",
  yearMin: "", yearMax: "",
  budgetMode: "hasta", budgetMin: "", budgetMax: "",
  titulo: "", descripcion: "",
  fotos: [],
  provinceId: "", provincia: "", cityId: "", ciudad: "",
  whatsapp: "", mostrarWhatsapp: "Si",
  plan: "",
};

// Grupo de validación de cada paso (ver validateWanted)
const STEP_GROUPS = { 1: ["busqueda"], 2: ["aviso"], 3: ["busqueda", "aviso", "contacto"] };

// "Compro Toyota Hilux usado" / "Compro moto nueva o usada"
const suggestTitle = (f) => {
  const what = [f.brandName, f.modelName].filter(Boolean).join(" ")
    || wantedCategoryLabel(f.vehicleCategory).split(" / ")[0].toLowerCase();
  const conds = (f.conditions || []).map((c) => conditionLabel(c).toLowerCase()).join(" o ");
  return `Compro ${what}${conds ? ` ${conds}` : ""}`.slice(0, 120);
};

const PublicarCompro = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const later = useSafeTimeout();
  const fileRef = useRef(null);

  const [currentStep, setCurrentStep] = useState(() => (readDraft(DRAFT_KEY)?.formData?.vehicleCategory ? 1 : 0));
  useScrollTopOn(currentStep);
  const [formData, setFormData] = useState(() => {
    const d = readDraft(DRAFT_KEY)?.formData;
    return d ? { ...initialForm, ...d, fotos: [] } : initialForm;
  });
  // Aviso ya creado en un intento anterior: { id, photoUploaded }
  const [created, setCreated]           = useState(() => readDraft(DRAFT_KEY)?.created || null);
  const [errors, setErrors]             = useState({});
  const [photoError, setPhotoError]     = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [publishing, setPublishing]     = useState(false);
  const [publishError, setPublishError] = useState("");
  const publishingRef = useRef(false);
  const fotosRef      = useRef([]);

  useEffect(() => { fotosRef.current = formData.fotos || []; }, [formData.fotos]);
  useEffect(() => {
    const ref = fotosRef;
    return () => revokePreviews(ref.current);
  }, []);

  const currentStepData = useMemo(() => steps.find((s) => s.id === currentStep) || steps[0], [currentStep]);
  const isFinalStep   = currentStep === 3;
  const currentErrors = Object.values(errors);
  const foto          = formData.fotos?.[0] || null;

  const set = (name, value) => {
    setFormData((p) => ({ ...p, [name]: value }));
    setErrors((p) => { const n = { ...p }; delete n[name]; return n; });
  };
  const handleChange = (e) => set(e.target.name, e.target.value);

  const validateStep = (stepId = currentStep) => {
    const stepErrors = validateWanted(formData, { only: STEP_GROUPS[stepId] });
    if (stepId === 3) {
      if (formData.whatsapp?.trim() && !isValidSvPhone(formData.whatsapp)) {
        stepErrors.whatsapp = "Ingresá un WhatsApp válido de 8 dígitos o dejalo vacío.";
      }
      if (!formData.plan) stepErrors.plan = "Seleccioná un plan para publicar.";
    }
    if (Object.keys(stepErrors).length) { setErrors(stepErrors); return false; }
    return true;
  };

  const handleSelectCategory = (cat) => {
    setFormData((p) => ({
      ...p,
      vehicleCategory: cat.api,
      // Cambió el tipo: la marca elegida puede no corresponder
      ...(p.vehicleCategory !== cat.api ? { brandId: "", modelId: "", brandName: "", modelName: "" } : {}),
    }));
    setCurrentStep(1);
  };

  const saveDraft = () => {
    writeDraft(DRAFT_KEY, formData, created ? { created } : {});
    setDraftMessage("Borrador guardado correctamente.");
    later(() => setDraftMessage(""), 2500);
  };

  const rememberCreated = (next) => {
    setCreated(next);
    writeDraft(DRAFT_KEY, formData, { created: next });
  };

  // Al pasar al aviso se propone un título con lo elegido
  const prefillTitle = () => {
    if (!formData.titulo.trim()) set("titulo", suggestTitle(formData));
  };

  const goPrev = () => {
    setErrors({});
    if (currentStep <= 1) { setCurrentStep(0); return; }
    setCurrentStep((p) => p - 1);
  };

  const goNext = () => {
    if (!validateStep()) return;
    if (currentStep === 1) prefillTitle();
    setErrors({});
    setCurrentStep((p) => Math.min(p + 1, steps.length));
  };

  const goToStep = (id) => {
    if (id <= currentStep) { setErrors({}); setCurrentStep(id); return; }
    if (!validateStep()) return;
    if (currentStep === 1) prefillTitle();
    setErrors({}); setCurrentStep(id);
  };

  const handlePickPhoto = (e) => {
    const picked = Array.from(e.target.files || []).slice(0, 1);
    e.target.value = "";
    if (!picked.length) return;
    const { valid, error } = validateImageFiles(picked);
    setPhotoError(error || "");
    if (!valid.length) return;
    revokePreviews(formData.fotos);
    set("fotos", [{ file: valid[0], preview: URL.createObjectURL(valid[0]), isMain: true }]);
    // Si ya se había subido otra, la nueva la reemplaza
    if (created?.photoUploaded) rememberCreated({ ...created, photoUploaded: false });
  };

  const handleRemovePhoto = () => {
    revokePreviews(formData.fotos);
    set("fotos", []);
    setPhotoError("");
  };

  const handlePublish = async () => {
    if (publishingRef.current) return;
    if (!validateStep(3)) return;
    if (needsIdentity(user)) return;
    publishingRef.current = true;
    setErrors({}); setPublishError(""); setPublishing(true);

    try {
      let progress = created;

      // 1. Crear el aviso en DRAFT (solo la primera vez); en un reintento, actualizarlo
      if (!progress?.id) {
        const res = await api.post("/wanted", wantedPayload(formData));
        progress = { id: res.data.id, photoUploaded: false };
        rememberCreated(progress);
      } else {
        await api.patch(`/wanted/${progress.id}`, wantedPayload(formData, { forPatch: true }));
      }

      // 2. Foto opcional (una sola: reemplaza la anterior)
      if (foto?.file && !progress.photoUploaded) {
        const fd = new FormData();
        fd.append("image", foto.file);
        await api.upload(`/wanted/${progress.id}/image`, fd);
        progress = { ...progress, photoUploaded: true };
        rememberCreated(progress);
      }

      // 3. Pago → Wompi (el borrador se limpia al confirmar el pago)
      if (formData.plan !== "gratuito") {
        await redirectToWompiCheckout({ plan: formData.plan, itemId: progress.id, itemType: "wanted" });
        return;
      }

      // Gratuito: comparte el cupo anual; sin verificar queda PENDING
      let pendingApproval = false;
      try {
        const res = await publishItem({ itemType: "wanted", itemId: progress.id, plan: "gratuito" });
        pendingApproval = res.status === "PENDING";
      } catch (err) {
        if (errorCode(err) === "PENDING_REVIEW") pendingApproval = true;
        else if (err?.status !== 409) throw err; // ALREADY_ACTIVE
      }
      clearDraft(DRAFT_KEY);
      navigate(`/vendedor?tab=publicaciones&success=${pendingApproval ? "pending" : "1"}`);
    } catch (err) {
      setPublishError(apiErrorMessage(err, "Error al publicar. Intentá de nuevo."));
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  };

  const renderBusqueda = () => (
    <>
      <div className={`${fieldStyles.field} ${own.block}`} style={{ marginTop: 0, marginBottom: 22 }}>
        <label>Tipo de vehículo</label>
        <div className={own.tipoRow}>
          <span>{wantedCategoryLabel(formData.vehicleCategory)}</span>
          <button type="button" className={own.changeBtn} onClick={() => setCurrentStep(0)}>Cambiar</button>
        </div>
      </div>
      <WantedSearchFields form={formData} set={set} errors={errors} />
    </>
  );

  const renderAviso = () => (
    <div className={fieldStyles.formGrid}>
      <div className={`${fieldStyles.field} ${fieldStyles.fullWidth}`}>
        <label htmlFor="wanted-title">Título <span>*</span></label>
        <input id="wanted-title" name="titulo" value={formData.titulo} onChange={handleChange} maxLength={120} placeholder="Ej: Compro Toyota Hilux usada hasta $15,000" />
      </div>
      <div className={`${fieldStyles.field} ${fieldStyles.fullWidth}`}>
        <label htmlFor="wanted-desc">Descripción <span>*</span></label>
        <textarea
          id="wanted-desc"
          name="descripcion"
          value={formData.descripcion}
          onChange={handleChange}
          rows={5}
          maxLength={2000}
          placeholder="Contá qué buscás: transmisión, kilometraje, si aceptás permuta o financiamiento, cuándo podés comprar, etc."
        />
      </div>
      <div className={`${fieldStyles.field} ${fieldStyles.fullWidth}`}>
        <label>Foto de referencia <small className={own.optional}>· opcional</small></label>
        <div className={own.photoBox}>
          {foto && <img src={foto.preview} alt="Foto del aviso" className={own.photoPreview} />}
          <div className={own.photoActions}>
            <button type="button" className={own.photoBtn} onClick={() => fileRef.current?.click()}>
              <Camera size={15} /> {foto ? "Cambiar foto" : "Agregar foto"}
            </button>
            {foto && (
              <button type="button" className={`${own.photoBtn} ${own.photoBtnDanger}`} onClick={handleRemovePhoto}>
                <Trash2 size={15} /> Quitar
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className={own.hiddenInput} onChange={handlePickPhoto} />
        </div>
        {photoError && <p className={own.fieldError} role="alert">{photoError}</p>}
        {!foto && created?.photoUploaded && (
          <p className={own.hint} style={{ marginTop: 8 }}>La foto que elegiste antes ya quedó subida.</p>
        )}
      </div>
    </div>
  );

  const renderPublicar = () => (
    <>
      <div className={fieldStyles.formGrid}>
        <LocationSelect
          required
          provinceId={formData.provinceId}
          cityId={formData.cityId}
          onChange={(patch) => Object.entries(patch).forEach(([k, v]) => set(k, v))}
          fieldClassName={fieldStyles.field}
        />
        <div className={`${fieldStyles.field} ${fieldStyles.fullWidth}`}>
          <label htmlFor="wanted-phone">WhatsApp <small className={own.optional}>· opcional</small></label>
          <input id="wanted-phone" type="tel" inputMode="tel" name="whatsapp" value={formData.whatsapp} onChange={handleChange} placeholder="7000-0000" />
          <p className={own.hint} style={{ marginTop: 6 }}>Si lo dejás vacío usamos el teléfono de tu perfil.</p>
        </div>
      </div>
      <div className={own.toggleRow}>
        <button
          type="button"
          role="switch"
          aria-checked={formData.mostrarWhatsapp !== "No"}
          aria-label="Mostrar WhatsApp a usuarios registrados"
          className={`${own.switch} ${formData.mostrarWhatsapp !== "No" ? own.switchOn : ""}`}
          onClick={() => set("mostrarWhatsapp", formData.mostrarWhatsapp === "No" ? "Si" : "No")}
        >
          <span />
        </button>
        <div className={own.toggleText}>
          <strong>Mostrar WhatsApp a usuarios registrados</strong>
          <p>Los vendedores con cuenta podrán escribirte directamente.</p>
        </div>
      </div>
      <div className={styles.revealBlock}>
        <div className={styles.sectionDivider} />
        <h3 className={styles.sectionTitle}>Plan de publicación</h3>
        <p className={styles.sectionSub}>Los mismos planes que el resto de las publicaciones.</p>
        <PlanPublicacionStep formData={formData} onChange={handleChange} />
      </div>
    </>
  );

  const renderStep = () => {
    if (currentStep === 1) return renderBusqueda();
    if (currentStep === 2) return renderAviso();
    if (currentStep === 3) return renderPublicar();
    return null;
  };

  if (!user?.emailConfirmed) return <EmailVerificationGate>{null}</EmailVerificationGate>;

  const pageTitle = <title>Publicar aviso de compra | Mi Vehículo</title>;

  /* ── Paso 0: tipo de vehículo ── */
  if (currentStep === 0) {
    return (
      <div className={styles.page}>
        {pageTitle}
        <PublicarTopbar onSaveDraft={null} draftSaved={false} title="Compro vehículo" />
        <main className={styles.wrapper}>
          <div className={styles.categoryScreen}>
            <div className={styles.categoryHeader}>
              <p className={styles.categoryStep}>Nuevo aviso de compra</p>
              <h1 className={styles.categoryTitle}>¿Qué tipo de vehículo querés comprar?</h1>
              <p className={styles.categorySub}>Los vendedores van a ver tu aviso y te contactan</p>
            </div>
            <div className={styles.categoryCard}>
              {VEHICLE_CATEGORIES.map((cat) => (
                <button key={cat.id} type="button" className={styles.categoryRow} onClick={() => handleSelectCategory(cat)}>
                  <span className={styles.categoryLabel}>{cat.label}</span>
                  <ChevronRight size={20} className={styles.categoryChevron} />
                </button>
              ))}
            </div>
            <button type="button" className={styles.categoryBack} onClick={() => navigate(-1)}>
              <ArrowLeft size={16} /> Volver
            </button>
          </div>
        </main>
      </div>
    );
  }

  const identityPending = isFinalStep && needsIdentity(user);

  return (
    <div className={styles.page}>
      {pageTitle}
      <PublicarTopbar
        onSaveDraft={saveDraft}
        draftSaved={draftMessage === "Borrador guardado correctamente."}
        title="Compro vehículo"
      />
      <PublicarStepper steps={steps} currentStep={currentStep} onStepClick={goToStep} />

      <main className={styles.wrapper}>
        <section className={styles.contentLayout}>
          <PublicarSidebar currentStep={currentStep} totalSteps={steps.length} stepData={currentStepData} />

          <div className={styles.mainColumn}>
            <div className={styles.formCard}>
              <div className={styles.cardHeader}>
                <div className={styles.cardHeaderIcon}><Check size={22} /></div>
                <div>
                  <h2>{currentStepData.formTitle}</h2>
                  <p>{currentStepData.description}</p>
                </div>
              </div>

              {currentErrors.length > 0 && (
                <div className={styles.errorWrap}>
                  <div className={styles.errorSummary}>
                    <div className={styles.errorSummaryIcon}><AlertCircle size={22} /></div>
                    <div>
                      <strong>Revisá estos campos antes de continuar</strong>
                      <ul>{currentErrors.map((e) => <li key={e}>{e}</li>)}</ul>
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.formBody}>{renderStep()}</div>
            </div>

            {identityPending && <IdentityCard />}

            {isFinalStep ? (
              <div className={styles.planActions}>
                <button type="button" className={styles.secondaryBtn} onClick={goPrev} disabled={publishing}>
                  <ArrowLeft size={18} /> Anterior
                </button>
                <button
                  type="button"
                  className={styles.publishBtn}
                  onClick={handlePublish}
                  disabled={!formData.plan || publishing || identityPending}
                  aria-busy={publishing}
                >
                  <CheckCircle size={18} />
                  {publishing ? "Publicando…" : publishLabelFor(formData.plan)}
                </button>
                {identityPending && (
                  <p className={styles.publishError}>
                    <AlertCircle size={14} />
                    <span>Guardá tus datos de identidad para poder publicar.</span>
                  </p>
                )}
                {publishError && (
                  <p className={styles.publishError} role="alert">
                    <AlertCircle size={14} />
                    <span>
                      {publishError}
                      {created?.id && " Tu aviso ya quedó creado: al reintentar solo se completan los pasos pendientes."}
                    </span>
                  </p>
                )}
                <p className={styles.termsText}>
                  Al confirmar, aceptás nuestras{" "}
                  <Link to="/terminos" target="_blank" rel="noreferrer">Condiciones de uso</Link> y{" "}
                  <Link to="/privacidad" target="_blank" rel="noreferrer">Política de privacidad</Link>.
                </p>
              </div>
            ) : (
              <div className={styles.navActions}>
                <button type="button" className={styles.secondaryBtn} onClick={goPrev}>
                  <ArrowLeft size={18} /> Anterior
                </button>
                <button type="button" className={styles.primaryBtn} onClick={goNext}>
                  Siguiente <ArrowRight size={18} />
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export default PublicarCompro;
