/**
 * La page HTML de la carte embarquee, sans React ni React Native : ce qu'elle charge et ce qu'elle
 * insere se verifie sous vitest (pageDeCarte.test.ts). Le choix du fond et du moteur est raconte dans
 * EmbeddedMap.tsx et docs/cartographie.md.
 */

import type { AppThemeType } from '../theme/Theme';

export interface MapMarker {
    lat: number;
    lng: number;
    title: string;
}

/**
 * MapLibre vient d'un CDN : aucun lockfile ne le porte, donc ni `npm audit` ni Dependabot ne signalent
 * ses failles. La version se surveille a la main (docs/cartographie.md). Les empreintes sont celles du
 * paquet npm : la WebView refuse un fichier qui ne leur correspond pas, et elles changent avec la version.
 */
const MAPLIBRE = {
    base: 'https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl',
    js: 'sha384-X6kbdejl82fAIaiA17OIV7LfhWyT6rQvwuUjE6h1+vcrMM+DMjVkzy6lgHDrNksF',
    css: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK',
};

/**
 * Un nom de lieu vient d'une source tierce et traverse deux langages : le gabarit JavaScript de la
 * page, puis le HTML de l'etiquette. En entites numeriques, aucun de ses caracteres n'agit sur l'un
 * ni sur l'autre.
 */
function texteDansLaPage(texte: string): string {
    return texte.replace(/[&<>"'`\\$]/g, (caractere) => `&#${caractere.charCodeAt(0)};`);
}

/** L'etiquette d'un marqueur : le design SVG d'origine, porte tel quel sur `maplibregl.Marker`. */
function markerJs(marker: MapMarker, theme: AppThemeType): string {
    return `
        var markerEl = document.createElement('div');
        markerEl.innerHTML = \`
            <div style="display: flex; flex-direction: column; align-items: center;">
                <div style="background-color: ${theme.primary}; padding: 4px 8px; border-radius: 4px; box-shadow: 0px 4px 6px rgba(0,0,0,0.3);">
                    <span style="color: #FFFFFF; font-weight: bold; font-size: 12px; font-family: sans-serif; white-space: nowrap;">
                        ${texteDansLaPage(marker.title)}
                    </span>
                </div>
                <svg height="10" width="12" style="margin-top: -1px;">
                    <polygon points="0,0 6,10 12,0" fill="${theme.primary}" />
                </svg>
            </div>
        \`;
        new maplibregl.Marker({ element: markerEl, anchor: 'bottom' })
            .setLngLat([${marker.lng}, ${marker.lat}])
            .addTo(map);
    `;
}

/**
 * Le style « dark » d'OpenFreeMap est dessine pour s'effacer : batiments plus noirs que le fond, noms
 * de rues gris fonce sur noir. Une fiche se lit pour trouver un batiment : les siens ressortent, et les
 * noms prennent l'encre du texte secondaire. Une couche absente du style est ignoree.
 */
function teintesDuFondSombre(theme: AppThemeType): string {
    const teintes: [couche: string, propriete: string, couleur: string][] = [
        ['background', 'background-color', theme.cardBackground],
        ['landuse_residential', 'fill-color', theme.cardBackground],
        ['building', 'fill-color', theme.fieldBorder],
        ['building', 'fill-outline-color', theme.fieldBorder],
        ['highway_path', 'line-color', theme.fieldBorder],
        ['highway_minor', 'line-color', theme.greyBackground],
        ['highway_major_inner', 'line-color', theme.fieldBorder],
        ['highway_name_other', 'text-color', theme.fontSecondary],
        ['highway_name_other', 'text-halo-color', theme.cardBackground],
        ['highway_name_motorway', 'text-color', theme.fontSecondary],
        ['water_name', 'text-color', theme.fontSecondary],
        ['water_name', 'text-halo-color', theme.cardBackground],
    ];
    return `
                map.on('style.load', function () {
                    ${JSON.stringify(teintes)}.forEach(function (teinte) {
                        if (map.getLayer(teinte[0])) map.setPaintProperty(teinte[0], teinte[1], teinte[2]);
                    });
                });`;
}

export function generateMapHtml(markers: MapMarker[], theme: AppThemeType, zoom: number, sombre: boolean): string {
    const center = markers[0];

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
            <link rel="stylesheet" href="${MAPLIBRE.base}.css" integrity="${MAPLIBRE.css}" crossorigin="anonymous" />
            <script src="${MAPLIBRE.base}.js" integrity="${MAPLIBRE.js}" crossorigin="anonymous"></script>
            <style>
                body { padding: 0; margin: 0; background-color: ${theme.greyBackground}; }
                html, body, #map { height: 100%; width: 100%; }
                /* L'attribution reste visible — la politique d'usage des donnees OSM l'exige — mais
                   discrete : c'est une mention, pas un element d'interface. */
                .maplibregl-ctrl-attrib { font-size: 9px; }
                .maplibregl-ctrl-attrib a { text-decoration: none; color: inherit; }
            </style>
        </head>
        <body>
            <div id="map"></div>
            <script>
                var map = new maplibregl.Map({
                    container: 'map',
                    style: 'https://tiles.openfreemap.org/styles/${sombre ? 'dark' : 'positron'}',
                    // MapLibre compte ses niveaux de zoom avec un cran d'ecart sur Leaflet : le -1
                    // conserve le cadrage que les fiches avaient — les appelants ne changent pas.
                    center: [${center.lng}, ${center.lat}],
                    zoom: ${zoom - 1},
                    attributionControl: { compact: true },
                    // Une banniere de fiche se deplace et se zoome ; elle ne se penche pas.
                    dragRotate: false,
                    pitchWithRotate: false
                });
                map.touchZoomRotate.disableRotation();${sombre ? teintesDuFondSombre(theme) : ''}
                // Les libelles du style, agrandis d'un cinquieme : Positron est calibre pour un
                // grand ecran, et ses noms de rues devenaient illisibles dans une banniere de fiche.
                // Couche par couche et sous garde : une taille en format historique ne se compose
                // pas, elle reste alors telle quelle.
                map.on('load', function () {
                    map.getStyle().layers.forEach(function (layer) {
                        if (layer.type !== 'symbol') return;
                        try {
                            var taille = map.getLayoutProperty(layer.id, 'text-size');
                            if (taille !== undefined && taille !== null) {
                                map.setLayoutProperty(layer.id, 'text-size', ['*', 1.2, taille]);
                            }
                        } catch (erreur) {}
                    });
                    // L'attribution demarre repliee derriere son bouton d'information : elle reste
                    // accessible — c'est ce que demande la politique OSM — sans occuper la banniere.
                    document.querySelectorAll('.maplibregl-ctrl-attrib').forEach(function (attribution) {
                        attribution.classList.remove('maplibregl-compact-show');
                        attribution.removeAttribute('open');
                    });
                });
                ${markers.map((marker) => markerJs(marker, theme)).join('\n')}
            </script>
        </body>
        </html>
    `;
}
