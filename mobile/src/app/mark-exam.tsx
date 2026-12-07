/**
 * Mark an exam (teachers): the questions from a school exam, one student's answers and, if they have one, the
 * mark scheme. Each can be typed or added as photos / PDFs. The buddy marks it (api/buddy.js mode "exam"): with the
 * scheme when given, otherwise it writes Cambridge-style marking points first, like practice questions.
 * Nothing is saved; the result stays on screen to share. Website version: js/classroom.js renderExam.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { ReportButton } from '@/components/ReportButton';
import { ActionSheet } from '@/components/ActionSheet';
import { Button, Card, READABLE } from '@/components/ui';
import { useKeyboardPad } from '@/lib/useKeyboardPad';
import { examReport, requestExamMark, type ExamResult } from '@/practice/api';
import { MAX_B64, pickDocument, pickPhoto, type Picked } from '@/practice/pickFile';
import { useAuth } from '@/state/AuthProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useRtlText, useT } from '@/i18n';

type Key = 'questions' | 'answers' | 'scheme';
const MAX_FILES = 10;

export default function MarkExamScreen() {
  const { colors: c, settings, update } = useSettings();
  // Opening it once removes its "New" label (src/lib/whatsNew.ts).
  useEffect(() => { if (!settings.seenNew.includes('markExam')) update({ seenNew: [...settings.seenNew, 'markExam'] }); }, [settings.seenNew, update]);
  const t = useT();
  const rtl = useRtlText();
  const { profile } = useAuth();
  const [keyboardBox, keyboardPad] = useKeyboardPad();
  const [text, setText] = useState<Record<Key, string>>({ questions: '', answers: '', scheme: '' });
  const [files, setFiles] = useState<Record<Key, Picked[]>>({ questions: [], answers: [], scheme: [] });
  const [adding, setAdding] = useState<Key | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [result, setResult] = useState<ExamResult | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  if (profile?.role !== 'teacher') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 14 }}>
        <Text style={[{ color: c.text2 }, rtl]}>{t('Exam marking is for teachers. Sign in with a teacher account to use it.')}</Text>
      </View>
    );
  }

  const parts: { key: Key; label: string; hint: string }[] = [
    { key: 'questions', label: t('Exam questions'), hint: t('Type or paste the questions, or add photos or PDFs of the paper.') },
    { key: 'answers', label: t("Student's answers"), hint: t("Type the answers, or add photos of the student's answer sheets.") },
    { key: 'scheme', label: t('Mark scheme (optional)'), hint: t('Without one, the buddy writes its own Cambridge-style mark scheme, like it does for practice questions.') },
  ];
  const allFiles = [...files.questions, ...files.answers, ...files.scheme];

  const add = async (key: Key, how: 'camera' | 'library' | 'file') => {
    setMsg('');
    if (allFiles.length >= MAX_FILES) { setMsg(t('Use at most {n} photos or PDFs in total.', { n: MAX_FILES })); return; }
    try {
      const f = how === 'file' ? await pickDocument() : await pickPhoto(how);
      if (!f) return;
      if (allFiles.reduce((a, x) => a + x.data.length, 0) + f.data.length > MAX_B64) { setMsg(t('The files are too big together. Use fewer pages, or photos instead of PDFs.')); return; }
      setFiles((s) => ({ ...s, [key]: [...s[key], f] }));
    } catch (e) { setMsg((e as Error).message); }
  };
  const remove = (key: Key, i: number) => setFiles((s) => ({ ...s, [key]: s[key].filter((_, j) => j !== i) }));
  const section = (k: Key) => ({ text: text[k], files: files[k].map(({ mime, data }) => ({ mime, data })) });

  const mark = async () => {
    setMsg('');
    if (!text.questions.trim() && !files.questions.length) { setMsg(t('Add the exam questions first.')); return; }
    if (!text.answers.trim() && !files.answers.length) { setMsg(t("Add the student's answers first.")); return; }
    setBusy(true);
    try {
      setResult(await requestExamMark({ questions: section('questions'), answers: section('answers'), scheme: section('scheme') }));
      setOpen(null);
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const reset = () => { setResult(null); setText({ questions: '', answers: '', scheme: '' }); setFiles({ questions: [], answers: [], scheme: [] }); };
  const box = [styles.box, { color: c.text, borderColor: c.line2, backgroundColor: c.panel }];

  return (
    <View ref={keyboardBox} style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardPad }}>
      <ScrollView contentContainerStyle={[{ padding: 14, gap: 10, paddingBottom: 40 }, READABLE]} keyboardShouldPersistTaps="handled">
        {!result && (
          <>
            <Text style={[{ color: c.text2, lineHeight: 20 }, rtl]}>
              {t("The buddy marks one student's exam for Cambridge O Level 2210 or IGCSE 0478. Check the marks before you use them.")}
            </Text>
            {parts.map((p) => (
              <Card key={p.key}>
                <Text accessibilityRole="header" style={{ color: c.text, fontWeight: '700' }}>{p.label}</Text>
                <TextInput value={text[p.key]} onChangeText={(v) => setText((s) => ({ ...s, [p.key]: v }))} multiline maxLength={30000} textAlignVertical="top"
                  accessibilityLabel={p.label} placeholder={p.hint} placeholderTextColor={c.muted} style={[box, { minHeight: p.key === 'scheme' ? 80 : 110 }]} />
                <View style={styles.chips}>
                  {files[p.key].map((f, i) => (
                    <Pressable key={`${f.name}-${i}`} onPress={() => remove(p.key, i)} accessibilityRole="button" accessibilityLabel={t('Remove {name}', { name: f.name })}
                      style={[styles.chip, { borderColor: c.line, backgroundColor: c.panel2 }]}>
                      <Ionicons name={f.mime === 'application/pdf' ? 'document-outline' : 'image-outline'} size={14} color={c.text2} />
                      <Text style={{ color: c.text2, fontSize: 12.5, maxWidth: 160 }} numberOfLines={1}>{f.name}</Text>
                      <Ionicons name="close" size={14} color={c.muted} />
                    </Pressable>
                  ))}
                  <Button label={t('Add photos or PDFs')} small onPress={() => setAdding(p.key)} icon={<Ionicons name="attach" size={15} color={c.text} />} />
                </View>
              </Card>
            ))}
            {!!msg && <Text style={{ color: c.err }} accessibilityLiveRegion="polite">{msg}</Text>}
            {busy && <Text style={{ color: c.muted }} accessibilityLiveRegion="polite">{t('Marking… a long exam can take a few minutes. Keep this screen open.')}</Text>}
            <Button label={t('Mark it')} kind="accent" busy={busy} onPress={mark} />
          </>
        )}
        {result && (
          <>
            <Card>
              <Text accessibilityRole="header" style={{ color: c.text, fontWeight: '800', fontSize: 17 }}>{result.title}</Text>
              <Text style={{ color: c.accent, fontWeight: '800', fontSize: 26 }}>
                {result.score} / {result.outOf} · {result.outOf ? Math.round((result.score / result.outOf) * 100) : 0}%
              </Text>
              <Text style={[{ color: c.text2, fontSize: 13 }, rtl]}>
                {result.scheme === 'given' ? t('Marked with your mark scheme.') : t('No mark scheme was given, so the buddy wrote its own Cambridge-style one for each part.')}
              </Text>
              {!!result.unclear.length && (
                <Text style={{ color: c.warn, fontSize: 13 }}>{t('Check these by hand (hard to read or match): {list}', { list: result.unclear.join(', ') })}</Text>
              )}
            </Card>
            {result.questions.map((q, i) => {
              const tone = q.awarded === q.marks ? c.ok : q.awarded ? c.accent : c.err;
              return (
                <Pressable key={`${q.number}-${i}`} onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button"
                  accessibilityState={{ expanded: open === i }} accessibilityLabel={t('Question {n}: {a} out of {m}', { n: q.number, a: q.awarded, m: q.marks })}>
                  <Card>
                    <View style={styles.qrow}>
                      <Text style={{ color: c.text, fontWeight: '800', minWidth: 46 }}>{q.number}</Text>
                      <Text style={{ color: c.text2, flex: 1, fontSize: 13 }} numberOfLines={open === i ? undefined : 2}>{q.answer}</Text>
                      <Text style={[styles.pill, { color: tone, borderColor: tone }]}>{q.awarded}/{q.marks}</Text>
                    </View>
                    {open === i && (
                      <>
                        {q.points.map((p, j) => (
                          <Text key={j} style={{ color: p.awarded ? c.ok : c.text2, fontSize: 13 }}>{p.awarded ? '✓' : '✗'} [{p.marks}] {p.point}</Text>
                        ))}
                        {!!q.comment && <Text style={{ color: c.text2, fontSize: 13, lineHeight: 19 }}>{q.comment}</Text>}
                      </>
                    )}
                  </Card>
                </Pressable>
              );
            })}
            {!!result.summary && <Text style={{ color: c.text, lineHeight: 21 }}>{result.summary}</Text>}
            {!!result.improve.length && (
              <Card>
                <Text accessibilityRole="header" style={{ color: c.text, fontWeight: '700' }}>{t('To work on')}</Text>
                {result.improve.map((x, i) => <Text key={i} style={{ color: c.text2 }}>• {x}</Text>)}
              </Card>
            )}
            <ReportButton kind="ai" content={examReport(result)} label={t('Report this marking')} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button label={t('Share report')} kind="accent" onPress={() => Share.share({ message: examReport(result) }).catch(() => {})}
                icon={<Ionicons name="share-outline" size={15} color={c.onAccent} />} />
              <Button label={t('Mark another')} onPress={reset} />
            </View>
          </>
        )}
      </ScrollView>
      <ActionSheet visible={!!adding} onClose={() => setAdding(null)} title={t('Add to {part}', { part: parts.find((p) => p.key === adding)?.label ?? '' })} actions={[
        { icon: 'camera-outline', label: t('Take a photo'), onPress: () => adding && add(adding, 'camera') },
        { icon: 'images-outline', label: t('Choose a photo'), onPress: () => adding && add(adding, 'library') },
        { icon: 'document-outline', label: t('Choose a PDF'), onPress: () => adding && add(adding, 'file') },
      ]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 14.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 9, paddingHorizontal: 8, minHeight: 34 },
  qrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, fontWeight: '800', fontSize: 13, overflow: 'hidden' },
});
