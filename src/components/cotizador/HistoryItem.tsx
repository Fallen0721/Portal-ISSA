import {
  FileDown,
  FolderOpen,
  RefreshCcw,
  Send,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { Cotizacion } from "../../types/models";
import { getPlanById, calculateTripDays, formatUSD } from "./helpers";
import { statusConfig } from "./constants";
import { StatusText } from "../ui/StatusText";
import { buttonStyles, surface } from "../ui/styles";

interface HistoryItemProps {
  quote: Cotizacion;
  onOpen: (quote: Cotizacion) => void;
  onDownload: (quote: Cotizacion) => void;
  onMarkFollowUp: (quote: Cotizacion) => void;
  /** Sin permiso para registrar ventas no se ofrece. */
  onConvert?: (quote: Cotizacion) => void;
  onDiscard: (quote: Cotizacion) => void;
}

export const HistoryItem = ({
  quote,
  onOpen,
  onDownload,
  onMarkFollowUp,
  onConvert,
  onDiscard,
}: HistoryItemProps) => {
  const selectedPlan = getPlanById(quote.selectedPlanId);
  const recommendedQuote =
    quote.quotes.find((item) => item.id === quote.recommendedQuoteId) ??
    [...quote.quotes].sort((a, b) => a.price - b.price)[0];
  const tripDays = calculateTripDays(quote.formData);

  const status = statusConfig[quote.status];

  return (
    <article className={surface}>
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-[14px] font-semibold leading-5 text-slate-900">{quote.formData.fullName}</h3>
            <StatusText kind={status.kind} tone={status.tone} className="text-[13px]">
              {status.label}
            </StatusText>
          </div>
          <p className="mt-0.5 text-[12px] leading-4 text-slate-500">
            Actualizada el {format(parseISO(quote.updatedAt), "dd/MM/yyyy HH:mm")}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-[20px] leading-6 text-slate-900 tabular-nums">
            {recommendedQuote ? formatUSD(recommendedQuote.price) : "—"}
          </p>
          <p className="text-[12px] leading-4 text-slate-500">
            {recommendedQuote
              ? `Mejor opción: ${recommendedQuote.provider} · ${recommendedQuote.productName}`
              : "Sin recomendación"}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-4 py-3 text-[14px] leading-5 text-slate-800 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-[12px] leading-4 text-slate-500">Plan</dt>
          <dd>{selectedPlan?.name || quote.selectedPlanId}</dd>
        </div>
        <div>
          <dt className="text-[12px] leading-4 text-slate-500">Destino</dt>
          <dd>{quote.formData.destination}</dd>
        </div>
        <div>
          <dt className="text-[12px] leading-4 text-slate-500">Viaje</dt>
          <dd className="tabular-nums">
            {format(parseISO(quote.formData.departureDate), "dd/MM/yyyy")} –{" "}
            {format(parseISO(quote.formData.returnDate), "dd/MM/yyyy")}
            <span className="text-slate-500"> · {tripDays} días</span>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[12px] leading-4 text-slate-500">Contacto</dt>
          <dd className="[overflow-wrap:anywhere]">{quote.formData.email}</dd>
          <dd className="tabular-nums">{quote.formData.phone}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-2.5">
        <button type="button" onClick={() => onOpen(quote)} className={buttonStyles.secondary}>
          <FolderOpen size={15} />
          Reabrir
        </button>
        <button type="button" onClick={() => onDownload(quote)} className={buttonStyles.secondary}>
          <FileDown size={15} />
          PDF
        </button>
        {quote.status !== "en_seguimiento" && quote.status !== "convertida" && (
          <button type="button" onClick={() => onMarkFollowUp(quote)} className={buttonStyles.secondary}>
            <RefreshCcw size={15} />
            Seguimiento
          </button>
        )}
        {quote.status !== "descartada" && quote.status !== "convertida" && (
          <button type="button" onClick={() => onDiscard(quote)} className={buttonStyles.dangerOutline}>
            <Trash2 size={15} />
            Descartar
          </button>
        )}
        {onConvert && !quote.convertedVentaId && quote.status !== "descartada" && (
          <button type="button" onClick={() => onConvert(quote)} className={`${buttonStyles.primary} sm:ml-auto`}>
            <Send size={15} />
            Convertir a venta
          </button>
        )}
      </div>
    </article>
  );
};
