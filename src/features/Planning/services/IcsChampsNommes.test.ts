/**
 * Les descriptions a champs nommes de PRONOTE Campus, jouees par la projection entiere.
 *
 * Les formes sont mesurees sur les exports de l'IUT de Bordeaux et de Bordeaux Montaigne
 * (2026-11-10, 2026-11-11, 2026-12-23) ; les noms et les intitules sont fabriques.
 */

import moment from 'moment';
import { describe, expect, it } from 'vitest';

import { decouperSemaineIcs, lireCalendrier, projeterAnneeIcs, projeterJourIcs } from './IcsMapping';

/** Enveloppe des evenements dans un calendrier, en terminaisons CRLF comme le serveur les sert. */
function calendrier(...evenements: string[]): string {
    return [
        'BEGIN:VCALENDAR',
        'METHOD:REQUEST',
        'PRODID:-//ADE/version 6.0',
        'VERSION:2.0',
        'CALSCALE:GREGORIAN',
        ...evenements,
        'END:VCALENDAR',
    ].join('\r\n');
}

/** Un cours d'ADE (Bordeaux INP) : aucune ligne n'y porte de cle. */
const COURS = [
    'BEGIN:VEVENT',
    'DTSTAMP:20260815T151255Z',
    'DTSTART:20251118T083000Z',
    'DTEND:20251118T095000Z',
    'SUMMARY:Traitement du signal',
    'LOCATION:CC-S112',
    'DESCRIPTION:\\n\\nCOG7-SCFTS\\nTD\\n2A GR1\\nTraitement du signal\\nFARR',
    ' ELL Flora\\n(Exporté le:15/08/2026 17:12)\\n',
    'UID:ADE60323032352d323032362d3831392d302d3132',
    'END:VEVENT',
].join('\r\n');

/**
 * Un cours PRONOTE Campus, a la forme de l'export d'abonnement de l'IUT de Bordeaux, mesuree le
 * 2026-11-10. Les noms et l'intitule sont **fabriques** : seule la forme est recopiee — un `SUMMARY`
 * qui empile matiere, type, enseignants et memo ; une description dont chaque ligne porte sa cle ; une
 * salle sans code de batiment, a double espace ; deux enseignants separes par une virgule echappee.
 */
const COURS_PRONOTE = [
    'BEGIN:VEVENT',
    'CATEGORIES;LANGUAGE=fr:HYPERPLANNING',
    'DTSTART:20261016T120000Z',
    'DTEND:20261016T140000Z',
    'SUMMARY;LANGUAGE=fr:R5.03 Animation de réunion - TD_2h - M. DUPONT\\, Mme MARTIN - Rendu du livrable',
    'LOCATION;LANGUAGE=fr:203  BUT3B',
    'DESCRIPTION;LANGUAGE=fr:Matière : R5.03 Animation de réunion\\nType : TD_2h\\nEnseignants : M. DUPONT\\, Mme MARTIN\\nSalle : 203  BUT3B\\nMémo : Rendu du livrable\\n',
    'UID:Cours-111111-0-FR-Index-Education.fr',
    'END:VEVENT',
].join('\r\n');

/** Plusieurs salles, dont un amphithéâtre : la ligne nomme deja un lieu, elle reste telle quelle. */
const COURS_PRONOTE_SALLES = [
    'BEGIN:VEVENT',
    'DTSTART:20260903T140000Z',
    'DTEND:20260903T160000Z',
    'SUMMARY;LANGUAGE=fr:S5.A.01 Projet - Cours_2h - M. DUPONT',
    'LOCATION;LANGUAGE=fr:201  BUT3A\\, Amphi 2',
    'DESCRIPTION;LANGUAGE=fr:Matière : S5.A.01 Projet\\nType : Cours_2h\\nEnseignant : M. DUPONT\\nSalles : 201  BUT3A\\, Amphi 2\\n',
    'UID:Cours-222222-0-FR-Index-Education.fr',
    'END:VEVENT',
].join('\r\n');

/**
 * Un cours a la forme de l'export de Bordeaux Montaigne, mesuree le 2026-11-11 (memes produit et
 * champs que l'IUT, intitules et noms fabriques) : aucun `Type`, une annulation ecrite en cle seule et
 * longue, un groupe de CM repete pour chaque TD reuni, une note qui s'ouvre sur un tiret.
 */
const COURS_MONTAIGNE = [
    'BEGIN:VEVENT',
    'CATEGORIES;LANGUAGE=fr:HYPERPLANNING',
    'DTSTART:20261120T130000Z',
    'DTEND:20261120T150000Z',
    'SUMMARY;LANGUAGE=fr:3ABCU11 - Cartographie - M. DUPONT - 3ABCD1M - CM01\\, CM01\\, CM01 - Report du 09/10',
    'LOCATION;LANGUAGE=fr:Amphi Exemple (C200)',
    'DESCRIPTION;LANGUAGE=fr:Rattrapage (Annulation du ven. 09/10/2026 10h00) : \\nCours déplacé :  - Rattrapage le jeu. 07/01/2027 10h00\\nMatière : 3ABCU11 - Cartographie\\nSalle : Amphi Exemple (C200)\\nEnseignant : M. DUPONT\\nRegroupement : 3ABCD1M\\nTD : CM01\\, CM01\\, CM01\\nMémo : Report du 09/10\\n',
    'UID:Cours-333333-0-FR-Index-Education.fr',
    'END:VEVENT',
].join('\r\n');

/** Une salle qui n'en est pas une : le cours a distance de Bordeaux Montaigne. */
const COURS_A_DISTANCE = [
    'BEGIN:VEVENT',
    'DTSTART:20261121T080000Z',
    'DTEND:20261121T100000Z',
    'SUMMARY;LANGUAGE=fr:3ABCU12 - Statistique - Mme MARTIN - GRP03',
    'DESCRIPTION;LANGUAGE=fr:Matière : 3ABCU12 - Statistique\\nSalle : A distance_Synchrone\\nEnseignant : Mme MARTIN\\nTD : GRP03\\n',
    'UID:Cours-444444-0-FR-Index-Education.fr',
    'END:VEVENT',
].join('\r\n');

/** Une journee de vacances : ni description ni salle. Le `SUMMARY` reste le titre. */
const VACANCES_PRONOTE = [
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20261024',
    'DTEND;VALUE=DATE:20261102',
    'SUMMARY;LANGUAGE=fr:Vacances',
    'UID:Vacances-1-FR-Index-Education.fr',
    'END:VEVENT',
].join('\r\n');

describe('description a champs nommes (PRONOTE)', () => {
    it('prend la matiere pour titre, et non le SUMMARY qui empile tout', () => {
        const [cours] = lireCalendrier(calendrier(COURS_PRONOTE), 'lien');
        expect(cours.subject).toBe('R5.03 Animation de réunion');
    });

    it('prend le type sans sa duree, en pastille et sur le creneau', () => {
        const [cours] = lireCalendrier(calendrier(COURS_PRONOTE), 'lien');
        expect(cours.category).toBe('TD');
        expect(cours.schedule.endsWith(' TD')).toBe(true);
    });

    it('rend la salle en tete, nommee, puis un enseignant par ligne, puis le memo garde avec sa cle', () => {
        const [cours] = lireCalendrier(calendrier(COURS_PRONOTE), 'lien');
        expect(cours.description.split('\n')).toEqual([
            'Salle 203 BUT3B',
            'M. DUPONT',
            'Mme MARTIN',
            'Mémo : Rendu du livrable',
        ]);
    });

    it('laisse telle quelle une liste de salles qui nomme deja un lieu', () => {
        const [cours] = lireCalendrier(calendrier(COURS_PRONOTE_SALLES), 'lien');
        expect(cours.description.split('\n')[0]).toBe('201 BUT3A, Amphi 2');
        expect(cours.category).toBe('Cours');
    });

    it('garde le SUMMARY d un evenement sans description', () => {
        const [vacances] = lireCalendrier(calendrier(VACANCES_PRONOTE), 'lien');
        expect(vacances.subject).toBe('Vacances');
        expect(vacances.description).toBe('');
    });

    it('marque une journee entiere : ni heure ni creneau, et le bandeau la prend', () => {
        const [vacances] = lireCalendrier(calendrier(VACANCES_PRONOTE), 'lien');
        expect(vacances.journeeEntiere).toBe(true);
        expect(vacances.starttime).toBe('');
        expect(vacances.schedule).toBe('');
    });

    it('etale des vacances de neuf jours sur chacun d eux, en vue jour comme en vue semaine', () => {
        const ics = calendrier(VACANCES_PRONOTE, COURS_PRONOTE);
        const mercredi = projeterJourIcs(ics, 'lien', moment('2026-10-28'));
        expect(mercredi.map((cours) => cours.subject)).toEqual(['Vacances']);
        expect(projeterJourIcs(ics, 'lien', moment('2026-11-02'))).toEqual([]);

        const semaine = decouperSemaineIcs(ics, 'lien', moment('2026-10-26'));
        expect(semaine.map((jour) => jour.courses.length)).toEqual([1, 1, 1, 1, 1, 1]);
        const ids = semaine.flatMap((jour) => jour.courses.map((cours) => cours.id));
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('garde un evenement unique dans la plage annuelle, celle de la synchronisation', () => {
        const annee = projeterAnneeIcs(calendrier(VACANCES_PRONOTE), 'lien');
        expect(annee).toHaveLength(1);
    });
});

describe('description a champs nommes, les formes elargies', () => {
    it('lit les champs d une annulation en cle seule, sans retomber sur l intitule empile', () => {
        const [cours] = lireCalendrier(calendrier(COURS_MONTAIGNE), 'lien');
        expect(cours.subject).toBe('3ABCU11 - Cartographie');
        // Sans `Type`, aucune pastille : un type devine serait faux pour un CM comme pour un TD.
        expect(cours.category).toBe('');
        expect(cours.description.split('\n')).toEqual([
            'Amphi Exemple (C200)',
            'M. DUPONT',
            'Rattrapage (Annulation du ven. 09/10/2026 10h00)',
            'Cours déplacé : Rattrapage le jeu. 07/01/2027 10h00',
            'Regroupement : 3ABCD1M',
            'TD : CM01',
            'Mémo : Report du 09/10',
        ]);
    });

    it('dit la nature de chaque ligne nommee, pour que l icone ne se devine plus', () => {
        const [cours] = lireCalendrier(calendrier(COURS_MONTAIGNE), 'lien');
        expect(cours.natures).toEqual({
            'Amphi Exemple (C200)': 'salle',
            'M. DUPONT': 'enseignant',
            'Rattrapage (Annulation du ven. 09/10/2026 10h00)': 'information',
            'Cours déplacé : Rattrapage le jeu. 07/01/2027 10h00': 'information',
            'Regroupement : 3ABCD1M': 'information',
            'TD : CM01': 'information',
            'Mémo : Report du 09/10': 'information',
        });
        // Une description ADE ne nomme rien : l'heuristique reste seule juge.
        const [ade] = lireCalendrier(calendrier(COURS), '2A GR1');
        expect(ade.natures).toBeUndefined();
    });

    it('ne touche ni aux decimales ni au signe d un memo, et ne fait pas de ligne pour une salle vide', () => {
        const ics = calendrier([
            'BEGIN:VEVENT',
            'DTSTART:20261123T080000Z',
            'DTEND:20261123T100000Z',
            'SUMMARY;LANGUAGE=fr:3ABCU13 - Statistique',
            'DESCRIPTION;LANGUAGE=fr:Matière : 3ABCU13 - Statistique\\nSalle : \\nMémo : -2 points si retard\\, coef 1\\,5\\n',
            'UID:Cours-555555-0-FR-Index-Education.fr',
            'END:VEVENT',
        ].join('\r\n'));
        const [cours] = lireCalendrier(ics, 'lien');
        expect(cours.description.split('\n')).toEqual(['Mémo : -2 points si retard, coef 1,5']);
    });

    it('dit une salle a distance sans le mot salle, et sans tiret bas', () => {
        const [cours] = lireCalendrier(calendrier(COURS_A_DISTANCE), 'lien');
        expect(cours.description.split('\n')[0]).toBe('A distance Synchrone');
    });

    it('lit le contenu d une seance, ecrit a la ligne et en HTML, sans perdre la matiere', () => {
        // Forme mesuree le 2026-12-23 sur l'export de l'IUT : la ligne sans cle faisait retomber le
        // cours sur le SUMMARY, enseignant en titre, et la fiche montrait la balise.
        const avecContenu = (contenu: string) => calendrier([
            'BEGIN:VEVENT',
            'DTSTART:20261215T091500Z',
            'DTEND:20261215T111500Z',
            'SUMMARY;LANGUAGE=fr:R5.A.14 Anglais - TD_2h - Mme MARTIN',
            `DESCRIPTION;LANGUAGE=fr:Matière : R5.A.14 Anglais\\nType : TD_2h\\nEnseignant : Mme MARTIN\\nSalle : 203  BUT3B\\n\\nContenu pédagogique de cette séance : \\n${contenu}\\n`,
            'UID:Cours-666666-0-FR-Index-Education.fr',
            'END:VEVENT',
        ].join('\r\n'));

        const [cours] = lireCalendrier(avecContenu('<span style="font-weight:bold\\;">Shark Tank pitch</span>'), 'lien');
        expect(cours.subject).toBe('R5.A.14 Anglais');
        expect(cours.category).toBe('TD');
        expect(cours.description.split('\n')).toEqual(['Salle 203 BUT3B', 'Mme MARTIN', 'Contenu : Shark Tank pitch']);
        expect(cours.natures?.['Contenu : Shark Tank pitch']).toBe('information');

        // « Sans titre » est ce que PRONOTE ecrit quand l'enseignant n'a rien ecrit : rien a dire.
        const [vide] = lireCalendrier(avecContenu('<span  style="color: Silver\\;"><span style="font-weight:normal\\;">Sans titre</span></span>'), 'lien');
        expect(vide.subject).toBe('R5.A.14 Anglais');
        expect(vide.description.split('\n')).toEqual(['Salle 203 BUT3B', 'Mme MARTIN']);
    });

    it('garde chaque ligne d un memo qui revient a la ligne', () => {
        const [cours] = lireCalendrier(calendrier([
            'BEGIN:VEVENT',
            'DTSTART:20261123T080000Z',
            'DTEND:20261123T100000Z',
            'SUMMARY;LANGUAGE=fr:3ABCU13 - Statistique',
            'DESCRIPTION;LANGUAGE=fr:Matière : 3ABCU13 - Statistique\\nMémo : Apporter\\nune calculatrice\\nTD : GRP03\\n',
            'UID:Cours-777777-0-FR-Index-Education.fr',
            'END:VEVENT',
        ].join('\r\n')), 'lien');
        expect(cours.subject).toBe('3ABCU13 - Statistique');
        expect(cours.description.split('\n')).toEqual(['Mémo : Apporter', 'une calculatrice', 'TD : GRP03']);
    });

    it('ne change rien a une description ADE', () => {
        // La garde de la forme : une premiere ligne sans cle, ou pas de matiere, reste sur la projection d'ADE.
        const [cours] = lireCalendrier(calendrier(COURS), '2A GR1');
        expect(cours.subject).toBe('Traitement du signal');
        expect(cours.category).toBe('TD');
    });
});

describe('une epreuve annoncee par l\'emploi du temps', () => {
    const creneau = (lignes: string) => [
        'BEGIN:VEVENT', 'DTSTART:20261016T120000Z', 'DTEND:20261016T140000Z', 'SUMMARY:x',
        `DESCRIPTION;LANGUAGE=fr:Matière : R5.03 Animation\\n${lignes}\\nSalle : 105\\n`, 'UID:uid-1', 'END:VEVENT',
    ].join('\r\n');
    const lu = (lignes: string) => lireCalendrier(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${creneau(lignes)}\r\nEND:VCALENDAR`, 'x')[0];

    it.each(['Type : DS_2h', 'Mémo : ÉVALUATION', 'Mémo : Évaluation + 1/3 Temps', 'Mémo : DST Examen CC', 'Mémo : Examen- Rattrapage'])('« %s » en est une', (ligne) => {
        expect(lu(ligne)).toMatchObject({ epreuve: 'uid-1', color: 'epreuve', subject: 'R5.03 Animation' });
        // Elle reste un cours : ses rappels et ses filtres ne changent pas.
        expect(lu(ligne).source).toBeUndefined();
    });

    it.each(['Type : TD_2h', 'Mémo : Correction du DST', 'Mémo : Évaluation des enseignements', 'Mémo : Sujets d’examens corrigés en TD', 'Mémo : Dstat', 'Mémo : Examen annulé', 'Mémo : DS reporté au 12/01', 'Mémo : Évaluation du module par les étudiants', 'Mémo : Partiel : pas de séance', 'Type : TD_2h\\nMémo : Rendu du livrable'])('« %s » n\'en est pas une', (ligne) => {
        expect(lu(ligne).epreuve).toBeUndefined();
        expect(lu(ligne).color).not.toBe('epreuve');
    });
});
