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
function compose(config: AuthConfig, message: Parameters<EmailService['send']>[0]) {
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
  return { subject: message.purpose === 'invite' ? copy.inviteSubject : copy[path], text };
}

export function mailpit(config: AuthConfig): EmailService {
  return {
    async send(message) {
      if (!config.mailOrigin) throw new Error('mail-unavailable');
      const { subject, text } = compose(config, message);
      const response = await fetch(config.mailOrigin + '/api/v1/send', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          From: { Email: 'accounts@finmd.invalid', Name: 'finMD' },
          To: [{ Email: message.recipient }],
          Subject: subject,
          Text: text,
        }),
      });
      if (!response.ok) throw new Error('mail-unavailable');
    },
  };
}

// Production delivery through the Resend HTTP API (no extra dependency).
// MAIL_FROM must be an address on a domain verified at the provider.
export function resend(config: AuthConfig, apiKey: string, from: string): EmailService {
  return {
    async send(message) {
      const { subject, text } = compose(config, message);
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
        body: JSON.stringify({ from, to: [message.recipient], subject, text }),
      });
      if (!response.ok) throw new Error('mail-unavailable');
    },
  };
}

// RESEND_API_KEY + MAIL_FROM select the real provider; otherwise the local Mailpit is used.
export function mailer(config: AuthConfig): EmailService {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  return apiKey && from ? resend(config, apiKey, from) : mailpit(config);
}
