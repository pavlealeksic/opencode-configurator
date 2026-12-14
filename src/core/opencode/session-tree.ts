export interface TreeSession {
  id: string;
  parentID?: string;
  created: number;
}

export interface TreeRow<T extends TreeSession> {
  session: T;
  depth: number;
}

/**
 * Build a parent/child tree from `parentID` only. Unknown parents and cycles are
 * rendered as roots rather than dropped or guessed.
 */
export function buildSessionTree<T extends TreeSession>(sessions: T[]): Array<TreeRow<T>> {
  const ids = new Set(sessions.map((session) => session.id));
  const children = new Map<string, T[]>();
  const roots: T[] = [];

  for (const session of sessions) {
    if (session.parentID && ids.has(session.parentID)) {
      const list = children.get(session.parentID) ?? [];
      list.push(session);
      children.set(session.parentID, list);
    } else {
      roots.push(session);
    }
  }

  const sort = (list: T[]): T[] => [...list].sort((a, b) => a.created - b.created);
  const rows: Array<TreeRow<T>> = [];
  const seen = new Set<string>();

  const visit = (session: T, depth: number): void => {
    if (seen.has(session.id)) return;
    seen.add(session.id);
    rows.push({ session, depth });
    for (const child of sort(children.get(session.id) ?? [])) visit(child, depth + 1);
  };

  for (const root of sort(roots)) visit(root, 0);
  for (const session of sort(sessions)) if (!seen.has(session.id)) visit(session, 0);
  return rows;
}
