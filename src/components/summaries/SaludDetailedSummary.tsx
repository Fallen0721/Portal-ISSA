import { VentaSalud } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

const getAmount = (item: VentaSalud) => item.primaNeta ?? 0;

export const SaludDetailedSummary = ({ data }: { data: VentaSalud[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={getAmount} />
);
