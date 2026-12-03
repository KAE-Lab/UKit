/**
 * La fusion des evenements du telephone avec les cours : le tri, les colonnes, les bandeaux.
 *
 *     npm test
 */

import { expect, test } from 'vitest';

import type { PlanningEvent, PlanningWeekDay } from './PlanningAssembly';
import { aDuContenu, estDuTelephone, fusionnerJour, fusionnerSemaine, joindreParJour, joursDeLaSemaine, separerJourneeEntiere } from './FusionTelephone';

function cours(subject: string, starttime: string, patch: Partial<PlanningEvent> = {}): PlanningEvent {
    return {
        id: subject, style: '', color: 'default', schedule: starttime, starttime, endtime: '', date: { start: '', end: '' },
        subject, description: '', category: '', group: '', ...patch,
    };
}

test('les jours de la semaine viennent de l index de colonne, lundi a samedi', () => {
    const jours = joursDeLaSemaine({ week: 37, year: 2026 });
    expect(jours.map((jour) => jour.format('YYYY-MM-DD'))).toEqual([
        '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-12',
    ]);
});

test('une journee fusionnee est triee par heure, et rien ne change sans telephone', () => {
    const liste = [cours('Algo', '10:00'), cours('Maths', '08:00')];
    expect(fusionnerJour(liste, undefined)).toBe(liste);
    expect(fusionnerJour(liste, [])).toBe(liste);
    const fusion = fusionnerJour(liste, [cours('Dentiste', '09:00', { source: 'telephone' })]);
    expect(fusion.map((e) => e.subject)).toEqual(['Maths', 'Dentiste', 'Algo']);
    expect(liste).toHaveLength(2);
});

test('une epreuve d Apogee remplace la rangee « Examens » de Celcat de la meme UE, aux memes heures (lot 8)', () => {
    const quand = { start: '2026-12-09T15:00:00.000Z', end: '2026-12-09T17:00:00.000Z' };
    const celcat = cours('Introduction aux impacts', '16:00', { id: 'celcat', category: 'Examens', date: quand, modules: ['4TTV599U Introduction aux impacts'] });
    const autre = cours('Eloquence', '18:30', { id: 'autre', date: { start: '2026-12-09T17:30:00.000Z', end: '2026-12-09T19:30:00.000Z' }, modules: ['4TTV598U Eloquence'] });
    const epreuve = cours('Introduction aux impacts', '16:00', { id: 'epreuve', source: 'telephone', epreuve: '4TTV599EX@2026-12-09T15:00:00.000Z', date: quand });
    expect(fusionnerJour([celcat, autre], [epreuve]).map((e) => e.id)).toEqual(['epreuve', 'autre']);
});

test('une semaine recoit chaque jour dans sa colonne, les autres colonnes restent les memes objets', () => {
    const semaine: PlanningWeekDay[] = Array.from({ length: 6 }, (_, i) => ({ dayNumber: String(i + 1), dayTimestamp: 0, courses: [] }));
    const telephone = new Map([['2026-09-09', [cours('Dentiste', '09:00', { source: 'telephone' })]]]);
    const fusion = fusionnerSemaine(semaine, joursDeLaSemaine({ week: 37, year: 2026 }), telephone);
    expect(fusion[2].courses.map((e) => e.subject)).toEqual(['Dentiste']);
    expect(fusion[0]).toBe(semaine[0]);
    expect(fusionnerSemaine(semaine, [], new Map())).toBe(semaine);
});

test('les journees entieres se separent des horaires', () => {
    const { bandeaux, horaires } = separerJourneeEntiere([cours('Ferie', '', { journeeEntiere: true }), cours('Maths', '08:00')]);
    expect(bandeaux.map((e) => e.subject)).toEqual(['Ferie']);
    expect(horaires.map((e) => e.subject)).toEqual(['Maths']);
    expect(estDuTelephone(cours('Maths', '08:00'))).toBe(false);
    expect(estDuTelephone(cours('Dentiste', '09:00', { source: 'telephone' }))).toBe(true);
});

test('le telephone et les evenements du campus se joignent par jour, sans rien perdre de l’un ni de l’autre', () => {
    const a = new Map([['2026-12-03', [cours('Dentiste', '09:00')]]]);
    const b = new Map([['2026-12-03', [cours('Conference', '18:00')]], ['2026-12-04', [cours('Soiree', '22:00')]]]);
    const joints = joindreParJour(a, b);
    expect(joints.get('2026-12-03')?.map((e) => e.subject)).toEqual(['Dentiste', 'Conference']);
    expect(joints.get('2026-12-04')?.map((e) => e.subject)).toEqual(['Soiree']);
    expect(joindreParJour(a, new Map())).toBe(a);
    expect(a.get('2026-12-03')).toHaveLength(1);
});

test('ce qui est affiche a du contenu des qu’un jour porte un evenement, jamais vide ni en attente', () => {
    expect(aDuContenu(null)).toBe(false);
    expect(aDuContenu([])).toBe(false);
    expect(aDuContenu([cours('Conference', '18:00')])).toBe(true);
    expect(aDuContenu([{ dayNumber: '1', dayTimestamp: 0, courses: [] }])).toBe(false);
    expect(aDuContenu([{ dayNumber: '1', dayTimestamp: 0, courses: [] }, { dayNumber: '2', dayTimestamp: 0, courses: [cours('Soiree', '22:00')] }])).toBe(true);
});
