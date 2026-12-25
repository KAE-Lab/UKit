/**
 * « Midi », dans la carte du jour (docs/phase-8/6-intelligence.md) : la fenetre du trou, et deux
 * restaurants au plus, chacun avec ce qui le fait proposer. **Repliee par defaut** : la rangee dit le
 * trou, un toucher montre les restaurants, et la carte retient comment on l'a laissee
 * (repliDeMidi.ts). Repliee, elle ne lit rien.
 */

import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Reanimated from 'react-native-reanimated';

import Translator, { type TranslationKey } from '../../../shared/i18n/Translator';
import { tokens, toneColor, type AppThemeType } from '../../../shared/theme/Theme';
import { Icon } from '../../../shared/ui/Icon';
import { PointDeCouleur } from '../../../shared/ui/PointDeCouleur';
import { adoucirLaTransition } from '../../../shared/ui/transitions';
import { useEnfoncement } from '../../../shared/ui/useEnfoncement';
import { formaterDistance } from '../../Campus/services/distance';
import { libelleLisible } from '../../Campus/services/CrousMapping';
import type { EtatDeMidi } from '../hooks/useOuManger';
import type { Plage } from '../services/carteDuJour';
import { formaterDuree, formaterPlage } from '../services/frise';
import { RAYON_DE_MIDI_KM } from '../services/ouManger';
import type { Suggestion } from '../services/OuMangerService';
import { basculerMidi } from '../services/repliDeMidi';
import { ICONE, styles } from './carteDuJourStyles';

export type Navigation = { navigate: (route: string, params?: object) => void } | undefined;

function Proposition({ suggestion, theme, navigation }: { suggestion: Suggestion; theme: AppThemeType; navigation: Navigation }) {
    const { restaurant, attente, plat } = suggestion;
    const distance = formaterDistance(suggestion.distanceKm, Translator.getLanguage());
    const service = formaterPlage(suggestion.service.debut, suggestion.service.fin);
    const motDAttente = attente === null ? null : Translator.get(`SIGNAL_RESTAURANT_ATTENTE_${attente.valeur.toUpperCase()}` as TranslationKey);
    const nomDuPlat = plat === null ? null : plat.recommande ? Translator.get('SIGNAL_PLAT_RECOMMANDE', libelleLisible(plat.nom)) : libelleLisible(plat.nom);
    const enfoncement = useEnfoncement();
    return (
        <Pressable
            onPressIn={enfoncement.onPressIn}
            onPressOut={enfoncement.onPressOut}
            onPress={() => navigation?.navigate('CrousMenu', {
                restaurantId: restaurant.id,
                restaurantName: restaurant.title,
                location: { lat: restaurant.lat, lng: restaurant.lon },
                openingLines: restaurant.openingLines,
            })}
            accessibilityRole="button"
            accessibilityLabel={[restaurant.title, distance, motDAttente ?? service, nomDuPlat].filter(Boolean).join(', ')}
        >
            <Reanimated.View style={[styles.proposition, enfoncement.style]}>
                <View style={styles.corps}>
                    <View style={styles.rangee}>
                        <Text numberOfLines={1} style={[styles.nom, { color: theme.font }]}>{restaurant.title}</Text>
                        <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.font }]}>{distance}</Text>
                    </View>
                    <View style={styles.rangee}>
                        <Text numberOfLines={1} style={[styles.plat, { color: theme.fontSecondary }]}>{nomDuPlat ?? ''}</Text>
                        {attente !== null && motDAttente !== null ? (
                            <View style={styles.attente}>
                                <PointDeCouleur couleur={toneColor(theme, attente.ton)} />
                                <Text style={[styles.petit, { color: attente.enRetrait ? theme.fontSecondary : theme.font }]}>{motDAttente}</Text>
                            </View>
                        ) : (
                            <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{service}</Text>
                        )}
                    </View>
                </View>
                <Icon icon={{ name: 'chevron-right' }} size={ICONE} color={theme.fontTertiary} />
            </Reanimated.View>
        </Pressable>
    );
}

/** La rangee du trou. Sans batiment place, il n'y a rien a chercher : elle ne se deplie pas. */
function EnTete({ fenetre, depliable, deplie, theme }: { fenetre: Plage; depliable: boolean; deplie: boolean; theme: AppThemeType }) {
    const plage = formaterPlage(fenetre.debut, fenetre.fin);
    const libelle = `${Translator.get('CARTE_MIDI')}, ${plage}`;
    const enfoncement = useEnfoncement();
    const contenu = (
        <>
            <View style={styles.titreDeSection}>
                <Icon icon={{ name: 'silverware-fork-knife' }} size={ICONE} color={theme.fontSecondary} />
                <Text style={[styles.libelle, { color: theme.font }]}>{Translator.get('CARTE_MIDI')}</Text>
                <Text style={[styles.libelle, tokens.texte.chiffres, { color: theme.font }]}>{plage}</Text>
            </View>
            <View style={styles.titreDeSection}>
                <Text style={[styles.petit, tokens.texte.chiffres, { color: theme.fontSecondary }]}>{formaterDuree(fenetre.fin - fenetre.debut)}</Text>
                {depliable ? <Icon icon={{ name: deplie ? 'chevron-up' : 'chevron-down' }} size={ICONE} color={theme.fontTertiary} /> : null}
            </View>
        </>
    );
    if (!depliable) return <View style={styles.rangee} accessible accessibilityLabel={libelle}>{contenu}</View>;
    return (
        <Pressable
            onPressIn={enfoncement.onPressIn}
            onPressOut={enfoncement.onPressOut}
            onPress={() => {
                adoucirLaTransition();
                void basculerMidi();
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: deplie }}
            style={styles.toucheDeMidi}
            accessibilityLabel={libelle}
        >
            <Reanimated.View style={[styles.rangee, styles.enTeteDeMidi, enfoncement.style]}>{contenu}</Reanimated.View>
        </Pressable>
    );
}

function Restaurants({ etat, theme, navigation }: { etat: EtatDeMidi; theme: AppThemeType; navigation: Navigation }) {
    if (etat.etat === 'sans-lieu') return null;
    if (etat.etat === 'attente') {
        return <View style={styles.lecture}><ActivityIndicator size="small" color={theme.fontSecondary} /></View>;
    }
    if (etat.etat === 'indisponible' || etat.suggestions.length === 0) {
        return (
            <Text style={[styles.petit, styles.aucun, { color: theme.fontTertiary }]}>
                {etat.etat === 'indisponible' ? Translator.get('CARTE_MIDI_INDISPONIBLE') : Translator.get('CARTE_MIDI_AUCUN', RAYON_DE_MIDI_KM)}
            </Text>
        );
    }
    return etat.suggestions.map((suggestion) => (
        <Proposition key={suggestion.restaurant.id} suggestion={suggestion} theme={theme} navigation={navigation} />
    ));
}

export function Midi({ fenetre, etat, deplie, theme, navigation }: {
    fenetre: Plage;
    etat: EtatDeMidi;
    deplie: boolean;
    theme: AppThemeType;
    navigation: Navigation;
}) {
    return (
        <View style={[styles.section, { borderTopColor: theme.border }]}>
            <EnTete fenetre={fenetre} depliable={etat.etat !== 'sans-lieu'} deplie={deplie} theme={theme} />
            {deplie ? <Restaurants etat={etat} theme={theme} navigation={navigation} /> : null}
        </View>
    );
}
