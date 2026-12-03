/**
 * L'ecran des examens (phase 8, lot 8 ; docs/phase-8/8-examens-ecran-et-planning.md) : ce que la
 * rangee Examens ouvre, a la place du navigateur integre, des qu'une lecture d'Apogee a abouti.
 *
 * **Une page d'agenda, et un instrument en tete.** Le planning d'Apogee est un tableau de huit colonnes
 * qui se lit mal sur un telephone ; ici, les epreuves a venir se rangent par jour comme la vue semaine
 * du Planning (`AgendaDeLaSemaine`) — l'heure de debut et la fin calculee, l'intitule, la salle, la
 * place en chiffre —, et l'instrument de la Scolarite dit en tete ce qu'on cherche le jour J : combien
 * d'epreuves viennent, et le numero d'anonymat, une fois. Une rangee ouvre la fiche de l'epreuve, celle
 * du Planning, avec la carte de son batiment.
 *
 * **Jamais « aucun examen ».** Une liste toute passee le dit, une page vide se dit « rien de publie »,
 * et l'ecran date toujours ce qu'il montre : hors ligne, c'est la derniere lecture. Tirer vers le bas
 * relit la page ; Apogee reste a un toucher.
 */

import React, { useContext, useEffect, useState } from 'react';
import { Animated, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Reanimated from 'react-native-reanimated';
import type { MaterialCommunityIcons } from '@expo/vector-icons';
import moment from 'moment';

import { COULEUR_DES_EPREUVES, ficheDeLEpreuve, textesDesEpreuves, useMemoireDesEpreuves } from '../../../shared/examens';
import type { Epreuve, MemoireDesEpreuves } from '../../../shared/examens/epreuves';
import { lignesDeLEpreuve } from '../../../shared/examens/projection';
import Translator from '../../../shared/i18n/Translator';
import { withHeaderAnimation } from '../../../shared/navigation/NavHelpers';
import { AppContext, upperCaseFirstLetter } from '../../../shared/services/AppCore';
import { maintenantMs } from '../../../shared/services/Temps';
import style, { tokens, toneColor, type AppThemeType } from '../../../shared/theme/Theme';
import { ActionButton } from '../../../shared/ui/ActionButton';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { Icon } from '../../../shared/ui/Icon';
import { ScreenState, TAB_BAR_HEIGHT } from '../../../shared/ui/ScreenState';
import { useEnfoncement } from '../../../shared/ui/useEnfoncement';
import { couleurDeCours } from '../../Planning/services/couleurDeCours';
import { InstrumentScolarite, type ColonneInstrument } from '../components/InstrumentScolarite';
import { derniereLecture, etatDeLEcran, type EtatDeLEcran, type JourDEpreuves } from '../examens/presentation';
import { presenterEchec } from '../services/ScolariteMapping';
import { useCredentials } from '../services/CredentialsContext';

type Navigation = { navigate: (route: string, params?: object) => void };

/** Le texte de la colonne des heures a la taille par defaut ; elle grandit avec la police (AgendaDeLaSemaine). */
const TEXTE_DES_HEURES = 44;
const RAIL = 3;
const ICONE = 16;

function quand(dans: number): string {
    if (dans <= 0) return Translator.get('EXAMENS_AUJOURDHUI');
    if (dans === 1) return Translator.get('EXAMENS_DEMAIN');
    return Translator.get('EXAMENS_DANS_N_JOURS', dans);
}

function RangeeDEpreuve({ epreuve, theme, navigation, largeurDesHeures }: {
    epreuve: Epreuve;
    theme: AppThemeType;
    navigation: Navigation;
    largeurDesHeures: number;
}) {
    const enfoncement = useEnfoncement();
    const textes = textesDesEpreuves();
    const { batiment } = lignesDeLEpreuve(epreuve, textes);
    const debut = moment(epreuve.debut).format('HH:mm');
    const fin = moment(epreuve.fin).format('HH:mm');
    // La fiche du Planning, marquee comme epreuve : son badge, sa source, et la carte de son batiment.
    const ouvrir = () => requestAnimationFrame(() => navigation.navigate('Course', { data: ficheDeLEpreuve(epreuve) }));
    return (
        <Pressable
            onPress={ouvrir}
            onPressIn={enfoncement.onPressIn}
            onPressOut={enfoncement.onPressOut}
            accessibilityRole="button"
            accessibilityLabel={[epreuve.intitule, `${debut} – ${fin}`, epreuve.salle, batiment, epreuve.place === null ? null : textes.place(epreuve.place)].filter(Boolean).join(', ')}
        >
            <Reanimated.View style={[styles.rangee, enfoncement.style]}>
                <View style={[styles.heures, { width: largeurDesHeures }]}>
                    <Text numberOfLines={1} style={[styles.debut, tokens.texte.chiffres, { color: theme.font }]}>{debut}</Text>
                    <Text numberOfLines={1} style={[styles.fin, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{fin}</Text>
                </View>
                <View style={[styles.rail, { backgroundColor: couleurDeCours(theme.courses, COULEUR_DES_EPREUVES) }]} />
                <View style={styles.textes}>
                    <Text numberOfLines={2} style={[styles.intitule, { color: theme.font }]}>{epreuve.intitule}</Text>
                    {epreuve.salle !== '' ? <Text style={[styles.salle, { color: theme.fontSecondary }]}>{epreuve.salle}</Text> : null}
                    {batiment !== null ? <Text numberOfLines={1} style={[styles.salle, { color: theme.fontSecondary }]}>{batiment}</Text> : null}
                </View>
                {epreuve.place !== null ? (
                    <View style={styles.place}>
                        <Text numberOfLines={1} style={[styles.numeroDePlace, tokens.texte.chiffres, { color: theme.font }]}>{epreuve.place}</Text>
                        <Text numberOfLines={1} style={[styles.libelleDePlace, { color: theme.fontTertiary }]}>{Translator.get('EXAMENS_PLACE')}</Text>
                    </View>
                ) : null}
            </Reanimated.View>
        </Pressable>
    );
}

function JourDEpreuves({ jour, theme, navigation, largeurDesHeures }: { jour: JourDEpreuves; theme: AppThemeType; navigation: Navigation; largeurDesHeures: number }) {
    return (
        <View>
            <View style={styles.enTeteDuJour}>
                <Text style={[styles.titreDuJour, { color: jour.dans <= 0 ? theme.accent : theme.font }]}>
                    {upperCaseFirstLetter(moment(jour.jour, 'YYYY-MM-DD').format('dddd D MMMM'))}
                </Text>
                <Text style={[styles.compte, tokens.texte.chiffres, { color: theme.fontTertiary }]}>{quand(jour.dans)}</Text>
            </View>
            <View style={[styles.carte, { backgroundColor: theme.eventBackground, borderColor: theme.contourDeCarte }]}>
                {jour.epreuves.map((epreuve, index) => (
                    <View key={epreuve.id}>
                        {index > 0 ? (
                            <View style={[styles.filet, { backgroundColor: theme.border, marginLeft: tokens.space.md + largeurDesHeures + RAIL + tokens.space.md }]} />
                        ) : null}
                        <RangeeDEpreuve epreuve={epreuve} theme={theme} navigation={navigation} largeurDesHeures={largeurDesHeures} />
                    </View>
                ))}
            </View>
        </View>
    );
}

/** Une ligne d'etat, sous l'instrument : la lecture et sa date, ou ce qui demande d'aller voir la page. */
function LigneDEtat({ icone, texte, couleur }: { icone: keyof typeof MaterialCommunityIcons.glyphMap; texte: string; couleur: string }) {
    return (
        <View style={styles.ligneDEtat}>
            <Icon icon={{ name: icone }} size={ICONE} color={couleur} />
            <Text style={[styles.texteDEtat, tokens.texte.chiffres, { color: couleur }]}>{texte}</Text>
        </View>
    );
}

function EtatDeLaLecture({ memoire, theme }: { memoire: MemoireDesEpreuves; theme: AppThemeType }) {
    const { widgets } = useCredentials();
    const echec = widgets.echecs.examens;
    const avertissement = toneColor(theme, 'warning');
    return (
        <View style={styles.lignesDEtat}>
            <LigneDEtat icone="history" texte={Translator.get('EXAMENS_LU', moment(memoire.luLe).fromNow())} couleur={theme.fontSecondary} />
            {memoire.sansEpreuveLe !== null ? (
                <LigneDEtat icone="alert-outline" texte={Translator.get('EXAMENS_ABSENTES', moment(memoire.sansEpreuveLe).fromNow())} couleur={avertissement} />
            ) : null}
            {memoire.illisibles > 0 ? (
                <LigneDEtat
                    icone="alert-outline"
                    texte={memoire.illisibles === 1 ? Translator.get('EXAMENS_ILLISIBLE_UN') : Translator.get('EXAMENS_ILLISIBLES', memoire.illisibles)}
                    couleur={avertissement}
                />
            ) : null}
            {echec !== undefined ? <LigneDEtat icone="cloud-alert" texte={Translator.get(presenterEchec(echec).titleKey)} couleur={avertissement} /> : null}
        </View>
    );
}

/** Le titre et le message d'un etat sans liste, dates par la derniere lecture. Jamais « aucun examen ». */
function texteDeLEtat(etat: Exclude<EtatDeLEcran, { genre: 'liste' }> | { genre: 'pas-lu' }, lecture: string): { titre: string; message: string } {
    switch (etat.genre) {
        case 'pas-lu':
            return { titre: Translator.get('EXAMENS_PAS_LU_TITRE'), message: Translator.get('EXAMENS_PAS_LU') };
        case 'illisibles':
            return {
                titre: Translator.get('EXAMENS_ILLISIBLES_TITRE'),
                message: etat.nombre === 1 ? Translator.get('EXAMENS_ILLISIBLE_DETAIL', lecture) : Translator.get('EXAMENS_ILLISIBLES_DETAIL', etat.nombre, lecture),
            };
        case 'passees':
            return {
                titre: Translator.get('EXAMENS_PASSEES_TITRE'),
                message: etat.nombre === 1 ? Translator.get('EXAMENS_PASSEE', lecture) : Translator.get('EXAMENS_PASSEES', etat.nombre, lecture),
            };
        default:
            return { titre: Translator.get('EXAMENS_RIEN_TITRE'), message: Translator.get('EXAMENS_RIEN', lecture) };
    }
}

/**
 * Un etat sans liste, a l'ancrage des etats plein ecran et sans carte : l'ecran n'a rien d'autre a
 * montrer. La barre est deja comptee par `headerPadding`, d'ou `topOffset={0}` (ScreenState).
 */
function EtatSansListe({ etat, lecture, theme, ouvrirApogee }: {
    etat: Exclude<EtatDeLEcran, { genre: 'liste' }> | { genre: 'pas-lu' };
    lecture: string;
    theme: AppThemeType;
    ouvrirApogee: () => void;
}) {
    const { titre, message } = texteDeLEtat(etat, lecture);
    return (
        <ScreenState theme={theme} topOffset={0}>
            <EmptyState
                theme={theme}
                variant="plain"
                icon={etat.genre === 'passees' ? 'calendar-check-outline' : etat.genre === 'illisibles' ? 'calendar-question' : 'calendar-blank-outline'}
                title={titre}
                message={message}
                action={{ label: Translator.get('EXAMENS_OUVRIR_APOGEE'), onPress: ouvrirApogee, icon: 'open-in-new' }}
            />
        </ScreenState>
    );
}

function Contenu({ memoire, maintenant, theme, navigation }: { memoire: MemoireDesEpreuves; maintenant: number; theme: AppThemeType; navigation: Navigation }) {
    const { fontScale } = useWindowDimensions();
    const largeurDesHeures = Math.ceil(TEXTE_DES_HEURES * Math.max(1, fontScale));
    const ouvrirApogee = () => navigation.navigate('WebBrowser', { entrypoint: 'examens' });
    const etat = etatDeLEcran(memoire, maintenant);

    if (etat.genre !== 'liste') {
        return <EtatSansListe etat={etat} lecture={moment(derniereLecture(memoire)).fromNow()} theme={theme} ouvrirApogee={ouvrirApogee} />;
    }

    const colonnes: ColonneInstrument[] = [{
        cle: 'a-venir',
        icone: { name: 'calendar-check-outline' },
        chiffre: etat.nombre,
        texte: Translator.get('EXAMENS_A_VENIR'),
        accessibilite: `${etat.nombre} ${Translator.get('EXAMENS_A_VENIR')}`,
    }];
    if (memoire.anonymat !== null) {
        colonnes.push({
            cle: 'anonymat',
            icone: { name: 'card-account-details-outline' },
            chiffre: memoire.anonymat,
            texte: Translator.get('EXAMENS_ANONYMAT'),
            accessibilite: `${Translator.get('EXAMENS_ANONYMAT')} ${memoire.anonymat}`,
        });
    }

    return (
        <>
            <InstrumentScolarite theme={theme} colonnes={colonnes} pied={<EtatDeLaLecture memoire={memoire} theme={theme} />} />
            {etat.jours.map((jour) => (
                <JourDEpreuves key={jour.jour} jour={jour} theme={theme} navigation={navigation} largeurDesHeures={largeurDesHeures} />
            ))}
            <ActionButton
                theme={theme}
                variant="tonal"
                label={Translator.get('EXAMENS_OUVRIR_APOGEE')}
                icon={{ name: 'open-in-new' }}
                onPress={ouvrirApogee}
                style={styles.bouton}
            />
        </>
    );
}

function ExamensScreen({ navigation, headerPadding, onAnimatedScroll }: {
    navigation: Navigation;
    headerPadding?: ViewStyle;
    onAnimatedScroll?: (evenement: unknown) => void;
}) {
    const { themeName } = useContext(AppContext);
    const theme = style.Theme[themeName];
    const memoire = useMemoireDesEpreuves();
    const { widgets } = useCredentials();
    const enCours = widgets.pointEnCours === 'examens';
    // L'heure se relit chaque minute : une epreuve qui finit pendant que l'ecran est ouvert le quitte.
    const [maintenant, setMaintenant] = useState(maintenantMs);
    useEffect(() => {
        const minuterie = setInterval(() => setMaintenant(maintenantMs()), 60_000);
        return () => clearInterval(minuterie);
    }, []);

    return (
        <Animated.ScrollView
            style={[styles.ecran, { backgroundColor: theme.background }]}
            onScroll={onAnimatedScroll as never}
            scrollEventThrottle={16}
            contentContainerStyle={[headerPadding, styles.contenu]}
            showsVerticalScrollIndicator={false}
            refreshControl={(
                <RefreshControl
                    refreshing={enCours}
                    onRefresh={() => { void widgets.relancer('examens'); }}
                    tintColor={theme.fontSecondary}
                    colors={[theme.accent]}
                    progressBackgroundColor={theme.cardBackground}
                />
            )}
        >
            {/* `undefined` le temps que le trousseau reponde : rien plutot qu'un etat vide qui mentirait. Sans
                lecture gardee (une deconnexion pendant que l'ecran est ouvert), Apogee reste a un toucher. */}
            {memoire === undefined ? null : memoire === null
                ? <EtatSansListe etat={{ genre: 'pas-lu' }} lecture="" theme={theme} ouvrirApogee={() => navigation.navigate('WebBrowser', { entrypoint: 'examens' })} />
                : <Contenu memoire={memoire} maintenant={maintenant} theme={theme} navigation={navigation} />}
        </Animated.ScrollView>
    );
}

const styles = StyleSheet.create({
    ecran: {
        flex: 1,
    },
    contenu: {
        paddingBottom: tokens.space.xxl + TAB_BAR_HEIGHT,
        gap: tokens.space.lg,
    },
    enTeteDuJour: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginHorizontal: tokens.space.xl,
        marginBottom: tokens.space.sm,
    },
    titreDuJour: {
        fontSize: tokens.fontSize.md,
        fontWeight: tokens.fontWeight.semibold,
    },
    compte: {
        fontSize: tokens.fontSize.sm,
        fontWeight: tokens.fontWeight.medium,
    },
    carte: {
        marginHorizontal: tokens.space.md,
        borderRadius: tokens.radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
        ...tokens.shadow.sm,
    },
    rangee: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: tokens.space.md,
        paddingVertical: tokens.space.sm + tokens.space.xs,
        gap: tokens.space.md,
    },
    heures: {
        alignSelf: 'flex-start',
    },
    debut: {
        fontSize: tokens.fontSize.sm,
        fontWeight: tokens.fontWeight.semibold,
    },
    fin: {
        fontSize: tokens.fontSize.xs,
        marginTop: tokens.space.xxs,
    },
    rail: {
        width: RAIL,
        alignSelf: 'stretch',
    },
    textes: {
        flex: 1,
    },
    intitule: {
        fontSize: tokens.fontSize.md,
        fontWeight: tokens.fontWeight.semibold,
    },
    salle: {
        fontSize: tokens.fontSize.sm,
        marginTop: tokens.space.xxs,
    },
    place: {
        alignItems: 'flex-end',
        minWidth: 44,
    },
    numeroDePlace: {
        fontSize: tokens.fontSize.lg,
        fontWeight: tokens.fontWeight.semibold,
    },
    libelleDePlace: {
        fontSize: tokens.fontSize.xs,
        fontWeight: tokens.fontWeight.semibold,
    },
    filet: {
        height: StyleSheet.hairlineWidth,
    },
    lignesDEtat: {
        gap: tokens.space.xs,
    },
    ligneDEtat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.space.sm,
    },
    texteDEtat: {
        flex: 1,
        fontSize: tokens.fontSize.sm,
    },
    bouton: {
        marginHorizontal: tokens.space.md,
    },
});

export default withHeaderAnimation(ExamensScreen);
