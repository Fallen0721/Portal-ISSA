import { Venta } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

const getAmount = (item: Venta) => item.primaNetaAnual;

export const DetailedSummary = ({ data }: { data: Venta[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={getAmount} />
);
