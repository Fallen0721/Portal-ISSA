import { useEffect, useState } from "react";
import { Building2, FileStack, Layers, ListChecks, Network, Package, Target, UserCheck, Workflow } from "lucide-react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { clsx } from "clsx";
import { MetasSection } from "./MetasPage";
import { StatusSection } from "../components/options/StatusSection";
import { CatalogSection } from "../components/options/CatalogSection";
import { ProductosService } from "../services/productos.service";
import { CompaniasService } from "../services/companias.service";
import { CanalesService } from "../services/canales.service";
import { RamosService } from "../services/ramos.service";
import { TiposGestionService } from "../services/tiposGestion.service";
import { VendedoresService } from "../services/vendedores.service";
import { TiposCotizacionService } from "../services/tiposCotizacion.service";

// Catálogos del Portal ISSA (aislados de los de FIA).
const canalIssa = {
  getAll: () => CanalesService.getAll("issa"),
  create: (nombre: string) => CanalesService.create(nombre, "issa"),
  update: CanalesService.update,
  remove: CanalesService.remove,
};
const ramosIssa = {
  getAll: () => RamosService.getAll("issa"),
  create: (nombre: string) => RamosService.create(nombre, "issa"),
  update: RamosService.update,
  remove: RamosService.remove,
};
const tiposGestionIssa = {
  getAll: () => TiposGestionService.getAll("issa"),
  create: (nombre: string) => TiposGestionService.create(nombre, "issa"),
  update: TiposGestionService.update,
  remove: TiposGestionService.remove,
};
const tiposCotizacionIssa = {
  getAll: () => TiposCotizacionService.getAll("issa"),
  create: (nombre: string) => TiposCotizacionService.create(nombre, "issa"),
  update: TiposCotizacionService.update,
  remove: TiposCotizacionService.remove,
};
const vendedoresIssa = {
  getAll: () => VendedoresService.getAll("issa"),
  create: (nombre: string) => VendedoresService.create(nombre, "issa"),
  update: VendedoresService.update,
  remove: VendedoresService.remove,
};
const productosIssa = {
  getAll: () => ProductosService.getAll(undefined, undefined, "issa"),
  create: (nombre: string, extra?: Record<string, unknown>) =>
    ProductosService.create(nombre, extra),
  update: ProductosService.update,
  remove: ProductosService.remove,
};
const companiasIssa = {
  getAll: () => CompaniasService.getAll(undefined, "issa"),
  create: (nombre: string, extra?: Record<string, unknown>) =>
    CompaniasService.create(nombre, extra),
  update: CompaniasService.update,
  remove: CompaniasService.remove,
};

const sections = [
  {
    key: "metas",
    label: "Metas",
    icon: Target,
    description: "Asignación mensual por vendedor",
  },
  {
    key: "status",
    label: "Status",
    icon: ListChecks,
    description: "Estados para Nueva Gestión",
  },
  {
    key: "productos",
    label: "Productos",
    icon: Package,
    description: "Catálogo de productos de seguro",
  },
  {
    key: "tipos-gestion",
    label: "Tipo Gestión",
    icon: Workflow,
    description: "Tipos de gestión disponibles",
  },
  {
    key: "tipos-cotizacion",
    label: "Tipo Cotización",
    icon: FileStack,
    description: "Tipos de cotización por compañía",
  },
  {
    key: "ramos",
    label: "Ramos",
    icon: Layers,
    description: "Ramos de Vida y Salud",
  },
  {
    key: "companias",
    label: "Compañías",
    icon: Building2,
    description: "Compañías aseguradoras",
  },
  {
    key: "canal",
    label: "Canal",
    icon: Network,
    description: "Canales de venta",
  },
  {
    key: "vendedores",
    label: "Vendedores",
    icon: UserCheck,
    description: "Catálogo de vendedores",
  },
] as const;

type SectionKey = (typeof sections)[number]["key"];

export const OpcionesPage = () => {
  const { section } = useParams<{ section: SectionKey }>();
  const activeSection = sections.find((item) => item.key === section);

  // Opciones de compañía para el selector de "Plan por compañía" en Productos.
  const [companiaOptions, setCompaniaOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    CompaniasService.getAll(undefined, "issa")
      .then((items) => setCompaniaOptions(items.map((c) => ({ value: c.nombre, label: c.nombre }))))
      .catch(() => setCompaniaOptions([]));
  }, []);

  if (!activeSection) {
    return <Navigate to="/opciones/metas" replace />;
  }

  const renderSection = () => {
    switch (activeSection.key) {
      case "metas":
        return <MetasSection />;
      case "status":
        // Los status FIA se administran en Opciones FIA.
        return <StatusSection areas={["comercial", "personas", "danos"]} />;
      case "productos":
        return (
          <CatalogSection
            title="Productos"
            description="Configura los productos de seguro de ISSA. Asigna un área para que aparezcan en el formulario correspondiente. (Los planes de FIA se administran en el Opciones del Portal FIA.)"
            entityLabel="Producto"
            service={productosIssa}
            badgeClassName="bg-blue-100 text-blue-800"
            areaOptions={[
              { value: "comercial", label: "Comercial" },
              { value: "vida", label: "Vida" },
              { value: "salud", label: "Salud" },
              { value: "daños", label: "Daños" },
            ]}
            areaLabels={{
              comercial: "Comercial",
              vida: "Vida",
              salud: "Salud",
              "daños": "Daños",
            }}
            areaGroups={[
              { label: "Comercial", areaValues: ["comercial"] },
              { label: "Personas (Vida / Salud)", areaValues: ["vida", "salud"] },
              { label: "Daños (Riesgos Generales)", areaValues: ["daños"] },
            ]}
            companiaOptions={companiaOptions}
          />
        );
      case "tipos-gestion":
        return (
          <CatalogSection
            title="Tipo Gestión"
            description="Configura los tipos de gestión disponibles en el formulario."
            entityLabel="Tipo Gestión"
            service={tiposGestionIssa}
            badgeClassName="bg-teal-100 text-teal-800"
          />
        );
      case "tipos-cotizacion":
        return (
          <CatalogSection
            title="Tipo Cotización"
            description="Tipos disponibles al registrar las cotizaciones por compañía dentro de una gestión (Comercial, Personas y Daños)."
            entityLabel="Tipo Cotización"
            service={tiposCotizacionIssa}
            badgeClassName="bg-indigo-100 text-indigo-800"
          />
        );
      case "ramos":
        return (
          <CatalogSection
            title="Ramos"
            description="Configura los ramos disponibles en los formularios de Vida y Salud."
            entityLabel="Ramo"
            service={ramosIssa}
            badgeClassName="bg-amber-100 text-amber-800"
          />
        );
      case "companias":
        return (
          <CatalogSection
            title="Compañías"
            description="Compañías aseguradoras de ISSA. Sin área asignada, la compañía aparece en todas las líneas de ISSA. (Las de FIA se administran en el Opciones del Portal FIA.)"
            entityLabel="Compañía"
            service={companiasIssa}
            badgeClassName="bg-violet-100 text-violet-800"
            areaOptions={[
              { value: "comercial", label: "Comercial" },
              { value: "vida", label: "Vida" },
              { value: "salud", label: "Salud" },
              { value: "daños", label: "Daños" },
            ]}
            areaLabels={{ comercial: "Comercial", vida: "Vida", salud: "Salud", "daños": "Daños" }}
            areaGroups={[
              { label: "Comercial", areaValues: ["comercial"] },
              { label: "Personas (Vida / Salud)", areaValues: ["vida", "salud"] },
              { label: "Daños (Riesgos Generales)", areaValues: ["daños"] },
            ]}
            areaRequired={false}
          />
        );
      case "canal":
        return (
          <CatalogSection
            title="Canal"
            description="Configura los canales de venta disponibles en el formulario de ventas."
            entityLabel="Canal"
            service={canalIssa}
            badgeClassName="bg-emerald-100 text-emerald-800"
          />
        );
      case "vendedores":
        return (
          <CatalogSection
            title="Vendedores"
            description="Configura el catálogo de vendedores. Los que agregues aquí aparecerán en el dropdown Vendedor de Vida, Salud y Riesgos Generales."
            entityLabel="Vendedor"
            service={vendedoresIssa}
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
          <p className="mt-1 text-sm text-slate-500">
            Configuración interna del portal.
          </p>
        </div>

        <nav className="space-y-1">
          {sections.map((item) => (
            <NavLink
              key={item.key}
              to={`/opciones/${item.key}`}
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
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "bg-slate-100 text-slate-500",
                    )}
                  >
                    <item.icon size={16} />
                  </div>
                  <div>
                    <p
                      className={clsx(
                        "font-medium",
                        isActive ? "text-primary" : "text-slate-800",
                      )}
                    >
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
