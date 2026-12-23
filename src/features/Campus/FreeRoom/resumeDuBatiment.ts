import moment from 'moment';

import Translator from '../../../shared/i18n/Translator';
import type { BuildingInfo } from '../services/FreeRoomService';

/** Les horaires du jour et le nombre de salles d'un batiment : « 07:45–22:00, 17 salles ». */
export function resumeDuBatiment({ schedule, rooms }: BuildingInfo): string {
    const salles = `${rooms?.length ?? 0} ${Translator.get('ROOMS')}`;
    if (!schedule) return `${Translator.get('UNKNOWN')}, ${salles}`;
    const jour = schedule[String(moment().day() || 7)]; // 1-7, et suit le mock temporel
    return `${jour ? `${jour.open}–${jour.close}` : Translator.get('BUILDING_CLOSED_LABEL')}, ${salles}`;
}
