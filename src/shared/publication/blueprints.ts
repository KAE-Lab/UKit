/**
 * Le manifeste des Blueprints, relu quand il a bouge.
 *
 * La publication en porte l'empreinte : tant qu'elle ne change pas, il n'y a rien a telecharger. Une
 * empreinte inconnue — base injoignable, fonction absente — fait lire le manifeste comme avant :
 * l'interrupteur d'arret ne depend pas d'elle. La date dans la marque le fait relire une fois par jour
 * de toute facon, ce qui repare un cache de Blueprint purge ou un document qui n'etait pas arrive.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { refreshBlueprints } from '../aetherius';
import { empreinteDuManifeste } from './index';

const CLE = 'manifeste-lu@1';

export async function rafraichirLesBlueprints(): Promise<void> {
    const empreinte = await empreinteDuManifeste();
    const marque = empreinte === null ? null : `${new Date().toISOString().slice(0, 10)}:${empreinte}`;
    if (marque !== null && await AsyncStorage.getItem(CLE).catch(() => null) === marque) return;
    const rapport = await refreshBlueprints();
    // Une entree refusee — un telechargement coupe, souvent — se retente a la lecture suivante.
    const complet = rapport.ok && rapport.entries.every((entree) => entree.outcome !== 'rejected');
    if (marque !== null && complet) await AsyncStorage.setItem(CLE, marque).catch(() => undefined);
}
