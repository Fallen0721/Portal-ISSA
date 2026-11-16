import { VentaSalud } from "../../types/models";
import { WorkflowDetailedSummary } from "./WorkflowDetailedSummary";

export const SaludDetailedSummary = ({ data }: { data: VentaSalud[] }) => (
  <WorkflowDetailedSummary data={data} amountLabel="Prima Neta" getAmount={(item) => item.primaNeta ?? 0} />
);
