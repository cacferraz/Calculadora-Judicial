import selic from "@/data/selic.json";
import ipca from "@/data/ipca.json";
import ipca15 from "@/data/ipca15.json";
import type { Indices } from "./calc";

/** Base embutida (SGS/BCB: séries 4390, 433 e 7478), usada como reserva offline. */
export const INDICES_EMBUTIDOS: Indices = {
  selic: selic as Record<string, number>,
  ipca: ipca as Record<string, number>,
  ipca15: ipca15 as Record<string, number>,
};
