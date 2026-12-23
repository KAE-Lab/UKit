/**
 * Les bandeaux et les etats plein ecran du planning, sortis de `ScheduleList`.
 *
 * `ScheduleList` est un composant a classe dense qui charge, met en cache, derive et rend ; le
 * jalon 6.1.x-D lui a ajoute la fusion des calendriers du telephone, et il a franchi la limite de
 * 400 lignes. Ce qui vit ici ne porte aucun etat : un bandeau qui dit « ce que tu vois est
 * partiel », et les trois etats — pas de favori, journee libre, chargement — dans l'hote commun
 * des etats plein ecran (shared/ui/ScreenState). Les sortir est le decoupage que la regle prescrit,
 * et il ne change rien au rendu.
 */

import React, { useEffect, useRef } from 'react';
import { Animated, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import moment from 'moment';

import { tokens, type AppThemeType } from '../../../shared/theme/Theme';
import Translator from '../../../shared/i18n/Translator';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ChargementPleinePage } from '../../../shared/ui/ChargementPleinePage';
import { ScreenState } from '../../../shared/ui/ScreenState';
import { Icon } from '../../../shared/ui/Icon';
import { intituleDe, type Changement } from '../services/changements';
import type { PlanningEvent, PlanningWeekDay } from '../services/PlanningAssembly';
import { HAUTEUR_DU_FONDU } from '../../../shared/ui/FonduDeBord';
import { AgendaDeLaSemaine } from './AgendaDeLaSemaine';
import { BandeauJourneeEntiere } from './BandeauJourneeEntiere';
import { CarteDuJour, type CarteDuJourProps } from './CarteDuJour';

/**
 * L'hote des etats plein ecran du planning.
 *
 * `topOffset={0}` : `DayViewHeader` est rendu **au-dessus** du planning, dans le flux, et non en
 * en-tete transparent. La boite du planning est donc deja la surface libre, et lui appliquer la
 * compensation d'en-tete descendrait le bloc de 130 points (shared/ui/ScreenState).
 */
export function EtatPlanning({ theme, children }: { theme: AppThemeType; children: React.ReactNode }) {
    return (
        <ScreenState theme={theme} background={theme.courseBackground} topOffset={0}>
            {children}
        </ScreenState>
    );
}

/**
 * Un bandeau au-dessus de la liste : la forme que ce depot donne a « ce que tu vois est partiel ».
 *
 * Deux raisons l'affichent, et elles peuvent coexister — une donnee servie depuis le cache, et un
 * groupe favori que le referentiel ne resout plus. Aucune des deux n'est un echec : le planning
 * est la, il lui manque quelque chose, et le taire serait pire que de l'ecrire.
 */
function Notice({ texte, icone, theme }: { texte: string; icone: boolean; theme: AppThemeType }) {
    return (
        <View style={{
            flexDirection: 'row', alignItems: 'center', backgroundColor: theme.greyBackground,
            paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm,
            borderRadius: tokens.radius.md, marginBottom: tokens.space.md, marginHorizontal: tokens.space.md
        }}>
            {icone && <Icon icon={{ name: 'clock-outline' }} size={14} color={theme.fontSecondary} style={{ marginRight: tokens.space.xs }} />}
            <Text style={{ fontSize: tokens.fontSize.xs, color: theme.fontSecondary, flex: 1 }}>{texte}</Text>
        </View>
    );
}

export function NoticesPlanning({ cacheDate, manquants, changements, mode, theme }: {
    cacheDate: moment.MomentInput | null; manquants: readonly string[]; changements: readonly Changement[]; mode: 'day' | 'week'; theme: AppThemeType;
}) {
    const bandeaux: React.ReactNode[] = [];

    if (cacheDate !== null) {
        bandeaux.push(<Notice key="cache" texte={Translator.get('OFFLINE_DISPLAY_FROM_DATE', moment(cacheDate).format('lll'))} icone={mode === 'week'} theme={theme} />);
    }

    // Un favori perime ne vide plus le planning agrege : les autres sont joues, et celui-la est
    // **nomme**. Un referentiel se perime a chaque rentree, donc ce cas est ordinaire (jalon 6-I).
    if (manquants.length > 0) {
        bandeaux.push(<Notice key="manquants" texte={Translator.get('TIMETABLE_GROUPS_MISSING', manquants.join(', '))} icone={false} theme={theme} />);
    }

    // Un cours retire depuis la derniere lecture, ecrit tel que la source le donnait (lot 6, changements.ts).
    for (const changement of changements) {
        if (changement.genre !== 'retire') continue;
        const { debut, fin } = changement.cours;
        const intitule = intituleDe(changement.cours);
        bandeaux.push(<Notice key={`retire-${intitule}-${debut}`} texte={Translator.get('PLANNING_RETIRE', intitule, `${debut}–${fin}`)} icone={false} theme={theme} />);
    }

    if (bandeaux.length === 0) return null;
    return <View style={{ paddingBottom: tokens.space.sm }}>{bandeaux}</View>;
}

/**
 * L'en-tete de la frise : les bandeaux, la carte du jour quand elle a sa place (lot 6), puis les
 * journees entieres du telephone (6.1.x-D).
 */
export function EnTeteDeLaJournee({ listHeader, carte, bandeaux, theme, navigation }: {
    listHeader: React.ReactNode;
    carte: Pick<CarteDuJourProps, 'horaires' | 'changements' | 'jour'> | null;
    bandeaux: readonly PlanningEvent[];
    theme: AppThemeType;
    navigation?: unknown;
}) {
    return (
        <>
            {listHeader}
            {carte !== null ? <CarteDuJour {...carte} theme={theme} navigation={navigation as CarteDuJourProps['navigation']} /> : null}
            {bandeaux.map((evenement) => <BandeauJourneeEntiere key={evenement.id} evenement={evenement} theme={theme} />)}
        </>
    );
}

/**
 * La semaine en agenda, qui defile sous l'en-tete et son fondu (7-J, deuxieme passe).
 *
 * Elle s'ouvre sur aujourd'hui : un jeudi, elle montrait les cours passes de lundi et de mardi, et le
 * jour cherche etait hors de l'ecran. Les jours passes restent au-dessus. Le calage suit la mise en
 * page tant que personne n'a touche la liste : le cache s'affiche d'abord, la source le remplace.
 */
export function VueDeLaSemaine({ listHeader, jours, lundi, theme, navigation, onScroll }: {
    listHeader: React.ReactNode;
    jours: PlanningWeekDay[];
    lundi: moment.Moment;
    theme: AppThemeType;
    navigation?: unknown;
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
    const defilement = useRef<ScrollView>(null);
    const touche = useRef(false);
    const semaine = lundi.format('YYYY-MM-DD');
    useEffect(() => {
        touche.current = false;
    }, [semaine]);
    const calerSurAujourdhui = (event: LayoutChangeEvent) => {
        if (touche.current) return;
        defilement.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - HAUTEUR_DU_FONDU), animated: false });
    };
    return (
        <Animated.ScrollView
            ref={defilement}
            onScrollBeginDrag={() => { touche.current = true; }}
            showsVerticalScrollIndicator={false}
            style={{ flex: 1, backgroundColor: theme.courseBackground }}
            contentContainerStyle={{ paddingTop: HAUTEUR_DU_FONDU, paddingBottom: tokens.space.xxl + 80 }}
            onScroll={onScroll}
            scrollEventThrottle={16}
        >
            {listHeader}
            <AgendaDeLaSemaine
                jours={jours}
                repli={(rang) => lundi.clone().add(rang, 'days')}
                theme={theme}
                onAujourdhui={calerSurAujourdhui}
                navigation={navigation as { navigate: (route: string, params?: object) => void } | undefined}
            />
        </Animated.ScrollView>
    );
}

export function FavorisVides({ theme, onChercher }: { theme: AppThemeType; onChercher: () => void }) {
    return (
        <EtatPlanning theme={theme}>
            <EmptyState
                variant="plain"
                icon="star-outline"
                title={Translator.get('FAVORITES_EMPTY_TITLE')}
                message={Translator.get('FAVORITES_EMPTY')}
                theme={theme}
                action={{ label: Translator.get('GROUPS_LIST'), onPress: onChercher, icon: 'magnify' }}
            />
        </EtatPlanning>
    );
}

/**
 * La journee sans cours. Des confettis, pas un calendrier vide : une journee libre est une bonne
 * nouvelle. La passe « voix » (7-J) lui donne **un** rebondissement, le week-end, et dit
 * « aujourd'hui » quand c'est aujourd'hui ; le reste ne change pas, pour tenir a la dixieme lecture.
 * Le dimanche n'a jamais de cours, et un samedi vide ne precede jamais un cours le dimanche : « avant
 * lundi » est toujours vrai.
 */
export function JourneeVide({ theme, listHeader, jour, groupeInactif }: {
    theme: AppThemeType;
    listHeader: React.ReactNode;
    jour: moment.MomentInput;
    /**
     * Present quand le groupe favori n'a aucun cours sur des semaines autour de ce jour : l'etat le
     * dit et mene a la recherche de groupes, au lieu d'une journee libre de plus (retour du
     * 2026-09-17, groupeInactif.ts).
     */
    groupeInactif?: () => void;
}) {
    const date = moment(jour);
    const weekEnd = date.isoWeekday() >= 6;
    const aujourdhui = date.isSame(moment(), 'day');
    if (groupeInactif !== undefined) {
        return (
            <View style={{ flex: 1 }}>
                {listHeader}
                <EtatPlanning theme={theme}>
                    <EmptyState
                        variant="plain"
                        icon="calendar-question"
                        title={Translator.get('GROUP_INACTIVE_TITLE')}
                        message={Translator.get('GROUP_INACTIVE_MESSAGE')}
                        theme={theme}
                        action={{ label: Translator.get('GROUPS_LIST'), onPress: groupeInactif, icon: 'magnify' }}
                    />
                </EtatPlanning>
            </View>
        );
    }
    return (
        <View style={{ flex: 1 }}>
            {listHeader}
            <EtatPlanning theme={theme}>
                <EmptyState
                    variant="plain"
                    icon={weekEnd ? 'sofa-outline' : 'party-popper'}
                    title={Translator.get(weekEnd ? 'WEEKEND_TITLE' : 'NO_CLASS_THIS_DAY_TITLE')}
                    message={Translator.get(weekEnd ? 'WEEKEND_MESSAGE' : aujourdhui ? 'NO_CLASS_TODAY' : 'NO_CLASS_THIS_DAY')}
                    theme={theme}
                />
            </EtatPlanning>
        </View>
    );
}

export function ChargementPlanning({ theme }: { theme: AppThemeType }) {
    return (
        <ChargementPleinePage
            theme={theme}
            message={Translator.get('LOADING_TIMETABLE')}
            patience={Translator.get('LOADING_PATIENCE_UNIVERSITY')}
            background={theme.courseBackground}
            topOffset={0}
        />
    );
}
