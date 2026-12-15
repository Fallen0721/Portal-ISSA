import { useMemo } from "react";
import { Venta } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { Section } from "../ui/Section";
import { cn } from "../ui/cn";
import { tableStyles } from "../ui/styles";

interface VendorDetailSummaryProps {
  data: Venta[];
}

export const VendorDetailSummary = ({ data }: VendorDetailSummaryProps) => {
  const rows = useMemo(() => {
    const vendorMap = new Map<string, Venta[]>();
    for (const venta of data) {
      const key = venta.vendedor || "Sin vendedor";
      if (!vendorMap.has(key)) vendorMap.set(key, []);
      vendorMap.get(key)!.push(venta);
    }

    return Array.from(vendorMap.entries())
      .map(([vendedor, ventas]) => {
        const ventasL = ventas.filter((v) => v.moneda === "L");
        const ventasD = ventas.filter((v) => v.moneda === "$");
        return {
          vendedor,
          totalVentas: ventas.length,
          polizasL: ventasL.length,
          primaL: ventasL.reduce((s, v) => s + v.primaNetaAnual, 0),
          polizasD: ventasD.length,
          primaD: ventasD.reduce((s, v) => s + v.primaNetaAnual, 0),
        };
      })
      .sort((a, b) => b.totalVentas - a.totalVentas);
  }, [data]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          totalVentas: acc.totalVentas + r.totalVentas,
          polizasL: acc.polizasL + r.polizasL,
          primaL: acc.primaL + r.primaL,
          polizasD: acc.polizasD + r.polizasD,
          primaD: acc.primaD + r.primaD,
        }),
        { totalVentas: 0, polizasL: 0, primaL: 0, polizasD: 0, primaD: 0 },
      ),
    [rows],
  );

  if (rows.length === 0) return null;

  const th = cn(tableStyles.th, "text-right");
  const td = cn(tableStyles.td, tableStyles.num, "whitespace-nowrap");
  const tf = cn(tableStyles.tfoot, tableStyles.num, "whitespace-nowrap");

  return (
    <Section title="Ventas por vendedor" bodyClassName="p-0" data-pdf-page-section>
      <div className={tableStyles.wrapper}>
        <table className={cn(tableStyles.table, "min-w-[680px]")}>
          <thead>
            <tr>
              <th className={tableStyles.th}>Vendedor</th>
              <th className={th}>Total pólizas</th>
              <th className={th}>Pólizas (L)</th>
              <th className={th}>Prima neta (L)</th>
              <th className={th}>Pólizas ($)</th>
              <th className={th}>Prima neta ($)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.vendedor} className={tableStyles.row}>
                <td className={cn(tableStyles.td, "text-slate-900")}>{row.vendedor}</td>
                <td className={td}>{row.totalVentas}</td>
                <td className={td}>{row.polizasL}</td>
                <td className={td}>{formatCurrency(row.primaL, "L")}</td>
                <td className={td}>{row.polizasD}</td>
                <td className={td}>{formatCurrency(row.primaD, "$")}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className={tableStyles.tfoot}>Total</td>
              <td className={tf}>{totals.totalVentas}</td>
              <td className={tf}>{totals.polizasL}</td>
              <td className={tf}>{formatCurrency(totals.primaL, "L")}</td>
              <td className={tf}>{totals.polizasD}</td>
              <td className={tf}>{formatCurrency(totals.primaD, "$")}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Section>
  );
};
