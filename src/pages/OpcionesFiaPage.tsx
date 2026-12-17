import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/ui/PageHeader";
import { SubNav } from "../components/ui/SubNav";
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
  { key: "metas", label: "Metas" },
  { key: "status", label: "Status" },
  { key: "productos", label: "Productos" },
  { key: "tipos-gestion", label: "Tipo Gestión" },
  { key: "tipos-cotizacion", label: "Tipo Cotización" },
  { key: "companias", label: "Compañías" },
  { key: "canal", label: "Canal" },
  { key: "vendedores", label: "Vendedores" },
] as const;

type SectionKey = (typeof sections)[number]["key"];

const navItems = sections.map((item) => ({ to: `/fia/opciones/${item.key}`, label: item.label }));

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
          />
        );
      case "tipos-cotizacion":
        return (
          <CatalogSection
            title="Tipo Cotización"
            description="Tipos disponibles al registrar las cotizaciones por compañía dentro de una gestión FIA."
            entityLabel="Tipo Cotización"
            service={tiposCotizacionFia}
          />
        );
      case "companias":
        return (
          <CatalogSection
            title="Compañías"
            description="Compañías aseguradoras del Portal FIA. Asígnale un área FIA."
            entityLabel="Compañía"
            service={companiasFia}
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
          />
        );
      case "vendedores":
        return (
          <CatalogSection
            title="Vendedores"
            description="Catálogo de vendedores para el dropdown Vendedor de las gestiones."
            entityLabel="Vendedor"
            service={vendedoresFia}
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
