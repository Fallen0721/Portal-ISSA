import { Venta } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

export const DetailedSummary = ({ data }: { data: Venta[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={(item) => item.primaNetaAnual} />
);
