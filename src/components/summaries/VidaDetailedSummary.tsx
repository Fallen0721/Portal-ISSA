import { VentaVida } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

const getAmount = (item: VentaVida) => item.primaBasica ?? 0;

export const VidaDetailedSummary = ({ data }: { data: VentaVida[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Básica" getAmount={getAmount} />
);
