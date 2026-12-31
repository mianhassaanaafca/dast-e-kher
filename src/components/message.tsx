import { useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app';
import type { Message } from '../lib/types';
import { C, Icon, IconButton, T, styles } from './ui';

const BOX = { width: 230, height: 230, borderRadius: 10, overflow: 'hidden' } as const;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const KEPT_MS = 7 * 24 * 3600_000; // the server deletes chat files after this

export function Bubble({ message: m, mine, onRetry }: { message: Message; mine: boolean; onRetry(m: Message): void }) {
  const { t } = useApp();
  const [now] = useState(() => Date.now());
  const text = mine ? C.white : C.ink;
  const gone = !!m.file && now - Date.parse(m.createdAt) > KEPT_MS;
  const picture = !gone && (m.kind === 'photo' || m.kind === 'video');
  return (
    <Pressable
      role={m.state === 'failed' ? 'button' : undefined}
      disabled={m.state !== 'failed'}
      onPress={() => onRetry(m)}
      style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', gap: 4, backgroundColor: mine ? C.primary : C.line, borderRadius: 14, paddingHorizontal: picture ? 6 : 14, paddingVertical: picture ? 6 : 9, opacity: m.state === 'sending' ? 0.7 : 1 }}>
      {m.kind === 'text' ? <T color={text}>{m.body}</T>
        : gone ? <T color={text} style={{ fontStyle: 'italic' }}>{`${t(m.kind as 'photo' | 'video' | 'voice')}: ${t('fileGone')}`}</T>
        : m.kind === 'photo' ? <PhotoPart file={m.file!} />
        : m.kind === 'video' ? <VideoPart file={m.file!} />
        : m.kind === 'voice' ? <VoicePart file={m.file!} seconds={m.seconds ?? 0} color={text} />
        : <LocationPart lat={m.lat!} lng={m.lng!} color={text} />}
      <T size="small" color={mine ? '#F6D5E1' : C.muted}>{m.state ? t(m.state === 'failed' ? 'notSent' : 'sending') : new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</T>
    </Pressable>
  );
}

function PhotoPart({ file }: { file: string }) {
  const { api, t } = useApp();
  const inset = useSafeAreaInsets();
  const [url, setUrl] = useState<string>();
  const [big, setBig] = useState(false);
  useEffect(() => {
    let here = true;
    api.fileUrl(file).then((u) => here && setUrl(u), () => {});
    return () => void (here = false);
  }, [api, file]);
  return (
    <>
      <Pressable role="button" accessibilityLabel={t('photo')} disabled={!url} onPress={() => setBig(true)} style={[BOX, { backgroundColor: C.surface }]}>
        <Image source={url} style={{ flex: 1 }} contentFit="cover" />
      </Pressable>
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          <Image source={url} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={t('photo')} />
          <View style={{ position: 'absolute', top: inset.top + 8, end: 12, backgroundColor: C.white, borderRadius: 22 }}>
            <IconButton icon="close" label={t('close')} onPress={() => setBig(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

// Videos and voice messages load only when someone taps play, to save mobile data.
function VideoPart({ file }: { file: string }) {
  const { api, t, attempt } = useApp();
  const [url, setUrl] = useState<string>();
  if (url) return <Video url={url} />;
  return (
    <Pressable role="button" accessibilityLabel={t('playVideo')} onPress={() => attempt(async () => setUrl(await api.fileUrl(file)))} style={[BOX, { height: 150, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 6 }]}>
      <Icon name="play-circle" size={48} color={C.white} />
      <T size="small" color={C.white}>{t('video')}</T>
    </Pressable>
  );
}
function Video({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  useEffect(() => player.play(), [player]); // browsers ignore play() until the video is on the page
  return <VideoView player={player} style={[BOX, { backgroundColor: '#000000' }]} contentFit="contain" nativeControls />;
}

function VoicePart({ file, seconds, color }: { file: string; seconds: number; color: string }) {
  const { api, attempt } = useApp();
  const [url, setUrl] = useState<string>();
  if (url) return <Voice url={url} seconds={seconds} color={color} />;
  return <VoiceBar playing={false} at={0} seconds={seconds} color={color} onPress={() => attempt(async () => setUrl(await api.fileUrl(file)))} />;
}

let nowPlaying: AudioPlayer | null = null;
/** Starts this voice message and stops any other. */
function playAlone(player: AudioPlayer) {
  try {
    if (nowPlaying !== player) nowPlaying?.pause();
  } catch {
    // That message has already left the screen.
  }
  nowPlaying = player;
  player.play();
}
function Voice({ url, seconds, color }: { url: string; seconds: number; color: string }) {
  const player = useAudioPlayer(url);
  const { playing, currentTime } = useAudioPlayerStatus(player);
  useEffect(() => playAlone(player), [player]);
  const toggle = async () => {
    if (playing) return player.pause();
    if (currentTime >= seconds - 0.5) await player.seekTo(0);
    playAlone(player);
  };
  return <VoiceBar playing={playing} at={currentTime} seconds={seconds} color={color} onPress={toggle} />;
}
function VoiceBar({ playing, at, seconds, color, onPress }: { playing: boolean; at: number; seconds: number; color: string; onPress(): unknown }) {
  const { t } = useApp();
  const done = seconds ? Math.min(1, at / seconds) : 0;
  return (
    <Pressable role="button" accessibilityLabel={`${t(playing ? 'pause' : 'play')}, ${t('voice')}, ${clock(seconds)}`} onPress={onPress} style={[styles.row, { gap: 10, minHeight: 40, width: 190, direction: 'ltr' }]}>
      <Icon name={playing ? 'pause' : 'play'} size={26} color={color} />
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: `${color}55` }}>
        <View style={{ width: `${done * 100}%`, height: 4, borderRadius: 2, backgroundColor: color }} />
      </View>
      <T size="small" color={color}>{clock(playing ? at : seconds)}</T>
    </Pressable>
  );
}

function LocationPart({ lat, lng, color }: { lat: number; lng: number; color: string }) {
  const { t } = useApp();
  return (
    <Pressable role="link" accessibilityLabel={t('openMap')} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`)} style={[styles.row, { gap: 10, minHeight: 44 }]}>
      <Icon name="location" size={28} color={color} />
      <View style={{ flexShrink: 1 }}>
        <T bold color={color}>{t('place')}</T>
        <T size="small" color={color} style={{ textDecorationLine: 'underline' }}>{t('openMap')}</T>
      </View>
    </Pressable>
  );
}
