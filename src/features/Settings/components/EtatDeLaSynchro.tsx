/**
 * La ligne d'etat de la synchronisation de l'agenda, et la phrase de chaque cause d'echec.
 *
 * Sortie de `SettingsSections.tsx` quand celui-ci a franchi ses 400 lignes (2026-12-04), avec ce
 * qu'elle seule utilise. Voir docs/features/settings.md.
 */

import React from 'react';
import { Text, View } from 'react-native';
import moment from 'moment';

import Translator, { type TranslationKey } from '../../../shared/i18n/Translator';
import type { CauseEchecSynchro } from '../../../shared/services/calendrier/cible';
import type { TentativeSynchro } from '../../../shared/services/calendrier/tentative';
import { tokens, type AppThemeType } from '../../../shared/theme/Theme';
import { PointDeCouleur } from '../../../shared/ui/PointDeCouleur';

const CLE_DE_CAUSE: Readonly<Record<CauseEchecSynchro, TranslationKey>> = {
    'source-injoignable': 'SYNC_CAUSE_SOURCE_UNAVAILABLE',
    'source-autre': 'SYNC_CAUSE_SOURCE_OTHER',
    permission: 'SYNC_CAUSE_PERMISSION',
    'calendrier-introuvable': 'SYNC_CAUSE_CALENDAR_MISSING',
    'calendrier-lecture-seule': 'SYNC_CAUSE_CALENDAR_READ_ONLY',
    ecriture: 'SYNC_CAUSE_WRITE',
};

/** La phrase d'une cause d'echec, pour la ligne d'etat et le toast du geste « forcer ». */
export function messageDeCause(cause: CauseEchecSynchro): string {
    return Translator.get(CLE_DE_CAUSE[cause]);
}

/**
 * L'etat de la synchronisation, en tete du groupe. Le point passe en `warning` sur un echec, pas en
 * rouge : la synchronisation reessaie d'elle-meme. Les deux informations ensemble, ce qui a reussi et
 * quand, ce qui a echoue et depuis : l'echec seul se lisait comme « rien ne marche » (6.1.x-B).
 *
 * Les dates dans la langue de l'application, explicitement : une instance `moment` garde la locale de
 * sa creation, et celle de la derniere synchronisation est creee au chargement, avant que la langue
 * enregistree ne soit posee — « 4 décembre 2026 09:49 » dans une interface en anglais (2026-12-04).
 * Et le « : » de la date par la cle : espace a la francaise, il etait colle en dur dans toutes les
 * langues.
 */
export function EtatDeLaSynchro({ theme, lastSyncDate, derniereTentative, cibleRemplacee }: {
    theme: AppThemeType;
    lastSyncDate: moment.Moment | null;
    derniereTentative: TentativeSynchro | null;
    cibleRemplacee: boolean;
}) {
    const echec = derniereTentative !== null && !derniereTentative.ok;
    const langue = Translator.getLanguage();
    return (
        <View style={{ paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PointDeCouleur couleur={echec ? theme.warning : lastSyncDate ? theme.success : theme.neutral} style={{ marginRight: tokens.space.sm }} />
                {/* `flex: 1` : sans lui, Android coupe net le texte au bord de la rangee (2026-08-31). */}
                <Text style={{ fontSize: tokens.fontSize.sm, color: theme.fontSecondary, flex: 1 }}>
                    {lastSyncDate ? Translator.get('LAST_SYNCHRONIZATION', moment(lastSyncDate).locale(langue).format('LLL')) : Translator.get('NO_SYNCHRONIZATION_DONE')}
                </Text>
            </View>
            {echec && derniereTentative !== null ? (
                <Text style={{ fontSize: tokens.fontSize.sm, color: theme.warning, marginTop: tokens.space.xxs, marginLeft: tokens.space.md }}>
                    {Translator.get('LAST_ATTEMPT_FAILED_AT', moment(derniereTentative.at).locale(langue).fromNow())}
                    {/* La cause, dans la meme phrase d'etat : elle ne se lisait que dans le menu de
                        developpement (lot 1, 2026-11-10). Une tentative d'avant n'en porte pas. */}
                    {derniereTentative.cause !== undefined ? `. ${messageDeCause(derniereTentative.cause)}` : null}
                </Text>
            ) : null}
            {cibleRemplacee ? (
                <Text style={{ fontSize: tokens.fontSize.sm, color: theme.fontSecondary, marginTop: tokens.space.xxs, marginLeft: tokens.space.md }}>
                    {Translator.get('SYNC_TARGET_REPLACED')}
                </Text>
            ) : null}
        </View>
    );
}
