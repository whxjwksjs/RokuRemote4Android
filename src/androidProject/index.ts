import type { ProjectFile } from '../utils/rokuEcp';
import { CONFIG_AND_MANIFEST_FILES } from './configFiles';
import { DATA_AND_NETWORK_FILES } from './dataFiles';
import { VM_AND_THEME_FILES } from './vmAndThemeFiles';
import { COMPOSE_UI_FILES } from './composeUiFiles';
import { DIAGNOSTICS_FILES } from './diagnosticsFiles';

export const ANDROID_PROJECT_FILES: ProjectFile[] = [
  ...CONFIG_AND_MANIFEST_FILES,
  ...DATA_AND_NETWORK_FILES,
  ...VM_AND_THEME_FILES,
  ...COMPOSE_UI_FILES,
  ...DIAGNOSTICS_FILES,
];

export const PROJECT_ROOT_NAME = 'RokuCompose';
