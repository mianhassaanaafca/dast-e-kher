import { useEffect, useState } from 'react';
import { Modal, View } from 'react-native';
import { onQuestion, useApp, type Question } from '../lib/app';
import { Button, C, T } from './ui';

/** Shows the questions asked with confirm() on the web, where some browsers block their own pop-ups. */
export function ConfirmBox() {
  const { rtl } = useApp();
  const [question, setQuestion] = useState<Question | null>(null);
  useEffect(() => onQuestion(setQuestion), []);
  if (!question) return null;
  const close = (yes: boolean) => {
    setQuestion(null);
    question.answer(yes);
  };
  return (
    <Modal transparent visible onRequestClose={() => close(false)}>
      <View style={{ flex: 1, direction: rtl ? 'rtl' : 'ltr', alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(42, 21, 32, 0.55)' }}>
        <View role="alertdialog" aria-label={question.message} style={{ width: '100%', maxWidth: 420, gap: 20, padding: 20, borderRadius: 14, backgroundColor: C.white }}>
          <T size="lead">{question.message}</T>
          <View style={{ gap: 10 }}>
            <Button label={question.yes} onPress={() => close(true)} />
            <Button kind="outline" label={question.no} onPress={() => close(false)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
