import { Legal } from '../components/legal';
import { SUPPORT_EMAIL } from '../lib/config';

export default function Terms() {
  return (
    <Legal
      title="Terms of use"
      sections={[
        ['Everything is free', 'You may not sell, rent, ask for money, or ask for something in return. Never pay for an item or for its delivery.'],
        ['Who can use it', 'You must be 18 or older and have one account in a name people can call you by. Give your real date of birth and gender: some posts are shown only to men or only to women.'],
        ['What you may not post', 'Weapons, drugs, alcohol, tobacco, medicine, opened or expired food, stolen or recalled goods, sexual content, or anything illegal. Sexual images of anyone without their consent, including images made with AI, are never allowed. Animals may only be offered for adoption.'],
        ['No tolerance for abuse', 'Offensive content and abusive people are not tolerated. Use Report on any post or person, or Block to stop contact. We review reports within 24 hours, remove what breaks these terms, and close the accounts responsible. When three different people report an account or its posts, it is suspended until we have reviewed the reports. False reports are abuse too.'],
        ['Meeting safely', 'Meet in a busy public place in daylight, and take someone with you if you can. Check an item before you take it. You deal with the other person directly, and we do not inspect items or check who people are.'],
        ['Responsibility', 'Items are given as they are. As far as the law allows, we are not responsible for items or for what happens between people who meet through the app.'],
        ['Your content', 'You own what you post. You let us store it and show it in the app so that the service works.'],
        ['Contact', SUPPORT_EMAIL],
      ]}
    />
  );
}
