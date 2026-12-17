import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRightLeft, Plus } from "lucide-react";
import { SearchFilter, SelectFilter } from "../components/filters/fields";
import { ConfirmDialog } from "../components/forms/ConfirmDialog";
import { ConvertirDrawer } from "../components/prospectos/ConvertirDrawer";
import { ProspectoDetailDrawer } from "../components/prospectos/ProspectoDetailDrawer";
import { ProspectoFormDrawer } from "../components/prospectos/ProspectoFormDrawer";
import { DataTable, type Column } from "../components/tables/DataTable";
import { AseguradoCell, Dash, TwoLines, usePagedRows } from "../components/tables/gestionCells";
import { RowActionButton, RowActions } from "../components/tables/RowActions";
import { FilterBar } from "../components/ui/FilterBar";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusText } from "../components/ui/StatusText";
import { buttonStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { ProspectosService } from "../services/prospectos.service";
import type { Prospecto } from "../types/models";
import { formatDate } from "../utils/dates";
import { can } from "../utils/permissions";
import {
  ESTADOS_CONTACTO,
  LINEAS,
  accionVencida,
  coincideBusqueda,
  estaAbierto,
  lineaLabel,
  ordenarPorSeguimiento,
  prospectoMark,
} from "../utils/prospectos";

const ABIERTOS = "abiertos";
const VENCIDOS = "vencidos";
const ESTADO_OPTIONS = [
  { value: ABIERTOS, label: "Abiertos" },
  { value: VENCIDOS, label: "Con acción atrasada" },
  ...ESTADOS_CONTACTO.map((value) => ({ value, label: value })),
  { value: "Convertido", label: "Convertido" },
  { value: "Perdido", label: "Perdido" },
];

const FILTROS = { search: "", estado: ABIERTOS, linea: "all", vendedor: "all", canal: "all" };

const cumpleEstado = (prospecto: Prospecto, filtro: string) => {
  if (filtro === "all") return true;
  if (filtro === ABIERTOS) return estaAbierto(prospecto);
  if (filtro === VENCIDOS) return accionVencida(prospecto);
  return prospecto.estado === filtro;
};

const unicos = (valores: string[]) => Array.from(new Set(valores.filter(Boolean))).sort();

export const ProspectosPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<Prospecto[] | null>(null);
  const [filtros, setFiltros] = useState(FILTROS);
  const [form, setForm] = useState<{ prospecto?: Prospecto } | null>(null);
  const [convirtiendo, setConvirtiendo] = useState<Prospecto | null>(null);
  const [eliminando, setEliminando] = useState<Prospecto | null>(null);

  const puedeCrear = user !== null && can(user, "prospectos", "editar");

  const cargar = useCallback(async () => {
    try {
      setData(await ProspectosService.getAll());
    } catch (error) {
      setData((actual) => actual ?? []);
      toast(error instanceof Error ? error.message : "No se pudieron cargar los prospectos", "error");
    }
  }, [toast]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // El prospecto abierto va en la URL (?id=): los avisos y las gestiones lo enlazan.
  const abiertoId = searchParams.get("id");
  const abierto = data?.find((item) => item.id === abiertoId) ?? null;
  const abrir = (id: string | null) => setSearchParams(id ? { id } : {}, { replace: true });

  useEffect(() => {
    if (!data || !abiertoId || abierto) return;
    toast("Ese prospecto ya no existe o lo atiende otra persona", "info");
    setSearchParams({}, { replace: true });
  }, [data, abiertoId, abierto, toast, setSearchParams]);

  const filtrados = useMemo(
    () =>
      ordenarPorSeguimiento(
        (data ?? []).filter(
          (item) =>
            cumpleEstado(item, filtros.estado) &&
            (filtros.linea === "all" || item.linea === filtros.linea) &&
            (filtros.vendedor === "all" || item.vendedor === filtros.vendedor) &&
            (filtros.canal === "all" || item.canal === filtros.canal) &&
            coincideBusqueda(item, filtros.search),
        ),
      ),
    [data, filtros],
  );
  const { rows, footer, resetPage } = usePagedRows(filtrados);

  if (!user) return null;

  const filtrar = (campo: keyof typeof FILTROS) => (value: string) => {
    setFiltros((actual) => ({ ...actual, [campo]: value }));
    resetPage();
  };
  const vendedores = unicos((data ?? []).map((item) => item.vendedor));
  const canales = unicos((data ?? []).map((item) => item.canal));
  const canReset = (Object.keys(FILTROS) as (keyof typeof FILTROS)[]).some(
    (campo) => filtros[campo] !== FILTROS[campo],
  );

  const actualizar = (prospecto: Prospecto) =>
    setData((actual) => {
      const lista = actual ?? [];
      return lista.some((item) => item.id === prospecto.id)
        ? lista.map((item) => (item.id === prospecto.id ? prospecto : item))
        : [prospecto, ...lista];
    });

  const handleGuardado = (prospecto: Prospecto) => {
    actualizar(prospecto);
    setForm(null);
    toast(form?.prospecto ? "Prospecto actualizado" : "Prospecto guardado", "success");
  };

  const handleCambio = (prospecto: Prospecto) => {
    actualizar(prospecto);
    // Si al enviarlo o devolverlo dejó de atenderlo, la lista se vuelve a pedir.
    if (!prospecto.puedeAtender) void cargar();
  };

  const handleEliminar = async () => {
    if (!eliminando) return;
    try {
      await ProspectosService.remove(eliminando.id);
      setData((actual) => (actual ?? []).filter((item) => item.id !== eliminando.id));
      toast("Prospecto eliminado", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo eliminar el prospecto", "error");
    }
  };

  const columns: Column<Prospecto>[] = [
    {
      header: "Prospecto",
      cell: (item) => (
        <AseguradoCell
          nombre={item.nombre}
          sub={
            item.telefono || <span className="font-medium text-amber-700">Falta el teléfono</span>
          }
        />
      ),
    },
    {
      header: "Interés",
      cell: (item) => (
        <TwoLines
          className="min-w-[9rem] max-w-[14rem]"
          main={item.productoInteres ?? <Dash />}
          sub={item.canal}
        />
      ),
    },
    {
      header: "Estado",
      cell: (item) => (
        <div className="min-w-[10rem] max-w-[14rem]">
          <StatusText {...prospectoMark(item)}>{item.estado}</StatusText>
          <div className="mt-0.5 pl-4 text-[12px] leading-4 text-slate-500">
            {item.motivoPerdida ??
              (item.linea === "ventas"
                ? null
                : `${lineaLabel(item.linea)}${item.envioPendiente ? ", sin atender" : ""}`)}
          </div>
        </div>
      ),
    },
    {
      header: "Próxima acción",
      cell: (item) => {
        if (!item.proximaAccion || !estaAbierto(item)) return <Dash />;
        const vencida = accionVencida(item);
        return (
          <TwoLines
            className="min-w-[10rem] max-w-[16rem]"
            main={item.proximaAccion.contenido}
            title={item.proximaAccion.contenido}
            sub={
              <span className={vencida ? "font-medium text-red-700" : undefined}>
                {vencida ? "Atrasada desde " : ""}
                {formatDate(item.proximaAccion.fecha)}
              </span>
            }
          />
        );
      },
    },
    {
      header: "Vendedor",
      cell: (item) => <TwoLines className="min-w-[8rem] max-w-[11rem]" main={item.vendedor} />,
    },
    {
      header: "Registrado",
      cell: (item) => <span className="whitespace-nowrap">{formatDate(item.fechaIngreso)}</span>,
    },
    {
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (item) => (
        <RowActions
          onEdit={item.puedeAtender ? () => setForm({ prospecto: item }) : undefined}
          onDelete={item.puedeEliminar ? () => setEliminando(item) : undefined}
          customActions={
            can(user, item.linea, "editar") &&
            item.puedeAtender &&
            item.telefono &&
            estaAbierto(item) ? (
              <RowActionButton
                icon={ArrowRightLeft}
                title="Convertir a gestión"
                onClick={() => setConvirtiendo(item)}
              />
            ) : undefined
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Prospectos"
        actions={
          puedeCrear && (
            <button type="button" onClick={() => setForm({})} className={buttonStyles.primary}>
              <Plus size={15} />
              Nuevo prospecto
            </button>
          )
        }
      />

      <FilterBar
        resultLabel={`${filtrados.length} ${filtrados.length === 1 ? "prospecto" : "prospectos"}`}
        onReset={() => setFiltros(FILTROS)}
        canReset={canReset}
      >
        <SearchFilter
          value={filtros.search}
          onChange={filtrar("search")}
          placeholder="Nombre, teléfono o correo"
        />
        <SelectFilter
          label="Estado"
          value={filtros.estado}
          onChange={filtrar("estado")}
          options={ESTADO_OPTIONS}
          className="sm:w-48"
        />
        <SelectFilter
          label="Lo atiende"
          value={filtros.linea}
          onChange={filtrar("linea")}
          options={LINEAS}
        />
        <SelectFilter
          label="Canal"
          value={filtros.canal}
          onChange={filtrar("canal")}
          options={canales}
        />
        {vendedores.length > 1 && (
          <SelectFilter
            label="Vendedor"
            value={filtros.vendedor}
            onChange={filtrar("vendedor")}
            options={vendedores}
          />
        )}
      </FilterBar>

      <DataTable
        data={rows}
        columns={columns}
        isLoading={data === null}
        onRowClick={(item) => abrir(item.id)}
        emptyMessage={canReset ? "No hay prospectos con estos filtros" : "No hay prospectos abiertos"}
        emptyDescription={
          puedeCrear
            ? "Registra uno con su nombre y teléfono para darle seguimiento."
            : "Aquí aparecen los que Comercial envía a tu área."
        }
        footer={footer}
      />

      <ProspectoDetailDrawer
        prospecto={form || convirtiendo ? null : abierto}
        onClose={() => abrir(null)}
        onChange={handleCambio}
        onEdit={(prospecto) => setForm({ prospecto })}
        onConvert={setConvirtiendo}
      />

      <ProspectoFormDrawer
        isOpen={form !== null}
        prospecto={form?.prospecto}
        onClose={() => setForm(null)}
        onSaved={handleGuardado}
        onVer={(id) => {
          setForm(null);
          abrir(id);
        }}
      />

      <ConvertirDrawer
        prospecto={convirtiendo}
        onClose={() => setConvirtiendo(null)}
        onConverted={({ prospecto, ruta }) => {
          setConvirtiendo(null);
          toast(`Gestión abierta para ${prospecto.nombre}`, "success");
          navigate(ruta);
        }}
      />

      <ConfirmDialog
        isOpen={eliminando !== null}
        onClose={() => setEliminando(null)}
        onConfirm={handleEliminar}
        title="Eliminar prospecto"
        message={`¿Eliminar a ${eliminando?.nombre ?? ""} y su historial? Esta acción no se puede deshacer. Si no se concretó, márcalo como perdido.`}
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
