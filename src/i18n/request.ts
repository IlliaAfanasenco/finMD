import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';
import ru from '../../messages/ru.json';
import ro from '../../messages/ro.json';
import en from '../../messages/en.json';
const messages = { ru, ro, en };
export default getRequestConfig(async ({ requestLocale }) => {
    const requested = await requestLocale;
    const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
    return { locale, messages: messages[locale] };
});
