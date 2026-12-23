import { texteDeSource } from './texteDeSource';

export const upperCaseFirstLetter = (string: string): string => string.charAt(0).toUpperCase() + string.slice(1);

/** Une description de Celcat, ses champs separes par `;` : `<br />` y est le separateur, pas un saut de ligne. */
export const formatDescription = (string: string): string => {
    return texteDeSource(string.replace(/\r/g, '').replace(/<br \/>/g, '').replace(/\n\n\n\n/g, ';'));
};
