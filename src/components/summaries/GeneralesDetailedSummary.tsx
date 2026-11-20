import { VentaGenerales } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

const getAmount = (item: VentaGenerales) => item.primaNeta ?? 0;

export const GeneralesDetailedSummary = ({ data }: { data: VentaGenerales[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={getAmount} />
);
