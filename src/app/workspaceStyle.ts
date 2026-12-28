export type WorkspaceStyleScope='edit'|'design'|'tess'|'sim'|'diagram'|'precrease'|'generate';
type WorkspaceStyleBase=`zhezhi.${string}.v1`;

export function workspaceStyleKey(base:WorkspaceStyleBase,workspace:WorkspaceStyleScope):string {
  // The desktop preference service requires the version at the end of the key.
  return base.replace(/\.v1$/,`-${workspace}.v1`);
}

/** Settings saved before styles were separated supply the initial value of
 * each workspace. New edits only write the key of their own workspace. */
export function readWorkspaceStyle(storage:Pick<Storage,'getItem'>,base:WorkspaceStyleBase,workspace:WorkspaceStyleScope):string|null {
  return storage.getItem(workspaceStyleKey(base,workspace))??storage.getItem(base);
}
