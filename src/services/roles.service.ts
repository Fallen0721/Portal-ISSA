import type { Role, RoleInput } from "../types/models";
import { apiRequest } from "./api.service";

const path = (key: string) => `/api/roles/${encodeURIComponent(key)}`;

export const RolesService = {
  getAll: () => apiRequest<Role[]>("/api/roles"),
  create: (input: RoleInput) => apiRequest<Role>("/api/roles", { method: "POST", body: input }),
  update: (key: string, input: RoleInput) =>
    apiRequest<Role>(path(key), { method: "PUT", body: input }),
  remove: (key: string) => apiRequest<{ ok: boolean }>(path(key), { method: "DELETE" }),
};
