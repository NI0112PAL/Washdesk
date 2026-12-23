import { demoRepo } from "./demo-repo";
import { mongoRepo } from "./mongo-repo";
import type { Repo } from "./types";

export function getRepo(demo: boolean): Repo {
  return demo ? demoRepo : mongoRepo;
}
export type { Repo } from "./types";
