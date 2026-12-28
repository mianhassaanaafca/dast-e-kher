import { Legal } from '../components/legal';
import { SUPPORT_EMAIL } from '../lib/config';

/** Google Play asks for a public web page that explains how to delete an account. */
export default function DeleteAccount() {
  return (
    <Legal
      title="Delete your account"
      sections={[
        ['In the app or on this website', 'Open Account, sign in, then choose Delete account at the bottom. It takes effect straight away.'],
        ['By email', `If you cannot sign in, write to ${SUPPORT_EMAIL} from the email address on your account.`],
        ['What is removed', 'Your profile, email, phone number, posts, photos, requests and chats. Reports about safety may be kept without your name.'],
      ]}
    />
  );
}
