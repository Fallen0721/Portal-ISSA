import { useEffect, useState } from "react";
import { Building2, FileStack, ListChecks, Network, Package, Target, UserCheck, Workflow } from "lucide-react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { clsx } from "clsx";
import { CatalogItem } from "../types/models";
import { MetasFiaSection } from "./MetasFiaPage";
import { StatusSection } from "../components/options/StatusSection";
import { CatalogSection } from "../components/options/CatalogSection";
import { ProductosService } from "../services/productos.service";
import { CompaniasService } from "../services/companias.service";
import { CanalesService } from "../services/canales.service";
import { TiposGestionService } from "../services/tiposGestion.service";
import { TiposCotizacionService } from "../services/tiposCotizacion.service";
import { VendedoresService } from "../services/vendedores.service";

const sections = [
  { key: "metas", label: "Metas", icon: Target, description: "Sistema de compensación FIA por ejecutivo" },
  { key: "status", label: "Status", icon: ListChecks, description: "Estados para Gestión FIA" },
  { key: "productos", label: "Productos", icon: Package, description: "Planes por sub-línea y compañía" },
  { key: "tipos-gestion", label: "Tipo Gestión", icon: Workflow, description: "Tipos de gestión disponibles" },
  { key: "tipos-cotizacion", label: "Tipo Cotización", icon: FileStack, description: "Tipos de cotización por compañía" },
  { key: "companias", label: "Compañías", icon: Building2, description: "Compañías aseguradoras" },
  { key: "canal", label: "Canal", icon: Network, description: "Canales de venta" },
  { key: "vendedores", label: "Vendedores", icon: UserCheck, description: "Catálogo de vendedores" },
] as const;

type SectionKey = (typeof sections)[number]["key"];

const FIA_AREA_OPTIONS = [
  { value: "fia_salud", label: "FIA Salud" },
  { value: "fia_vida", label: "FIA Vida" },
  { value: "fia_viaje", label: "FIA Viaje" },
];
const FIA_AREA_LABELS = { fia_salud: "FIA Salud", fia_vida: "FIA Vida", fia_viaje: "FIA Viaje" };
const FIA_AREA_GROUPS = [
  { label: "FIA Salud", areaValues: ["fia_salud"] },
  { label: "FIA Vida", areaValues: ["fia_vida"] },
  { label: "FIA Viaje", areaValues: ["fia_viaje"] },
];

// Catálogos sin área: se sirven filtrados por portal.
const canalFia = {
  getAll: () => CanalesService.getAll("fia"),
  create: (nombre: string) => CanalesService.create(nombre, "fia"),
  update: CanalesService.update,
  remove: CanalesService.remove,
};
const tiposGestionFia = {
  getAll: () => TiposGestionService.getAll("fia"),
  create: (nombre: string) => TiposGestionService.create(nombre, "fia"),
  update: TiposGestionService.update,
  remove: TiposGestionService.remove,
};
const tiposCotizacionFia = {
  getAll: () => TiposCotizacionService.getAll("fia"),
  create: (nombre: string) => TiposCotizacionService.create(nombre, "fia"),
  update: TiposCotizacionService.update,
  remove: TiposCotizacionService.remove,
};
const vendedoresFia = {
  getAll: () => VendedoresService.getAll("fia"),
  create: (nombre: string) => VendedoresService.create(nombre, "fia"),
  update: VendedoresService.update,
  remove: VendedoresService.remove,
};
// Productos / Compañías: el portal se deriva del área FIA elegida.
const productosFia = {
  getAll: () => ProductosService.getAll(undefined, undefined, "fia"),
  create: (nombre: string, extra?: Record<string, unknown>) =>
    ProductosService.create(nombre, extra),
  update: ProductosService.update,
  remove: ProductosService.remove,
};
const companiasFia = {
  getAll: () => CompaniasService.getAll(undefined, "fia"),
  create: (nombre: string, extra?: Record<string, unknown>) =>
    CompaniasService.create(nombre, extra),
  update: CompaniasService.update,
  remove: CompaniasService.remove,
};

export const OpcionesFiaPage = () => {
  const { section } = useParams<{ section: SectionKey }>();
  const activeSection = sections.find((item) => item.key === section);

  const [companiaOptions, setCompaniaOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    CompaniasService.getAll(undefined, "fia")
      .then((items: CatalogItem[]) =>
        setCompaniaOptions(items.map((c) => ({ value: c.nombre, label: c.nombre }))),
      )
      .catch(() => setCompaniaOptions([]));
  }, []);

  if (!activeSection) {
    return <Navigate to="/fia/opciones/metas" replace />;
  }

  const renderSection = () => {
    switch (activeSection.key) {
      case "metas":
        return <MetasFiaSection />;
      case "status":
        return <StatusSection areas={["fia", "fia_viaje"]} />;
      case "productos":
        return (
          <CatalogSection
            title="Productos FIA"
            description="Configura los planes por sub-línea FIA. Puedes amarrar un Plan a una compañía específica."
            entityLabel="Producto"
            service={productosFia}
            badgeClassName="bg-blue-100 text-blue-800"
            areaOptions={FIA_AREA_OPTIONS}
            areaLabels={FIA_AREA_LABELS}
            areaGroups={FIA_AREA_GROUPS}
            companiaOptions={companiaOptions}
          />
        );
      case "tipos-gestion":
        return (
          <CatalogSection
            title="Tipo Gestión"
            description="Configura los tipos de gestión disponibles en el formulario."
            entityLabel="Tipo Gestión"
            service={tiposGestionFia}
            badgeClassName="bg-teal-100 text-teal-800"
          />
        );
      case "tipos-cotizacion":
        return (
          <CatalogSection
            title="Tipo Cotización"
            description="Tipos disponibles al registrar las cotizaciones por compañía dentro de una gestión FIA."
            entityLabel="Tipo Cotización"
            service={tiposCotizacionFia}
            badgeClassName="bg-indigo-100 text-indigo-800"
          />
        );
      case "companias":
        return (
          <CatalogSection
            title="Compañías"
            description="Compañías aseguradoras del Portal FIA. Asígnale un área FIA."
            entityLabel="Compañía"
            service={companiasFia}
            badgeClassName="bg-violet-100 text-violet-800"
            areaOptions={FIA_AREA_OPTIONS}
            areaLabels={FIA_AREA_LABELS}
            areaGroups={FIA_AREA_GROUPS}
          />
        );
      case "canal":
        return (
          <CatalogSection
            title="Canal"
            description="Configura los canales de venta disponibles en el formulario de gestión."
            entityLabel="Canal"
            service={canalFia}
            badgeClassName="bg-emerald-100 text-emerald-800"
          />
        );
      case "vendedores":
        return (
          <CatalogSection
            title="Vendedores"
            description="Catálogo de vendedores para el dropdown Vendedor de las gestiones."
            entityLabel="Vendedor"
            service={vendedoresFia}
            badgeClassName="bg-sky-100 text-sky-800"
          />
        );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm h-fit">
        <div className="px-3 pb-4">
          <h2 className="text-2xl font-bold text-slate-800">Opciones</h2>
          <p className="mt-1 text-sm text-slate-500">Configuración interna del Portal FIA.</p>
        </div>

        <nav className="space-y-1">
          {sections.map((item) => (
            <NavLink
              key={item.key}
              to={`/fia/opciones/${item.key}`}
              className={({ isActive }) =>
                clsx(
                  "block rounded-xl border px-4 py-3 transition-colors",
                  isActive
                    ? "border-primary/20 bg-primary/5"
                    : "border-transparent hover:border-slate-200 hover:bg-slate-50",
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-start gap-3">
                  <div
                    className={clsx(
                      "mt-0.5 rounded-lg p-2",
                      isActive ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    <item.icon size={16} />
                  </div>
                  <div>
                    <p className={clsx("font-medium", isActive ? "text-primary" : "text-slate-800")}>
                      {item.label}
                    </p>
                    <p className="text-sm text-slate-500">{item.description}</p>
                  </div>
                </div>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <section className="min-w-0">{renderSection()}</section>
    </div>
  );
};
