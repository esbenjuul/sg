export type {
  InstructorRole,
  Sport,
  Team,
  TeamDetails,
  TeamInput,
  TeamStatus,
  TrainingSession,
  TrainingSessionInput,
  UserTeamSummary,
} from "./types.ts";

export {
  createTeam,
  deleteTeam,
  getLocationUsage,
  getNumberOfTeams,
  getRoleUsage,
  getTeamBySlug,
  getTeams,
  summariseUserTeams,
  toSlug,
  updateTeam,
} from "./service.ts";
