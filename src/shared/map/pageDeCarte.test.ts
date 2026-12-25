import { describe, expect, it } from 'vitest';

import type { AppThemeType } from '../theme/Theme';
import { generateMapHtml } from './pageDeCarte';

const THEME = { primary: '#123456', greyBackground: '#eeeeee', cardBackground: '#ffffff', fieldBorder: '#cccccc', fontSecondary: '#666666' } as AppThemeType;

function page(title: string, sombre = false): string {
    return generateMapHtml([{ lat: 44.8, lng: -0.6, title }], THEME, 17, sombre);
}

/** Joue les scripts de la page contre une fausse carte, et rend le HTML pose sur le marqueur. */
function etiquette(html: string): string {
    const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
    const element = { innerHTML: '' };
    const muet: unknown = new Proxy(function () { /* tout appel rend la meme doublure */ }, { get: () => muet, apply: () => muet, construct: () => muet as object });
    new Function('maplibregl', 'document', script)(muet, { createElement: () => element });
    return element.innerHTML;
}

describe('la page de la carte', () => {
    it('ne charge de code que sous empreinte, dans une version corrigee de GHSA-jrc7-96c5-q579', () => {
        const html = page('A28');
        const charges = [...html.matchAll(/<(?:script|link)[^>]*(?:src|href)="([^"]+)"[^>]*>/g)];
        expect(charges).toHaveLength(2);
        for (const [balise, adresse] of charges) {
            const version = /maplibre-gl@(\d+)\.(\d+)\.(\d+)\//.exec(adresse)?.slice(1).map(Number) ?? [];
            expect(version[0]! * 1e6 + version[1]! * 1e3 + version[2]!).toBeGreaterThanOrEqual(5_024_001);
            expect(balise).toMatch(/integrity="sha384-[A-Za-z0-9+/]{64}"/);
            expect(balise).toContain('crossorigin="anonymous"');
        }
    });

    it('pose un nom ordinaire tel quel', () => {
        expect(etiquette(page('Bâtiment A28 — Amphi'))).toContain('Bâtiment A28 — Amphi');
    });

    it.each(['Le `Crous`', '${document.title}', 'a\\', '<img src=x onerror=alert(1)>', '</script><script>alert(1)</script>', `L'"Atrium" & Co`])(
        'pose « %s » sans l\'interpreter', (nom) => {
            const pose = etiquette(page(nom));
            const texte = /<span[^>]*>([\s\S]*?)<\/span>/.exec(pose)?.[1]?.trim() ?? '';
            expect(texte).not.toMatch(/[<>`]/);
            expect(texte.replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))).toBe(nom);
        });

    it('prend le style sombre du meme service', () => {
        expect(page('A28')).toContain('openfreemap.org/styles/positron');
        expect(page('A28', true)).toContain('openfreemap.org/styles/dark');
    });
});
