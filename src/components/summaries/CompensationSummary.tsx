import React, { useMemo, useState } from "react";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { addMonths, endOfDay, endOfMonth, isSameMonth, isSameYear, startOfMonth, subMonths } from "date-fns";
import {
  CompensationService,
  CompensationTier,
  DIRECT_CROSS_LEMPIRA_TIERS,
  FUSIONA2_LEMPIRA_TIERS,
  getCurrentTier,
  getNextTier,
  USD_PROGRESS_TIERS,
  VendorLempiraScheme,
  VendorCompensationSnapshot,
} from "../../services/compensation.service";
import { Venta } from "../../types/models";
import { formatCurrency, formatNumber } from "../../utils/format";
import { Section } from "../ui/Section";
import { EmptyNotice } from "../ui/EmptyNotice";
import { cn } from "../ui/cn";
import { buttonStyles, tableStyles } from "../ui/styles";

interface CompensationSummaryProps {
  allVentas: Venta[];
  isVendorView: boolean;
}

const formatPercent = (rate: number) => `${(rate * 100).toFixed(2)}%`;
const formatCompact = (amount: number) =>
  new Intl.NumberFormat("es-HN", {
    maximumFractionDigits: 0,
  }).format(amount);

const getLempiraProgressConfig = (scheme: VendorLempiraScheme) => {
  if (scheme === "fusiona2") {
    return {
      title: "Meta Lempiras Fusiona2",
      tiers: FUSIONA2_LEMPIRA_TIERS,
      emptyLabel: "Sin escala Fusiona2 activa",
      maxLabel: "Ya alcanzaste la escala máxima Fusiona2.",
      nextPrefix: "Próxima meta",
      remainingPrefix: "Te faltan",
      remainingSuffix: "para activar la siguiente meta Fusiona2.",
    };
  }

  return {
    title: "Meta Lempiras Directa/Cruzada",
    tiers: DIRECT_CROSS_LEMPIRA_TIERS,
    emptyLabel: "Sin escala Directa/Cruzada activa",
    maxLabel: "Ya alcanzaste la escala máxima Directa/Cruzada.",
    nextPrefix: "Próxima meta",
    remainingPrefix: "Te faltan",
    remainingSuffix: "para activar la siguiente meta Directa/Cruzada.",
  };
};

const getProgressWidth = (value: number, tiers: CompensationTier[]) => {
  const currentTier = getCurrentTier(value, tiers);
  const nextTier = getNextTier(value, tiers);

  if (!nextTier && tiers.length > 0) {
    return 100;
  }

  const baseThreshold = currentTier?.threshold ?? 0;
  const targetThreshold = nextTier?.threshold ?? tiers[0]?.threshold ?? 1;
  const range = Math.max(1, targetThreshold - baseThreshold);
  const progressValue = Math.max(0, value - baseThreshold);
  return Math.min(100, (progressValue / range) * 100);
};

const ProgressCard = ({
  title,
  currentValue,
  currentValueLabel,
  currentTierLabel,
  nextTierLabel,
  remainingLabel,
  creditedLabel,
  progress,
}: {
  title: string;
  currentValue: string;
  currentValueLabel: string;
  currentTierLabel: string;
  nextTierLabel: string;
  remainingLabel: string;
  creditedLabel: string;
  progress: number;
}) => (
  <div className="bg-white p-4">
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div>
        <p className="text-[12px] leading-4 tracking-[0.32px] text-slate-600">{title}</p>
        <p className="mt-1 text-[20px] leading-7 text-slate-900 tabular-nums">{currentValue}</p>
        <p className="text-[12px] leading-4 tracking-[0.32px] text-slate-500">{currentValueLabel}</p>
      </div>
      <div>
        <p className="text-[12px] leading-4 tracking-[0.32px] text-slate-600">Bono acreditable</p>
        <p className="mt-1 text-[20px] leading-7 text-slate-900 tabular-nums">{creditedLabel}</p>
      </div>
    </div>
    <div aria-hidden className="mt-3 h-1.5 bg-slate-200">
      <div className="h-1.5 bg-primary-600" style={{ width: `${progress}%` }} />
    </div>
    <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-[12px] leading-4 text-slate-600">
      <span>{currentTierLabel}</span>
      <span>{nextTierLabel}</span>
    </div>
    <p className="mt-2 text-[13px] leading-5 text-slate-700">{remainingLabel}</p>
  </div>
);

const VendorCompensationProgress = ({
  vendor,
}: {
  vendor: VendorCompensationSnapshot;
}) => {
  const usdCurrentTier = getCurrentTier(vendor.usdBase, USD_PROGRESS_TIERS);
  const usdNextTier = getNextTier(vendor.usdBase, USD_PROGRESS_TIERS);
  const usdProgress = getProgressWidth(vendor.usdBase, USD_PROGRESS_TIERS);
  const usdRemaining = usdNextTier
    ? usdNextTier.threshold - vendor.usdBase
    : 0;
  const lempiraConfig = getLempiraProgressConfig(vendor.lempiraScheme);
  const lempiraCurrentTier = getCurrentTier(
    vendor.lempiraProduction,
    lempiraConfig.tiers,
  );
  const lempiraNextTier = getNextTier(
    vendor.lempiraProduction,
    lempiraConfig.tiers,
  );
  const lempiraProgress = getProgressWidth(
    vendor.lempiraProduction,
    lempiraConfig.tiers,
  );
  const lempiraRemaining = lempiraNextTier
    ? lempiraNextTier.threshold - vendor.lempiraProduction
    : 0;

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded border border-slate-200 bg-slate-200 xl:grid-cols-2">
      <ProgressCard
        title="Meta USD"
        currentValue={formatCurrency(vendor.usdBase, "$")}
        currentValueLabel={`${formatNumber(vendor.usdEligibleSales)} venta(s) nuevas elegibles registradas`}
        currentTierLabel={
          usdCurrentTier
            ? `Tramo actual ${formatPercent(usdCurrentTier.rate)}`
            : "Sin tramo activo"
        }
        nextTierLabel={
          usdNextTier
            ? `Próximo ${formatCurrency(usdNextTier.threshold, "$")}`
            : "Tope máximo alcanzado"
        }
        remainingLabel={
          usdNextTier
            ? `Te faltan ${formatCurrency(usdRemaining, "$")} para llegar al siguiente tramo.`
            : "Ya alcanzaste el tramo máximo de bonificación en USD."
        }
        creditedLabel={formatCurrency(vendor.usdBonus, "$")}
        progress={usdProgress}
      />

      <ProgressCard
        title={lempiraConfig.title}
        currentValue={formatCurrency(vendor.lempiraProduction, "L")}
        currentValueLabel={`${formatNumber(vendor.lempiraEligibleSales)} venta(s) nuevas elegibles registradas`}
        currentTierLabel={
          lempiraCurrentTier
            ? `Escala actual ${formatPercent(lempiraCurrentTier.rate)}`
            : lempiraConfig.emptyLabel
        }
        nextTierLabel={
          lempiraNextTier
            ? `${lempiraConfig.nextPrefix} ${formatCurrency(lempiraNextTier.threshold, "L")}`
            : "Tope máximo alcanzado"
        }
        remainingLabel={
          lempiraNextTier
            ? `${lempiraConfig.remainingPrefix} L ${formatCompact(lempiraRemaining)} ${lempiraConfig.remainingSuffix}`
            : lempiraConfig.maxLabel
        }
        creditedLabel={formatCurrency(vendor.lempiraBonus, "L")}
        progress={lempiraProgress}
      />
    </div>
  );
};

const formatMonthLabel = (date: Date) =>
  new Intl.DateTimeFormat("es-HN", { month: "long", year: "numeric" }).format(date);

export const CompensationSummary = ({
  allVentas,
  isVendorView,
}: CompensationSummaryProps) => {
  const [expandedVendor, setExpandedVendor] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));

  const now = new Date();
  const isCurrentMonth = isSameMonth(selectedMonth, now) && isSameYear(selectedMonth, now);

  const snapshot = useMemo(
    () => CompensationService.getSnapshot(allVentas, "mes", endOfDay(endOfMonth(selectedMonth))),
    [allVentas, selectedMonth],
  );

  const prevMonth = () => setSelectedMonth((m) => startOfMonth(subMonths(m, 1)));
  const nextMonth = () => {
    if (!isCurrentMonth) setSelectedMonth((m) => startOfMonth(addMonths(m, 1)));
  };

  const MonthNav = (
    <div className="flex items-center gap-1" data-pdf-exclude>
      <button type="button" onClick={prevMonth} className={buttonStyles.icon} aria-label="Mes anterior">
        <ChevronLeft size={16} />
      </button>
      <span className="min-w-[128px] text-center text-[13px] font-medium text-slate-800">
        {formatMonthLabel(selectedMonth)}
      </span>
      <button
        type="button"
        onClick={nextMonth}
        disabled={isCurrentMonth}
        className={buttonStyles.icon}
        aria-label="Mes siguiente"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );

  if (snapshot.vendors.length === 0) {
    return (
      <Section title="Compensación estimada" actions={MonthNav} data-pdf-page-section>
        <EmptyNotice compact title="Sin ventas elegibles para compensación en este mes" />
      </Section>
    );
  }

  if (isVendorView) {
    const vendor = snapshot.vendors[0] ?? snapshot.totals;

    return (
      <Section
        title="Tu compensación estimada"
        description={`${formatMonthLabel(selectedMonth)} · ${vendor.vendedor}`}
        actions={MonthNav}
        data-pdf-page-section
      >
        <VendorCompensationProgress vendor={vendor} />
      </Section>
    );
  }

  const th = cn(tableStyles.th, "text-right");
  const td = cn(tableStyles.td, tableStyles.num, "whitespace-nowrap");
  const tf = cn(tableStyles.tfoot, tableStyles.num, "whitespace-nowrap");

  return (
    <Section
      title="Compensación por vendedor"
      description={`Bono estimado de ${formatMonthLabel(selectedMonth)}, en dólares y lempiras.`}
      actions={MonthNav}
      bodyClassName="p-0"
      data-pdf-page-section
    >
      <div className={tableStyles.wrapper}>
        <table className={cn(tableStyles.table, "min-w-[760px]")}>
          <thead>
            <tr>
              <th className={tableStyles.th}>Vendedor</th>
              <th className={th}>Ventas USD</th>
              <th className={th}>Base USD</th>
              <th className={th}>Bonificación USD</th>
              <th className={th}>Producción L</th>
              <th className={th}>% Escala L</th>
              <th className={th}>Bonificación L</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.vendors.map((vendor) => {
              const isExpanded = expandedVendor === vendor.ownerUserId;
              const toggle = () => setExpandedVendor(isExpanded ? null : vendor.ownerUserId);
              return (
                <React.Fragment key={vendor.ownerUserId}>
                  <tr onClick={toggle} className={cn(tableStyles.row, "cursor-pointer")}>
                    <td className={tableStyles.td}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle();
                        }}
                        className="inline-flex items-center gap-1.5 text-left text-slate-900"
                      >
                        <ChevronRight
                          size={14}
                          className={cn("text-slate-500 transition-transform", isExpanded && "rotate-90")}
                        />
                        {vendor.vendedor}
                      </button>
                    </td>
                    <td className={td}>{vendor.usdEligibleSales}</td>
                    <td className={td}>{formatCurrency(vendor.usdBase, "$")}</td>
                    <td className={td}>{formatCurrency(vendor.usdBonus, "$")}</td>
                    <td className={td}>{formatCurrency(vendor.lempiraProduction, "L")}</td>
                    <td className={td}>{formatPercent(vendor.lempiraRate)}</td>
                    <td className={td}>{formatCurrency(vendor.lempiraBonus, "L")}</td>
                  </tr>
                  {isExpanded && (
                    <tr>
                      <td colSpan={7} className="border-b border-slate-200 bg-slate-50 p-4">
                        <VendorCompensationProgress vendor={vendor} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className={tableStyles.tfoot}>Total</td>
              <td className={tf}>{snapshot.totals.usdEligibleSales}</td>
              <td className={tf}>{formatCurrency(snapshot.totals.usdBase, "$")}</td>
              <td className={tf}>{formatCurrency(snapshot.totals.usdBonus, "$")}</td>
              <td className={tf}>{formatCurrency(snapshot.totals.lempiraProduction, "L")}</td>
              <td className={tf}>{formatPercent(snapshot.totals.lempiraRate)}</td>
              <td className={tf}>{formatCurrency(snapshot.totals.lempiraBonus, "L")}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
};
