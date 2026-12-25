/**
 * Les styles de la carte du jour, partages par ses sections : CarteDuJour.tsx et MidiDuJour.tsx.
 */

import { StyleSheet } from 'react-native';

import { tokens } from '../../../shared/theme/Theme';

const HAUTEUR_DE_JAUGE = 8;
/** Le trait de l'heure deborde la jauge d'un cran de chaque cote : il se lit sans cacher les segments. */
const HAUTEUR_DU_TRAIT = HAUTEUR_DE_JAUGE + tokens.space.sm;
export const ICONE = 16;

export const styles = StyleSheet.create({
    // La surface des cartes de cours (CourseRow) : la carte du jour est un element de la meme frise.
    carte: {
        marginHorizontal: tokens.space.md,
        marginTop: tokens.space.xs,
        marginBottom: tokens.space.sm,
        padding: tokens.space.md,
        gap: tokens.space.sm,
        borderRadius: tokens.radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        ...tokens.shadow.sm,
    },
    bornes: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
    },
    fin: {
        fontSize: tokens.fontSize.md,
        fontWeight: tokens.fontWeight.medium,
    },
    zoneDeJauge: {
        height: HAUTEUR_DU_TRAIT,
        justifyContent: 'center',
        marginVertical: tokens.space.xxs,
    },
    jauge: {
        height: HAUTEUR_DE_JAUGE,
        borderRadius: tokens.radius.pill,
        overflow: 'hidden',
    },
    segment: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        // Deux cours qui se suivent restent deux : un filet de la couleur de la carte les separe.
        borderRightWidth: tokens.space.xxs,
    },
    // Un cours passe s'estompe, comme sa carte dans la frise (CourseRow).
    passe: {
        opacity: 0.5,
    },
    trait: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        width: tokens.space.xxs,
        marginLeft: -tokens.space.xxs / 2,
        borderRadius: tokens.radius.pill,
    },
    petit: {
        fontSize: tokens.fontSize.sm,
    },
    section: {
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingTop: tokens.space.sm,
        gap: tokens.space.sm,
    },
    // Seule en tete de la carte (une journee sans jauge), la section n'a rien a separer au-dessus d'elle.
    premiereSection: {
        borderTopWidth: 0,
        paddingTop: 0,
    },
    epreuve: {
        gap: tokens.space.xxs,
    },
    sousLaRangee: {
        paddingLeft: ICONE + tokens.space.sm,
        gap: tokens.space.xxs,
    },
    rangee: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: tokens.space.sm,
    },
    titreDeSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.space.sm,
        flexShrink: 1,
    },
    libelle: {
        fontSize: tokens.fontSize.md,
        fontWeight: tokens.fontWeight.semibold,
    },
    sujet: {
        flexShrink: 1,
        fontSize: tokens.fontSize.md,
    },
    proposition: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.space.sm,
        minHeight: 44,
        paddingLeft: ICONE + tokens.space.sm,
    },
    corps: {
        flex: 1,
        gap: tokens.space.xxs,
    },
    nom: {
        flexShrink: 1,
        fontSize: tokens.fontSize.md,
        fontWeight: tokens.fontWeight.medium,
    },
    plat: {
        flexShrink: 1,
        fontSize: tokens.fontSize.sm,
    },
    attente: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.space.xs,
    },
    changement: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: tokens.space.sm,
    },
    // L'icone s'aligne sur la premiere ligne, celle de l'intitule.
    iconeDeChangement: {
        marginTop: tokens.space.xxs,
    },
    // L'en-tete de midi se touche : 44 points de haut, sans ecarter la carte plus que ses voisins.
    toucheDeMidi: {
        marginVertical: -tokens.space.sm,
    },
    enTeteDeMidi: {
        minHeight: 44,
    },
    // La hauteur d'une proposition : la carte ne saute pas quand la premiere arrive.
    lecture: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    aucun: {
        paddingLeft: ICONE + tokens.space.sm,
    },
});
