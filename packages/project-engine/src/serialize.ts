import { projectSchema, projectDuration, framesToSeconds, fpsValue, newId, SCHEMA_VERSION, type Project, type ProjectSummary } from '@ove/shared-types';

export class ProjectFormatError extends Error {
  override name = 'ProjectFormatError';
}

type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;
/** migrations[n] upgrades a version-n document to version n+1. */
const migrations: Record<number, Migration> = {};

/** Validates untrusted JSON and upgrades older documents. */
export function parseProject(input: unknown): Project {
  let doc: unknown = input;
  if (typeof input === 'string') {
    try {
      doc = JSON.parse(input);
    } catch {
      throw new ProjectFormatError('This file is not a valid project (it is not JSON).');
    }
  }
  if (!doc || typeof doc !== 'object') throw new ProjectFormatError('This file is not a valid project.');
  let obj = doc as Record<string, unknown>;
  let version = obj.schemaVersion as number;
  if (typeof version !== 'number') throw new ProjectFormatError('This file has no project version.');
  if (version > SCHEMA_VERSION)
    throw new ProjectFormatError('This project was made with a newer version of the editor. Update to open it.');
  while (version < SCHEMA_VERSION) {
    const m = migrations[version];
    if (!m) throw new ProjectFormatError(`Projects from version ${version} are not supported.`);
    obj = { ...m(obj), schemaVersion: version + 1 };
    version = version + 1;
  }
  const res = projectSchema.safeParse(obj);
  if (!res.success) {
    const i = res.error.issues[0];
    throw new ProjectFormatError(`Project data is damaged: ${i?.path.join('.')} ${i?.message}`);
  }
  return res.data;
}

export const serializeProject = (p: Project): string => JSON.stringify(p, null, 2);

export function duplicateProject(p: Project, name = `${p.name} copy`): Project {
  const now = Date.now();
  return { ...structuredClone(p), id: newId(), name: name.slice(0, 200), createdAt: now, modifiedAt: now };
}

export const summarize = (p: Project, thumbnail: string | null): ProjectSummary => ({
  id: p.id, name: p.name, modifiedAt: p.modifiedAt, width: p.settings.width, height: p.settings.height,
  fps: fpsValue(p.settings.fps), durationSeconds: framesToSeconds(projectDuration(p.tracks), p.settings.fps), thumbnail,
});
