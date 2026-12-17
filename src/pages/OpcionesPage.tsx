import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/ui/PageHeader";
import { SubNav } from "../components/ui/SubNav";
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
  { key: "metas", label: "Metas" },
  { key: "status", label: "Status" },
  { key: "productos", label: "Productos" },
  { key: "tipos-gestion", label: "Tipo Gestión" },
  { key: "tipos-cotizacion", label: "Tipo Cotización" },
  { key: "ramos", label: "Ramos" },
  { key: "companias", label: "Compañías" },
  { key: "canal", label: "Canal" },
  { key: "vendedores", label: "Vendedores" },
] as const;

type SectionKey = (typeof sections)[number]["key"];

const navItems = sections.map((item) => ({ to: `/opciones/${item.key}`, label: item.label }));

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
        // Los status FIA se administran en los Catálogos de FIA.
        return <StatusSection areas={["comercial", "personas", "danos"]} />;
      case "productos":
        return (
          <CatalogSection
            title="Productos"
            description="Configura los productos de seguro de ISSA. Asigna un área para que aparezcan en el formulario correspondiente. (Los planes de FIA se administran en los Catálogos del Portal FIA.)"
            entityLabel="Producto"
            service={productosIssa}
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
          />
        );
      case "tipos-cotizacion":
        return (
          <CatalogSection
            title="Tipo Cotización"
            description="Tipos disponibles al registrar las cotizaciones por compañía dentro de una gestión (Comercial, Personas y Daños)."
            entityLabel="Tipo Cotización"
            service={tiposCotizacionIssa}
          />
        );
      case "ramos":
        return (
          <CatalogSection
            title="Ramos"
            description="Configura los ramos disponibles en los formularios de Vida y Salud."
            entityLabel="Ramo"
            service={ramosIssa}
          />
        );
      case "companias":
        return (
          <CatalogSection
            title="Compañías"
            description="Compañías aseguradoras de ISSA. Sin área asignada, la compañía aparece en todas las líneas de ISSA. (Las de FIA se administran en los Catálogos del Portal FIA.)"
            entityLabel="Compañía"
            service={companiasIssa}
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
          />
        );
      case "vendedores":
        return (
          <CatalogSection
            title="Vendedores"
            description="Configura el catálogo de vendedores. Los que agregues aquí aparecerán en el dropdown Vendedor de Vida, Salud y Riesgos Generales."
            entityLabel="Vendedor"
            service={vendedoresIssa}
          />
        );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Catálogos" />
      <SubNav items={navItems} ariaLabel="Secciones de Catálogos" />
      {renderSection()}
    </div>
  );
};
