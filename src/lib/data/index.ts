import { demoRepo } from "./demo-repo";
import { supabaseRepo } from "./supabase-repo";
import type { Repo } from "./types";

export function getRepo(demo: boolean): Repo {
  return demo ? demoRepo : supabaseRepo;
}
export type { Repo } from "./types";
