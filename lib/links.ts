// Descriptions can't contain links or web addresses (keeps people booking and talking inside Nurtche).
const LINK = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|co|us|me|info|biz|app|ly|gg|xyz|online|site|link|shop|store|tv|ca|uk)([^a-z0-9]|$))/i;
export const hasLink = (s: string | null | undefined) => !!s && LINK.test(s);
export const NO_LINKS_MSG = "Links and web addresses aren't allowed in descriptions. Please remove them.";
