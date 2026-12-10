export type {
  AppSettings,
  InstructorRoleSetting,
  LocationSetting,
  LocationType,
  RoleTone,
  UpdateSettingsInput,
} from "./types.ts";

export {
  DEFAULT_INSTRUCTOR_ROLES,
  DEFAULT_TAX_LIMIT,
  getSettings,
  updateSettings,
  withDefaults,
} from "./service.ts";
