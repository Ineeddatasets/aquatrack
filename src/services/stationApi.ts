import { api } from "./api";
import type { StationContact } from "./types";

// GET /api/station (public) and PATCH /api/station (owner) -> StationContact
export const stationApi = {
  get: () => api.get<StationContact>("/station"),
  update: (body: StationContact) => api.patch<StationContact>("/station", body),
};
