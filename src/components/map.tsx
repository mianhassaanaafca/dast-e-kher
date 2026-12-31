import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Modal, PanResponder, Platform, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app';
import { SITE_URL } from '../lib/config';
import { placeAt, tehsilAt } from '../lib/location';
import { TILE, drag, tiles, toPosition, toView, zoomBy, type View as MapView } from '../lib/map';
import { fullName } from '../lib/places';
import type { Place } from '../lib/types';
import { Button, C, Icon, IconButton, T, styles } from './ui';

// OpenStreetMap's rules: say which app is asking, load only what is on the screen, and show the credit.
const HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': `Dast-e-kher/1.0 (+${SITE_URL ?? 'https://dastekher.vercel.app'})` };
const MAP_ONLY = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as unknown as ViewStyle) : null;

/** Where the fingers are: their middle, and how far apart two of them are. */
function read({ nativeEvent: e }: GestureResponderEvent) {
  const [a, b] = e.touches?.length ? e.touches : [e];
  if (!b) return { fingers: 1, x: a.pageX, y: a.pageY, gap: 0 };
  return { fingers: 2, x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2, gap: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) };
}

/** A full-screen map that moves under a pin in the middle. It is mounted, and loads pictures, only while it is open. */
export function MapPicker({ start, onPick, onClose }: { start: Place | null; onPick(place: Place): void; onClose(): void }) {
  const { t, lang, rtl } = useApp();
  const inset = useSafeAreaInsets();
  const [view, setView] = useState<MapView>(() => (start ? toView(start.lat, start.lng, 12) : toView(25, 45, 2)));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pictures, setPictures] = useState<'loading' | 'ok' | 'failed'>('loading');

  const [gestures] = useState(() => {
    let last: ReturnType<typeof read> | null = null;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => { last = read(e); },
      onPanResponderMove: (e) => {
        const now = read(e);
        // When a finger is added or lifted the middle jumps, so that move only sets a new starting point.
        if (!last || last.fingers !== now.fingers) return void (last = now);
        const [dx, dy] = [now.x - last.x, now.y - last.y];
        const spread = now.gap && last.gap ? now.gap / last.gap : 1;
        const step = spread > 1.5 ? 1 : spread < 0.67 ? -1 : 0;
        last = { ...now, gap: step ? now.gap : last.gap };
        setView((v) => zoomBy(drag(v, dx, dy), step));
      },
      onPanResponderRelease: () => { last = null; },
      onPanResponderTerminate: () => { last = null; },
    });
  });
  const [wheel] = useState(() => {
    let ready = 0;
    return { onWheel: (e: { deltaY: number; timeStamp: number }) => {
      if (!e.deltaY || e.timeStamp < ready) return;
      ready = e.timeStamp + 150; // one step at a time, also on a touchpad
      setView((v) => zoomBy(v, e.deltaY < 0 ? 1 : -1));
    } };
  });

  const { lat, lng } = toPosition(view);
  const place = tehsilAt(lat, lng, lang);
  const close = view.zoom >= 9; // from further away the pin covers a whole region
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.white, direction: rtl ? 'rtl' : 'ltr' }}>
        <View style={[styles.bar, { paddingTop: inset.top + 6 }]}>
          <IconButton icon="close" label={t('close')} onPress={onClose} />
          <T size="lead" bold heading lines={1} style={{ flex: 1 }}>{t('moveMap')}</T>
        </View>
        <View style={{ flex: 1, direction: 'ltr', overflow: 'hidden', backgroundColor: '#E3E9F0' }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
          <View accessibilityLabel={t('map')} style={[StyleSheet.absoluteFill, MAP_ONLY]} {...gestures.panHandlers} {...wheel}>
            {size.width > 0 && tiles(view, size.width, size.height).map((tile) => (
              <Image key={tile.key} source={{ uri: tile.url, headers: HEADERS }} cachePolicy="disk" onLoad={() => setPictures('ok')} onError={() => setPictures((p) => (p === 'ok' ? p : 'failed'))}
                style={{ position: 'absolute', left: tile.left, top: tile.top, width: TILE, height: TILE, pointerEvents: 'none' }} />
            ))}
          </View>
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }]}>
            {/* The pin's tip, not its middle, marks the place. */}
            <View style={{ marginBottom: 44 }}><Icon name="location-sharp" size={48} color={C.primary} /></View>
          </View>
          {pictures === 'failed' && (
            <View role="alert" style={{ position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center', pointerEvents: 'none' }}>
              <View style={{ backgroundColor: C.white, borderRadius: 10, padding: 12 }}><T bold>{t('mapFailed')}</T></View>
            </View>
          )}
          <View style={{ position: 'absolute', right: 12, bottom: 40, borderRadius: 24, backgroundColor: C.white, borderWidth: 1, borderColor: C.line }}>
            <IconButton icon="add" label={t('zoomIn')} onPress={() => setView((v) => zoomBy(v, 1))} />
            <IconButton icon="remove" label={t('zoomOut')} onPress={() => setView((v) => zoomBy(v, -1))} />
          </View>
          <View style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: '#FFFFFFDD', paddingHorizontal: 8, paddingVertical: 3 }}>
            <T size="small" color={C.ink} onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors</T>
          </View>
        </View>
        <View style={[styles.footer, { paddingBottom: inset.bottom + 12 }]}>
          <View style={[styles.column, { gap: 10 }]}>
            <T bold center>{!close ? t('zoomCloser') : place ? fullName(place.district!, place.tehsil!, lang) : t('pinHere')}</T>
            <Button label={t('chooseThis')} disabled={!close} onPress={async () => onPick(await placeAt(lat, lng, lang))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
