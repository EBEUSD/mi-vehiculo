import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, LogIn, MapPin, MessageCircle, Phone, Shield } from "lucide-react";
import Navbar from "../../components/Navbar/Navbar";
import PageLoader from "../../components/PageLoader/PageLoader";
import NotFound from "../NotFound/NotFound";
import { api } from "../../lib/api";
import { formatSvPhone, normalizeSvPhone } from "../../lib/phone";
import { loginHref } from "../../lib/redirect";
import {
  brandModelText, budgetText, conditionsText, wantedCategoryLabel, yearsText,
} from "../../lib/wanted";
import { useAuth } from "../../context/AuthContext";
import styles from "../ServicioDetalle/ServicioDetalle.module.css";

const CompraDetalle = () => {
  const { id }   = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [result, setResult] = useState({ key: null, wanted: null, error: null });
  const [reloadTick, setReloadTick] = useState(0);
  // Con sesión el detalle trae el teléfono: se vuelve a pedir al loguearse
  const reqKey = `${id}#${reloadTick}#${user?.id || ""}`;

  useEffect(() => {
    let ignore = false;
    api.get(`/wanted/${id}`)
      .then((res) => { if (!ignore) setResult({ key: reqKey, wanted: res.data, error: null }); })
      .catch((error) => { if (!ignore) setResult({ key: reqKey, wanted: null, error }); });
    return () => { ignore = true; };
  }, [id, reqKey]);

  const loading = result.key !== reqKey;
  const w = loading ? null : result.wanted;

  if (loading) {
    return (
      <div className={styles.page}>
        <title>Cargando aviso… | Mi Vehículo</title>
        <Navbar />
        <main><PageLoader fullScreen={false} label="Cargando aviso…" /></main>
      </div>
    );
  }

  if (!w) {
    if (result.error?.status === 404 || result.error?.status === 400) return <NotFound />;
    return (
      <div className={styles.page}>
        <title>Error al cargar | Mi Vehículo</title>
        <meta name="robots" content="noindex" />
        <Navbar />
        <main className={styles.centerMsg}>
          <div className={styles.notFoundCard} role="alert">
            <h1>No pudimos cargar el aviso</h1>
            <p>Revisá tu conexión e intentá de nuevo.</p>
            <button type="button" onClick={() => setReloadTick((t) => t + 1)}>Reintentar</button>
          </div>
        </main>
      </div>
    );
  }

  const categoryLabel = wantedCategoryLabel(w.vehicleCategory);
  const wantedText = brandModelText(w);
  const years = yearsText(w.yearMin, w.yearMax);
  const city = w.city?.name;
  const province = w.city?.province?.name;

  const rawName = w.seller?.fullName || "";
  const buyerName = rawName && !rawName.includes("@") ? rawName : "Comprador";
  const initials = buyerName.split(/\s+/).slice(0, 2).map((s) => s[0]).join("").toUpperCase();

  // Sin sesión el teléfono llega en null; contactAvailable dice si hay uno para mostrar
  const phoneDigits = String(normalizeSvPhone(w.contactPhone) || "").replace(/\D/g, "");
  const canAskLogin = !user && w.contactAvailable === true;
  const whatsappHref = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(`Hola, vi tu aviso "${w.title}" en Mi Vehículo y tengo un vehículo que te puede interesar`)}`
    : null;
  const telHref = phoneDigits ? `tel:+${phoneDigits}` : null;

  const seoDesc = (w.description ? w.description.replace(/\s+/g, " ").trim() : `${w.title}. ${budgetText(w.budgetMin, w.budgetMax)}.`).slice(0, 160);

  const specs = [
    ["Tipo de vehículo", categoryLabel],
    ["Marca y modelo", wantedText || "Cualquiera"],
    ["Condición", conditionsText(w.conditions)],
    ["Años", years || "Cualquiera"],
    ["Ubicación", [city, province].filter(Boolean).join(", ")],
  ].filter(([, v]) => v);

  return (
    <div className={styles.page}>
      <title>{`${w.title} – Compro vehículo | Mi Vehículo`}</title>
      <meta name="description" content={seoDesc} />
      <Navbar />
      <main className={styles.main}>
        <div className={styles.container}>
          <nav className={styles.breadcrumbs} aria-label="Migas de pan">
            <Link to="/">Inicio</Link>
            <span aria-hidden="true">›</span>
            <Link to="/compro">Compro vehículo</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{w.title}</span>
          </nav>

          <button type="button" className={styles.backBtn} onClick={() => navigate("/compro")}>
            <ArrowLeft size={16} aria-hidden="true" /> <span>Volver</span>
          </button>

          <div className={styles.layout}>
            <div className={styles.galleryCol}>
              {w.imageUrl && (
                <div className={styles.mainImageWrap}>
                  <img src={w.imageUrl} alt={w.title} className={styles.mainImage} />
                </div>
              )}

              <div className={styles.card}>
                <h2>Qué busca</h2>
                <ul className={styles.infoList}>
                  {specs.map(([label, value]) => (
                    <li key={label}><span><strong>{label}:</strong> {value}</span></li>
                  ))}
                </ul>
              </div>

              {w.description && (
                <div className={styles.card}>
                  <h2>Descripción</h2>
                  <p className={styles.description}>{w.description}</p>
                </div>
              )}
            </div>

            <aside className={styles.sidebar}>
              <div className={styles.priceCard}>
                <div className={styles.badges}>
                  <span className={styles.badgeCat}>Compra · {categoryLabel}</span>
                </div>
                <h1 className={styles.productTitle}>{w.title}</h1>
                <span className={styles.priceNote}>Presupuesto</span>
                <strong className={styles.price}>{budgetText(w.budgetMin, w.budgetMax)}</strong>
                {city && (
                  <p className={styles.stock}><MapPin size={14} aria-hidden="true" /> {city}{province ? `, ${province}` : ""}</p>
                )}
                <div className={styles.sellerTag}>
                  <Shield size={14} aria-hidden="true" />
                  <span>Comprador registrado</span>
                </div>
              </div>

              <div className={styles.sellerCard}>
                <div className={styles.sellerHeader}>
                  <div className={styles.sellerAvatar} aria-hidden="true">{initials}</div>
                  <div>
                    <span className={styles.sellerLabel}>¿Tenés lo que busca?</span>
                    <p className={styles.sellerName}>{buyerName}</p>
                  </div>
                </div>
                {canAskLogin && (
                  <Link to={loginHref(location.pathname)} className={styles.contactPrimary}>
                    <LogIn size={16} aria-hidden="true" /> Iniciá sesión para contactar
                  </Link>
                )}
                {user && whatsappHref && (
                  <a href={whatsappHref} target="_blank" rel="noreferrer" className={styles.contactWhatsapp}>
                    <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                  </a>
                )}
                {user && telHref && (
                  <a href={telHref} className={styles.contactTel}>
                    <Phone size={16} aria-hidden="true" /> Llamar al {formatSvPhone(w.contactPhone)}
                  </a>
                )}
                {!w.contactAvailable && !phoneDigits && (
                  <p className={styles.noContact}>Este comprador no publicó un teléfono de contacto.</p>
                )}
                <Link to="/contacto" className={styles.contactLink}>Contactar a soporte</Link>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CompraDetalle;
