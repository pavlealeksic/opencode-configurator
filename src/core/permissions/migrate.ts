import { applyEdit } from '../config/parser';
import type { LoadedDocument } from '../config/types';

export interface PermissionRule {
  action: string;
  resource: string;
  effect: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Flatten the legacy `permission` object into v2 ruleset entries. */
export function legacyObjectToRuleset(legacy: unknown): PermissionRule[] {
  if (!isPlainObject(legacy)) return [];
  const rules: PermissionRule[] = [];
  for (const [action, target] of Object.entries(legacy)) {
    if (typeof target === 'string') {
      rules.push({ action, resource: '*', effect: target });
    } else if (isPlainObject(target)) {
      for (const [resource, effect] of Object.entries(target)) {
        if (typeof effect === 'string') rules.push({ action, resource, effect });
      }
    }
  }
  return rules;
}

/**
 * Build the new document text: set the v2 `permissions` ruleset and optionally remove
 * the legacy `permission` object in the same atomic edit.
 */
export function permissionsText(doc: LoadedDocument, rules: PermissionRule[], removeLegacy: boolean): string {
  let text = applyEdit(doc.text, ['permissions'], rules, 'set', doc.indent, doc.eol).text;
  if (removeLegacy) {
    text = applyEdit(text, ['permission'], undefined, 'delete', doc.indent, doc.eol).text;
  }
  return text;
}
