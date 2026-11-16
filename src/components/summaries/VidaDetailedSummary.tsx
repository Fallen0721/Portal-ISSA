import { VentaVida } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

export const VidaDetailedSummary = ({ data }: { data: VentaVida[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Básica" getAmount={(item) => item.primaBasica ?? 0} />
);
