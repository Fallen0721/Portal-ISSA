const Pulse = ({ className = "" }: { className?: string }) => (
  <div className={`animate-pulse rounded bg-slate-200/70 ${className}`} />
);

/** Cuerpo del reporte mientras carga una línea. */
export const DashboardBodySkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Cargando reporte">
    <Pulse className="h-20 w-full" />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Pulse className="h-96 lg:col-span-2" />
      <Pulse className="h-96" />
    </div>
  </div>
);

export const DashboardSkeleton = () => (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <div className="space-y-2">
        <Pulse className="h-7 w-56" />
        <Pulse className="h-4 w-40" />
      </div>
      <Pulse className="h-8 w-64 max-sm:hidden" />
    </div>
    <Pulse className="h-[74px] w-full" />
    <DashboardBodySkeleton />
  </div>
);
