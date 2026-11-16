import { VentaGenerales } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

export const GeneralesDetailedSummary = ({ data }: { data: VentaGenerales[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={(item) => item.primaNeta ?? 0} />
);
