/**
 * La carte embarquee dans une fiche : MapLibre GL et OpenFreeMap dans une WebView, sans navigation.
 *
 * Le HTML de carte etait ecrit deux fois — la fiche de cours et l'ecran plein-page — et les fiches
 * de restaurant et de bibliotheque en demandaient une troisieme copie. C'est desormais l'unique
 * generateur (pageDeCarte.ts) ; l'ecran plein-page, qui n'avait plus que ces deux fiches pour
 * l'ouvrir, disparait avec la mutualisation : une carte se lit dans la fiche, elle ne se visite pas.
 *
 * **Le fond est le style Positron servi par OpenFreeMap** — sans cle, sans inscription, autorise en
 * production, sur donnees OpenStreetMap. L'historique compte : les tuiles CartoDB Voyager sans cle
 * sont passees sous un filigrane « API key required » le 2026-08-30 (elles n'etaient gratuites que
 * par tolerance), et les tuiles standard d'OSM, reellement publiques, ont un style trop charge pour
 * une banniere de fiche. Positron est le style epure dessine par CARTO, passe en open source — le
 * rendu qu'on voulait, sur un service qui promet de rester libre. C'est du vectoriel, d'ou MapLibre
 * GL a la place de Leaflet ; l'attribution reste visible, la politique d'OSM l'exige.
 *
 * En sombre, la page prend le style « dark » du meme service, repeint avec les teintes du theme
 * (`teintesDuFondSombre`) : la carte Positron faisait un panneau blanc au milieu d'une fiche noire.
 *
 * Le composant remplit son parent : c'est l'appelant qui decide la hauteur — pleine page sous la
 * fiche de cours, banniere dans une fiche de campus — et qui porte la surface (rayon, filet, ombre).
 */

import React, { useContext } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { AppContext } from '../services/AppCore';
import { tokens, type AppThemeType } from '../theme/Theme';
import { lienVersLePlan } from './lienVersLePlan';
import { generateMapHtml, type MapMarker } from './pageDeCarte';
import { Icon } from '../ui/Icon';

export interface EmbeddedMapProps {
    /** Le premier marqueur centre la carte et sert de destination au plan externe. */
    markers: MapMarker[];
    theme: AppThemeType;
    zoom?: number;
}

export function EmbeddedMap({ markers, theme, zoom = 16 }: EmbeddedMapProps) {
    const { themeName } = useContext(AppContext);
    const sombre = themeName === 'dark';
    if (markers.length === 0) return null;

    const onPressExternalMap = () => {
        Linking.openURL(lienVersLePlan(markers[0])).catch((err) => console.error('An error occurred', err));
    };

    return (
        <View style={{ flex: 1 }}>
            <WebView
                originWhitelist={['*']}
                source={{ html: generateMapHtml(markers, theme, zoom, sombre) }}
                style={{ flex: 1, backgroundColor: theme.greyBackground }}
                scrollEnabled={false}
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
            />

            {/* Le plan externe reste un geste secondaire : un bouton pose sur la carte, pas un ecran. */}
            <View style={{ position: 'absolute', top: tokens.space.sm, right: tokens.space.sm }}>
                <TouchableOpacity
                    onPress={onPressExternalMap}
                    style={{
                        // En sombre, le fond de la carte est celui des cartes : le bouton prend un ton au-dessus.
                        backgroundColor: sombre ? theme.greyBackground : theme.cardBackground,
                        borderRadius: tokens.radius.md,
                        padding: tokens.space.sm,
                        ...tokens.shadow.md,
                    }}>
                    <Icon icon={{ name: 'map-search-outline' }} size={28} color={theme.accent ?? theme.primary} />
                </TouchableOpacity>
            </View>
        </View>
    );
}
