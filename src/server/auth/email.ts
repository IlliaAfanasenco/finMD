import type { Language, Purpose } from './policy';
import type { AuthConfig } from './config';
import en from '../../../messages/en.json';
import ro from '../../../messages/ro.json';
import ru from '../../../messages/ru.json';

export type AccountMail = {
  recipient: string;
  language: Language;
  purpose: Purpose;
  token: string;
};
export interface EmailService {
  send(
    message: AccountMail | (Omit<AccountMail, 'purpose'> & { purpose: 'invite' }),
  ): Promise<void>;
}
export function mailpit(config: AuthConfig): EmailService {
  return {
    async send(message) {
      const copy = { en, ro, ru }[message.language].Authentication;
      const path = message.purpose === 'verify' ? 'verify-email' : 'reset-password';
      let text: string;
      if (message.purpose === 'invite') {
        text = copy.inviteInstruction + '\n\n' + message.token;
      } else {
        const link = new URL('/' + message.language + '/auth/' + path, config.origin);
        link.hash = message.token;
        text = copy.mailInstruction + '\n\n' + link.href;
      }
      const response = await fetch(config.mailOrigin + '/api/v1/send', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          From: { Email: 'accounts@finmd.invalid', Name: 'finMD' },
          To: [{ Email: message.recipient }],
          Subject: message.purpose === 'invite' ? copy.inviteSubject : copy[path],
          Text: text,
        }),
      });
      if (!response.ok) throw new Error('mail-unavailable');
    },
  };
}
