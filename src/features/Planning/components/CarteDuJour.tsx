/**
 * La journee en une carte (docs/phase-8/6-intelligence.md), en tete de la frise, le jour meme.
 *
 * **Un instrument, pas un resume ecrit.** L'heure du premier cours en grand et celle de la fin, la
 * journee en jauge — les plages occupees dans la teinte du Planning, le passe estompe, les trous en
 * creux, l'heure d'un trait —, puis le compte des cours et des trous. Dessous, midi, replie jusqu'au
 * toucher : la fenetre du trou, puis deux restaurants au plus (MidiDuJour.tsx). Puis ce qui a
 * change depuis la derniere lecture. Une epreuve se compte, sans rangee a elle : la frise la montre deja
 * juste dessous. Aucune phrase qui explique, aucun point lumineux : le seul rond est le point de ton de
 * l'attente, celui de la fiche du restaurant.
 *
 * Elle se tait quand elle n'a rien a dire (carteDuJour.ts) ; la surface est celle des cartes de cours.
 */

import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import moment from 'moment';

import Translator from '../../../shared/i18n/Translator';
import { tokens, toneColor, type AppThemeType } from '../../../shared/theme/Theme';
import { Icon } from '../../../shared/ui/Icon';
import { useOuManger } from '../hooks/useOuManger';
import { avantEcrit, intituleDe, type Changement } from '../services/changements';
import { composerLaCarte, type ModeleDeLaCarte } from '../services/carteDuJour';
import { formaterDuree, formaterHeure } from '../services/frise';
import { trouDeMidi } from '../services/ouManger';
import type { PlanningEvent } from '../services/PlanningAssembly';
import { useMidiDeplie } from '../services/repliDeMidi';
import { ICONE, styles } from './carteDuJourStyles';
import { useMinuteDuJour } from './Frise';
import { Midi, type Navigation } from './MidiDuJour';

function Jauge({ jauge, minute, theme }: { jauge: NonNullable<ModeleDeLaCarte['jauge']>; minute: number; theme: AppThemeType }) {
    const duree = jauge.fin - jauge.debut;
    const part = (minutes: number) => `${((minutes - jauge.debut) / duree) * 100}%` as const;
    return (
        <View style={styles.zoneDeJauge}>
            <View style={[styles.jauge, { backgroundColor: theme.greyBackground }]}>
                {jauge.segments.map((segment) => (
                    <View
                        key={segment.debut}
                        style={[styles.segment, segment.fin <= minute && styles.passe, {
                            left: part(segment.debut),
                            width: `${((segment.fin - segment.debut) / duree) * 100}%`,
                            backgroundColor: theme.accent,
                            borderRightColor: theme.eventBackground,
                        }]}
                    />
                ))}
            </View>
            {jauge.maintenant !== null ? (
                <View style={[styles.trait, { left: part(jauge.maintenant), backgroundColor: theme.font }]} />
            ) : null}
        </View>
    );
}

function LaJournee({ modele, minute, theme }: { modele: ModeleDeLaCarte; minute: number; theme: AppThemeType }) {
    const jauge = modele.jauge;
    if (jauge === null) return null;
    // Les cours, puis les epreuves s'il y en a : une journee d'examens ne se resume pas a « 0 cours » (lot 8).
    const cours = [
        modele.nombreDeCours > 0 || modele.nombreDEpreuves === 0 ? Translator.get(modele.nombreDeCours === 1 ? 'AGENDA_UN_COURS' : 'AGENDA_N_COURS', modele.nombreDeCours) : null,
        modele.nombreDEpreuves > 0 ? Translator.get(modele.nombreDEpreuves === 1 ? 'CARTE_UNE_EPREUVE' : 'CARTE_N_EPREUVES', modele.nombreDEpreuves) : null,
    ].filter(Boolean).join(', ');
    const trous = modele.trous.length === 0 ? null : modele.trous.length === 1
        ? Translator.get('CARTE_UN_TROU', formaterDuree(modele.dureeDesTrous))
        : Translator.get('CARTE_N_TROUS', modele.trous.length, formaterDuree(modele.dureeDesTrous));
    return (
        <View accessible accessibilityLabel={[Translator.get('CARTE_JOURNEE', formaterHeure(jauge.debut), formaterHeure(jauge.fin)), cours, trous].filter(Boolean).join(', ')}>
            <View style={styles.bornes}>
                <Text style={[tokens.texte.heure, { color: theme.font }]}>{formaterHeure(jauge.debut)}</Text>
                <Text style={[styles.fin, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{formaterHeure(jauge.fin)}</Text>
            </View>
            <Jauge jauge={jauge} minute={minute} theme={theme} />
            <View style={styles.bornes}>
                <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{cours}</Text>
                {trous !== null ? <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{trous}</Text> : null}
            </View>
        </View>
    );
}

/** Ce qui a change, ecrit : la nouvelle valeur d'abord, puis ce qu'elle remplace ; ou « Retire ». */
function detailDuChangement(changement: Changement): string {
    if (changement.genre === 'retire') return Translator.get('CARTE_RETIRE');
    const { cours } = changement;
    const maintenant = [changement.heure ? `${cours.debut}–${cours.fin}` : null, changement.salle ? cours.salle : null].filter(Boolean).join(', ');
    // Une salle retiree sans autre changement n'a pas de valeur nouvelle : seul l'avant se dit.
    return maintenant === '' ? Translator.get('COURS_AVANT', avantEcrit(changement)) : Translator.get('CARTE_CHANGE', maintenant, avantEcrit(changement));
}

/**
 * Une rangee par cours : l'intitule et son heure, puis ce qui a change, au ton d'avertissement. Sur
 * deux lignes : une salle s'ecrit longue (« CREMI - Bat. A28 Salle 204 »), et sur une seule, elle
 * ecrasait l'intitule (banc du 2026-11-25).
 */
function Changements({ changements, theme }: { changements: readonly Changement[]; theme: AppThemeType }) {
    const avertissement = toneColor(theme, 'warning');
    return (
        <View style={[styles.section, { borderTopColor: theme.border }]}>
            {changements.map((changement) => (
                <View
                    key={`${changement.genre}-${changement.cours.id}-${changement.cours.debut}`}
                    style={styles.changement}
                    accessible
                    accessibilityLabel={`${intituleDe(changement.cours)}, ${changement.cours.debut}, ${detailDuChangement(changement)}`}
                >
                    <Icon icon={{ name: changement.genre === 'retire' ? 'calendar-remove-outline' : 'update' }} size={ICONE} color={avertissement} style={styles.iconeDeChangement} />
                    <View style={styles.corps}>
                        <View style={styles.rangee}>
                            <Text numberOfLines={1} style={[styles.sujet, { color: theme.font }]}>{intituleDe(changement.cours)}</Text>
                            <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{changement.cours.debut}</Text>
                        </View>
                        <Text numberOfLines={1} style={[styles.petit, tokens.texte.chiffres, { color: avertissement }]}>{detailDuChangement(changement)}</Text>
                    </View>
                </View>
            ))}
        </View>
    );
}

export interface CarteDuJourProps {
    /** Les elements a heures du jour, cours et evenements, tels que la frise les recoit. */
    horaires: readonly PlanningEvent[];
    changements: readonly Changement[];
    jour: moment.MomentInput;
    theme: AppThemeType;
    navigation?: Navigation;
}

export function CarteDuJour({ horaires, changements, jour, theme, navigation }: CarteDuJourProps) {
    const minute = useMinuteDuJour(jour);
    const midi = useMemo(() => trouDeMidi(horaires), [horaires]);
    const modele = useMemo(() => (minute === null ? null : composerLaCarte(horaires, minute, changements)), [horaires, minute, changements]);
    // Midi ne se dit plus une fois le trou passe : la carte ne parle que de ce qui vient.
    const midiAVenir = midi !== null && minute !== null && minute < midi.fenetre.fin;
    // Replie, midi ne lit rien : la recherche part au toucher.
    const deplie = useMidiDeplie();
    const ouManger = useOuManger(midi, minute, deplie && midiAVenir && modele !== null);

    if (modele === null || minute === null) return null;
    return (
        <View style={[styles.carte, { backgroundColor: theme.eventBackground, borderColor: theme.contourDeCarte }]}>
            <LaJournee modele={modele} minute={minute} theme={theme} />
            {midiAVenir && midi !== null ? <Midi fenetre={midi.fenetre} etat={ouManger} deplie={deplie} theme={theme} navigation={navigation} /> : null}
            {modele.changements.length > 0 ? <Changements changements={modele.changements} theme={theme} /> : null}
        </View>
    );
}
