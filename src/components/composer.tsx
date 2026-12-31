import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { confirm, useApp } from '../lib/app';
import { exactPosition } from '../lib/location';
import { pickForChat } from '../lib/media';
import type { Message } from '../lib/types';
import { clock } from './message';
import { Button, C, IconButton, T, styles } from './ui';

const MAX_SECONDS = 120;
// Browsers differ. The first one also plays on iPhones, so it is preferred.
const WEB_SOUND = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm'].find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) ?? 'audio/mp4';
const SOUND = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, web: { mimeType: WEB_SOUND, bitsPerSecond: 64000 } };
const SOUND_TYPE = Platform.OS === 'web' ? WEB_SOUND.split(';')[0] : 'audio/mp4';

/** The bottom of a chat: write, record a voice message, or add a photo, video or location. */
export function Composer({ chatId, otherName, onText, onSent }: { chatId: string; otherName: string; onText(body: string): Promise<boolean>; onSent(m: Message): void }) {
  const { api, t, rtl, attempt } = useApp();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voice, setVoice] = useState<{ uri: string; seconds: number } | null>(null); // recorded, not sent yet
  const recorder = useAudioRecorder(SOUND);
  const { durationMillis } = useAudioRecorderState(recorder, 250);
  const live = useRef(false);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    if (!(await onText(body))) setText((now) => now || body); // refused: give back what they wrote
  };
  const share = async (work: () => Promise<Message | null>) => {
    const done = await attempt(async () => {
      const sent = await work();
      if (sent) onSent(sent);
    });
    if (done) setAdding(false);
  };
  const media = (camera: boolean) => share(async () => {
    const file = await pickForChat(camera);
    return file && api.sendFile(chatId, file);
  });
  const location = async () => {
    if (!(await confirm(t('shareLocationSure', { n: otherName }), t('shareLocation'), t('cancel')))) return;
    await share(async () => api.sendLocation(chatId, await exactPosition()));
  };

  const record = () => attempt(async () => {
    if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('microphone');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    live.current = true;
    setAdding(false);
    setRecording(true);
  });
  const stop = async () => {
    if (!live.current) return null;
    live.current = false;
    const seconds = Math.min(MAX_SECONDS, Math.max(1, Math.round(durationMillis / 1000)));
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setRecording(false);
    const made = recorder.uri ? { uri: recorder.uri, seconds } : null;
    setVoice(made);
    return made;
  };
  const sendVoice = () => attempt(async () => {
    const made = voice ?? (await stop());
    if (!made) throw new Error('microphone');
    onSent(await api.sendFile(chatId, { kind: 'voice', type: SOUND_TYPE, ...made }));
    setVoice(null);
  });
  const drop = () => attempt(async () => {
    await stop();
    setVoice(null);
  });

  const full = recording && durationMillis >= MAX_SECONDS * 1000;
  useEffect(() => {
    if (full) stop().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  // Leaving the chat turns the microphone off. The phone apps do this themselves.
  useEffect(() => () => {
    if (Platform.OS === 'web' && live.current) recorder.stop().catch(() => {});
  }, [recorder]);

  if (recording || voice) {
    return (
      <View style={[styles.row, { gap: 8 }]}>
        <IconButton icon="trash-outline" label={t('dropVoice')} color={C.danger} onPress={drop} />
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: recording ? C.danger : C.muted }} />
        <T style={{ flex: 1 }}>{`${t(recording ? 'recording' : 'voice')} ${clock(voice ? voice.seconds : durationMillis / 1000)}`}</T>
        <Button label={t('send')} onPress={sendVoice} />
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {adding && (
        <View style={styles.wrap}>
          <Button kind="outline" icon="images" label={t('photoOrVideo')} onPress={() => media(false)} />
          {Platform.OS !== 'web' && <Button kind="outline" icon="camera" label={t('takePhoto')} onPress={() => media(true)} />}
          <Button kind="outline" icon="location" label={t('shareLocation')} onPress={location} />
          <T size="small" color={C.muted}>{t('filesKept')}</T>
        </View>
      )}
      <View style={[styles.row, { gap: 4, alignItems: 'flex-end' }]}>
        <IconButton icon={adding ? 'close' : 'add'} label={t(adding ? 'close' : 'addToChat')} color={C.primary} onPress={() => setAdding(!adding)} />
        <TextInput
          value={text} onChangeText={setText} placeholder={t('writeMessage')} accessibilityLabel={t('writeMessage')} placeholderTextColor="#85747F"
          multiline rows={1} maxLength={1000} submitBehavior="submit" onSubmitEditing={send}
          style={[styles.input, { flex: 1, minWidth: 0, maxHeight: 120, textAlign: rtl ? 'right' : 'left' }]}
        />
        {text.trim()
          ? <Button label={t('send')} onPress={send} style={{ marginStart: 4 }} />
          : <IconButton icon="mic" label={t('recordVoice')} color={C.primary} onPress={record} />}
      </View>
    </View>
  );
}
