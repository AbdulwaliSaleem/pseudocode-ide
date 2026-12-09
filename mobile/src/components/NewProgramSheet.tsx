/**
 * Asks what to make when you tap + (Code tab, Programs tab): a pseudocode program or a Markdown note.
 * App only; the website names the file instead (.pseudo or .md).
 */
import React from 'react';

import { ActionSheet } from '@/components/ActionSheet';
import { allowNewProgram } from '@/plan/plan';
import { usePrograms } from '@/state/ProgramsProvider';
import { useT } from '@/i18n';

export type NewKind = 'pseudo' | 'note';

export function NewProgramSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated?: (kind: NewKind) => void }) {
  const t = useT();
  const { create, programs } = usePrograms();
  return (
    <ActionSheet visible={visible} onClose={onClose} title={t('Create new')} actions={[
      { icon: 'code-slash-outline', label: t('Pseudocode program'), hint: t('Write and run Cambridge 2210 / 0478 pseudocode'), onPress: async () => { if (!(await allowNewProgram(programs.length))) return; create(); onCreated?.('pseudo'); } },
      { icon: 'document-text-outline', label: t('Markdown note'), hint: t('A Markdown file for your own notes'), onPress: async () => { if (!(await allowNewProgram(programs.length))) return; create({ name: 'notes.md', code: '# My notes\n\n' }); onCreated?.('note'); } },
    ]} />
  );
}
