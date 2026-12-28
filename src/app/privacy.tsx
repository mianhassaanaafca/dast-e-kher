import { Legal } from '../components/legal';
import { SUPPORT_EMAIL } from '../lib/config';

export default function Privacy() {
  return (
    <Legal
      title="Privacy policy"
      sections={[
        ['What we collect', 'Your email address or phone number, used only to sign you in. The name you choose. What you post: photos, titles, descriptions and the area name you type. Your requests, chat messages, blocks and reports. We do not show ads and we do not track you across other apps.'],
        ['Location', 'If you allow it, your phone gives the app your position so it can show things nearby. The app rounds it to about one kilometre before using it. Your rounded position is sent when you browse, and is saved only with things you post. You can refuse and choose a city instead.'],
        ['Photos', 'Photos you add are made smaller and saved again before upload, which removes hidden details such as the place where they were taken. Anyone who has a photo’s link can open it.'],
        ['What other people see', 'Your name, the month you joined, your posts, the area name and a rough distance. Your email and phone number are never shown to other people. Only the two people in a chat can read it, except when we must review a report.'],
        ['Who handles the data', 'Our hosting provider, Supabase, stores it for us. If you sign in with Google or Apple, they confirm who you are. If you sign in by phone, an SMS company delivers the code. We do not sell your data.'],
        ['Keeping and deleting', 'We keep your data while you have an account. Delete it at any time in Account, then Delete account. This permanently removes your profile, posts, photos, requests and chats straight away. Reports about safety may be kept without your name. Backups are overwritten in the normal cycle.'],
        ['Age', 'Dast-e-kher is for people aged 18 or older.'],
        ['Contact', `Questions or requests about your data: ${SUPPORT_EMAIL}`],
      ]}
    />
  );
}
