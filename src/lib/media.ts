import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { ChatFile } from './types';

export const MAX_FILE_BYTES = 20 * 1024 * 1024; // the chat storage refuses more
/** File types the chat storage accepts, with their name endings. */
export const CHAT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp',
  'audio/mp4': 'm4a', 'audio/webm': 'webm',
};

/** Shrinks the photo and saves it fresh, which also removes the hidden GPS position phones put in photos. */
export async function cleanPhoto(photo: ImagePicker.ImagePickerAsset): Promise<string> {
  const work = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > 1280) work.resize(photo.width >= photo.height ? { width: 1280 } : { height: 1280 });
  const image = await work.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 })).uri;
}

/** Lets the person take a photo, or choose a photo or video. Null when they change their mind. */
export async function pickForChat(camera: boolean): Promise<ChatFile | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('camera');
  const result = camera
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] });
  if (result.canceled) return null;
  const [asset] = result.assets;
  if (asset.type !== 'video') return { kind: 'photo', uri: await cleanPhoto(asset), type: 'image/jpeg' };
  if ((asset.fileSize ?? 0) > MAX_FILE_BYTES) throw new Error('too_big');
  const type = asset.mimeType === 'video/x-m4v' ? 'video/mp4' : asset.mimeType ?? 'video/mp4';
  if (!CHAT_TYPES[type]) throw new Error('file_type');
  return { kind: 'video', uri: asset.uri, type };
}
