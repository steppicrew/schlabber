// The app's languages, the one list everything else reads: the app (index.ts), the service worker,
// and the Node tools (screenshots, store listing, privacy page, Android strings), which import this
// file directly (Node strips the types).
//   code   the catalogue's file name and the stored language setting
//   tag    BCP-47 tag for Intl (numbers, dates, plural rules)
//   play   Play Console's language tag
//   res    Android resource qualifier (values-<res>)
//   label  the language's own name, for the language picker
export interface LangInfo { code: string; tag: string; play: string; res: string; label: string }

export const LANG_LIST = [
  { code: 'de', tag: 'de-DE', play: 'de-DE', res: 'de', label: 'Deutsch' },
  { code: 'en', tag: 'en-GB', play: 'en-US', res: '', label: 'English' },
  { code: 'fr', tag: 'fr-FR', play: 'fr-FR', res: 'fr', label: 'Français' },
  { code: 'es', tag: 'es-ES', play: 'es-ES', res: 'es', label: 'Español' },
  { code: 'it', tag: 'it-IT', play: 'it-IT', res: 'it', label: 'Italiano' },
  { code: 'nl', tag: 'nl-NL', play: 'nl-NL', res: 'nl', label: 'Nederlands' },
  { code: 'pl', tag: 'pl-PL', play: 'pl-PL', res: 'pl', label: 'Polski' },
  { code: 'pt', tag: 'pt-PT', play: 'pt-PT', res: 'pt', label: 'Português' },
  { code: 'cs', tag: 'cs-CZ', play: 'cs-CZ', res: 'cs', label: 'Čeština' },
  { code: 'sk', tag: 'sk-SK', play: 'sk', res: 'sk', label: 'Slovenčina' },
  { code: 'da', tag: 'da-DK', play: 'da-DK', res: 'da', label: 'Dansk' },
  { code: 'sv', tag: 'sv-SE', play: 'sv-SE', res: 'sv', label: 'Svenska' },
  { code: 'nb', tag: 'nb-NO', play: 'no-NO', res: 'nb', label: 'Norsk' },
  { code: 'fi', tag: 'fi-FI', play: 'fi-FI', res: 'fi', label: 'Suomi' },
  { code: 'hu', tag: 'hu-HU', play: 'hu-HU', res: 'hu', label: 'Magyar' },
  { code: 'ro', tag: 'ro-RO', play: 'ro', res: 'ro', label: 'Română' },
  { code: 'hr', tag: 'hr-HR', play: 'hr', res: 'hr', label: 'Hrvatski' },
  { code: 'bg', tag: 'bg-BG', play: 'bg', res: 'bg', label: 'Български' },
  { code: 'el', tag: 'el-GR', play: 'el-GR', res: 'el', label: 'Ελληνικά' },
  { code: 'uk', tag: 'uk-UA', play: 'uk', res: 'uk', label: 'Українська' },
  { code: 'tr', tag: 'tr-TR', play: 'tr-TR', res: 'tr', label: 'Türkçe' },
  { code: 'ru', tag: 'ru-RU', play: 'ru-RU', res: 'ru', label: 'Русский' },
  { code: 'ja', tag: 'ja-JP', play: 'ja-JP', res: 'ja', label: '日本語' },
  { code: 'zh', tag: 'zh-CN', play: 'zh-CN', res: 'zh', label: '中文' },
] as const satisfies readonly LangInfo[];

export type Lang = (typeof LANG_LIST)[number]['code'];
